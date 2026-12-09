const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';
const DEFAULT_MODEL = 'gemini-2.5-flash-lite';

function normalizeBaseUrl(url) {
  return (url || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
}

/**
 * Resolve primary (and optional fallback) OpenAI-compatible LLM settings from env.
 * Existing deployments with only GOOGLE_GEMINI_API_KEY work out of the box.
 */
function resolveLlmConfig(env = process.env) {
  const primary = {
    baseUrl: normalizeBaseUrl(env.LLM_BASE_URL || DEFAULT_BASE_URL),
    apiKey: (env.LLM_API_KEY || env.GOOGLE_GEMINI_API_KEY || '').trim(),
    model: (env.LLM_MODEL || DEFAULT_MODEL).trim()
  };

  const hasFallback = Boolean(env.LLM_FALLBACK_API_KEY || env.LLM_FALLBACK_MODEL || env.LLM_FALLBACK_BASE_URL);
  const fallback = hasFallback
    ? {
        baseUrl: normalizeBaseUrl(env.LLM_FALLBACK_BASE_URL || primary.baseUrl),
        apiKey: (env.LLM_FALLBACK_API_KEY || primary.apiKey).trim(),
        model: (env.LLM_FALLBACK_MODEL || primary.model).trim()
      }
    : null;

  return { primary, fallback };
}

function extractApiErrorMessage(payload, statusText) {
  if (!payload) return statusText || 'LLM request failed';
  if (Array.isArray(payload) && payload[0]?.error?.message) {
    return payload[0].error.message;
  }
  if (typeof payload.error === 'string') return payload.error;
  if (payload.error?.message) return payload.error.message;
  if (typeof payload.message === 'string') return payload.message;
  return statusText || 'LLM request failed';
}

function isRetryableWithFallback(error) {
  const status = error?.status;
  const msg = error?.message || '';
  return (
    status === 503 ||
    status === 429 ||
    /503|429|service unavailable|high demand|overloaded|resource_exhausted|quota|rate limit/i.test(msg)
  );
}

/**
 * Call an OpenAI-compatible /chat/completions endpoint using native fetch.
 */
async function callChatCompletions(target, { messages, maxTokens = 300, temperature = 0.7 }, fetchImpl = fetch) {
  if (!target.apiKey) {
    const err = new Error('API key is missing. Set LLM_API_KEY or GOOGLE_GEMINI_API_KEY.');
    err.status = 500;
    err.code = 'MISSING_API_KEY';
    throw err;
  }

  const endpoint = `${target.baseUrl}/chat/completions`;
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${target.apiKey}`
    },
    body: JSON.stringify({
      model: target.model,
      messages,
      max_tokens: maxTokens,
      temperature
    })
  });

  const rawText = await response.text();
  let data = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch (_) {
    data = null;
  }

  if (!response.ok) {
    const errMessage = extractApiErrorMessage(data, response.statusText);
    const err = new Error(`[${response.status} ${response.statusText || 'Error'}] ${errMessage}`);
    err.status = response.status;
    err.provider = target.baseUrl;
    throw err;
  }

  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    const err = new Error('LLM returned an empty chat completion response.');
    err.status = 502;
    throw err;
  }

  return content.trim();
}

/**
 * Create a provider-agnostic OpenAI Chat Completions client with optional fallback support.
 */
function createLlmClient({ env = process.env, fetchImpl = fetch } = {}) {
  const { primary, fallback } = resolveLlmConfig(env);

  return {
    config: primary,
    async createChatCompletion({ messages, maxTokens = 300, temperature = 0.7 }) {
      try {
        return await callChatCompletions(primary, { messages, maxTokens, temperature }, fetchImpl);
      } catch (primaryError) {
        if (fallback && fallback.apiKey && isRetryableWithFallback(primaryError)) {
          console.warn(`Primary LLM failed (${primaryError.message}), trying fallback model ${fallback.model}...`);
          return await callChatCompletions(fallback, { messages, maxTokens, temperature }, fetchImpl);
        }
        throw primaryError;
      }
    }
  };
}

module.exports = {
  DEFAULT_BASE_URL,
  DEFAULT_MODEL,
  resolveLlmConfig,
  createLlmClient
};
