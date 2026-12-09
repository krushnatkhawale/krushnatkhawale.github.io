import rawConfig from '../data/chatbotConfig.json';

const DEFAULT_BACKEND_URL = 'https://krushnatkhawale-github-io.onrender.com';

export function normalizeChatbotConfig(config = {}) {
  const maxQuestions = Math.max(1, Number(config.maxQuestions) || 5);
  const reminderAfterQuestion = Number.isFinite(Number(config.reminderAfterQuestion))
    ? Math.max(0, Math.min(maxQuestions, Number(config.reminderAfterQuestion)))
    : Math.max(1, maxQuestions - 2);
  const resetWindowHours = Math.max(1, Number(config.resetWindowHours) || 3);
  const idleTimeoutMinutes = Math.max(1, Number(config.idleTimeoutMinutes) || 10);

  return {
    enabled: config.enabled !== false,
    maxQuestions,
    reminderAfterQuestion,
    resetWindowHours,
    idleTimeoutMinutes,
    wakeBackendOnLoad: config.wakeBackendOnLoad !== false,
    backendUrl: typeof config.backendUrl === 'string' && config.backendUrl.trim()
      ? config.backendUrl.trim().replace(/\/+$/, '')
      : DEFAULT_BACKEND_URL
  };
}

export const chatbotConfig = normalizeChatbotConfig(rawConfig);

export function getBackendUrl(config = chatbotConfig) {
  return process.env.REACT_APP_BACKEND_URL || config.backendUrl || DEFAULT_BACKEND_URL;
}

let hasAttemptedWake = false;

/**
 * Wake up the Render free-tier backend once on initial webpage load via /health.
 */
export function wakeBackendOnInitialLoad(config = chatbotConfig) {
  if (hasAttemptedWake || !config.enabled || !config.wakeBackendOnLoad) {
    return;
  }
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return;
  }

  hasAttemptedWake = true;
  try {
    const maybePromise = window.fetch(`${getBackendUrl(config)}/health`, {
      method: 'GET',
      mode: 'cors'
    });
    if (maybePromise && typeof maybePromise.catch === 'function') {
      maybePromise.catch(() => {});
    }
  } catch (_) {
    // Silent no-op: wake-up ping should never affect page rendering
  }
}

export function resetWakeAttemptForTest() {
  hasAttemptedWake = false;
}
