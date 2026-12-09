const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_BASE_URL,
  DEFAULT_MODEL,
  resolveLlmConfig,
  createLlmClient
} = require('./llmClient');

test('resolveLlmConfig falls back to GOOGLE_GEMINI_API_KEY and Gemini OpenAI endpoint', () => {
  const { primary, fallback } = resolveLlmConfig({
    GOOGLE_GEMINI_API_KEY: 'gem-key-123'
  });

  assert.equal(primary.baseUrl, DEFAULT_BASE_URL);
  assert.equal(primary.apiKey, 'gem-key-123');
  assert.equal(primary.model, DEFAULT_MODEL);
  assert.equal(fallback, null);
});

test('resolveLlmConfig allows overriding provider/model via LLM_* env vars', () => {
  const { primary, fallback } = resolveLlmConfig({
    GOOGLE_GEMINI_API_KEY: 'gem-key-123',
    LLM_BASE_URL: 'https://api.groq.com/openai/v1/',
    LLM_API_KEY: 'groq-key-456',
    LLM_MODEL: 'openai/gpt-oss-20b',
    LLM_FALLBACK_BASE_URL: 'https://openrouter.ai/api/v1',
    LLM_FALLBACK_API_KEY: 'or-key-789',
    LLM_FALLBACK_MODEL: 'openrouter/free'
  });

  assert.equal(primary.baseUrl, 'https://api.groq.com/openai/v1');
  assert.equal(primary.apiKey, 'groq-key-456');
  assert.equal(primary.model, 'openai/gpt-oss-20b');
  assert.equal(fallback.baseUrl, 'https://openrouter.ai/api/v1');
  assert.equal(fallback.apiKey, 'or-key-789');
  assert.equal(fallback.model, 'openrouter/free');
});

test('createLlmClient sends OpenAI chat completions payload and returns assistant text', async () => {
  let capturedUrl;
  let capturedInit;

  const mockFetch = async (url, init) => {
    capturedUrl = url;
    capturedInit = init;
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      text: async () => JSON.stringify({
        choices: [{ message: { role: 'assistant', content: '  Krushnat works on Java backends.  ' } }]
      })
    };
  };

  const client = createLlmClient({
    env: { GOOGLE_GEMINI_API_KEY: 'gem-key-123' },
    fetchImpl: mockFetch
  });

  const text = await client.createChatCompletion({
    messages: [
      { role: 'system', content: 'System prompt' },
      { role: 'user', content: 'What does he do?' }
    ],
    maxTokens: 300,
    temperature: 0.7
  });

  assert.equal(text, 'Krushnat works on Java backends.');
  assert.equal(capturedUrl, `${DEFAULT_BASE_URL}/chat/completions`);
  assert.equal(capturedInit.headers.Authorization, 'Bearer gem-key-123');
  const body = JSON.parse(capturedInit.body);
  assert.equal(body.model, DEFAULT_MODEL);
  assert.equal(body.max_tokens, 300);
  assert.equal(body.messages.length, 2);
});

test('createLlmClient falls back on 503 overload when fallback is configured', async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    if (calls.length === 1) {
      return {
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
        text: async () => JSON.stringify({
          error: { message: 'This model is currently experiencing high demand.' }
        })
      };
    }
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      text: async () => JSON.stringify({
        choices: [{ message: { content: 'Fallback reply' } }]
      })
    };
  };

  const client = createLlmClient({
    env: {
      GOOGLE_GEMINI_API_KEY: 'gem-key',
      LLM_FALLBACK_BASE_URL: 'https://api.groq.com/openai/v1',
      LLM_FALLBACK_API_KEY: 'groq-key',
      LLM_FALLBACK_MODEL: 'openai/gpt-oss-20b'
    },
    fetchImpl: mockFetch
  });

  const reply = await client.createChatCompletion({
    messages: [{ role: 'user', content: 'Hi' }]
  });

  assert.equal(reply, 'Fallback reply');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, `${DEFAULT_BASE_URL}/chat/completions`);
  assert.equal(calls[1].url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(calls[1].body.model, 'openai/gpt-oss-20b');
});

test('createLlmClient propagates status on 503 error when no fallback is configured', async () => {
  const mockFetch = async () => ({
    ok: false,
    status: 503,
    statusText: 'Service Unavailable',
    text: async () => JSON.stringify([
      { error: { message: 'This model is currently experiencing high demand.' } }
    ])
  });

  const client = createLlmClient({
    env: { GOOGLE_GEMINI_API_KEY: 'gem-key' },
    fetchImpl: mockFetch
  });

  await assert.rejects(
    () => client.createChatCompletion({ messages: [{ role: 'user', content: 'Hi' }] }),
    (err) => err.status === 503 && /high demand/i.test(err.message)
  );
});
