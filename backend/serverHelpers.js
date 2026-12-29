const fs = require('fs');
const path = require('path');

/**
 * Load externalized chatbot configuration from JSON with safe defaults and bounds.
 */
function loadChatbotConfig(configPath = path.join(__dirname, 'chatbot-config.json')) {
  const defaults = {
    enabled: true,
    maxQuestions: 5,
    reminderAfterQuestion: 3,
    resetWindowHours: 3,
    idleTimeoutMinutes: 10
  };

  try {
    if (!fs.existsSync(configPath)) return defaults;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    const maxQuestions = Math.max(1, Number(raw.maxQuestions) || defaults.maxQuestions);
    const reminderAfterQuestion = Number.isFinite(Number(raw.reminderAfterQuestion))
      ? Math.max(0, Math.min(maxQuestions, Number(raw.reminderAfterQuestion)))
      : Math.max(1, maxQuestions - 2);
    const resetWindowHours = Math.max(1, Number(raw.resetWindowHours) || defaults.resetWindowHours);
    const idleTimeoutMinutes = Math.max(1, Number(raw.idleTimeoutMinutes) || defaults.idleTimeoutMinutes);

    return {
      enabled: raw.enabled !== false,
      maxQuestions,
      reminderAfterQuestion,
      resetWindowHours,
      idleTimeoutMinutes
    };
  } catch (err) {
    console.warn('Failed to read chatbot-config.json, using defaults:', err.message);
    return defaults;
  }
}

/**
 * Sanitize client-supplied fallback transcripts for contact/unload persistence.
 */
function sanitizeFallbackTranscript(rawTranscript, maxQuestions = 5) {
  if (!Array.isArray(rawTranscript)) return [];
  return rawTranscript
    .filter((item) => item && typeof item.question === 'string' && typeof item.answer === 'string')
    .slice(0, maxQuestions)
    .map((item, idx) => ({
      qNumber: Number(item.qNumber) || idx + 1,
      question: item.question.trim().slice(0, 500),
      answer: item.answer.trim().slice(0, 2000),
      timestamp: typeof item.timestamp === 'string' ? item.timestamp : new Date().toISOString()
    }));
}

/**
 * Map upstream LLM errors to safe HTTP status codes and user-friendly messages.
 */
function classifyLlmError(error, remaining) {
  const msg = error?.message || '';
  const status = error?.status;

  if (error?.code === 'MISSING_API_KEY' || status === 401 || status === 403 || /api key|api_key_invalid/i.test(msg)) {
    return {
      httpStatus: 500,
      body: {
        code: 'CONFIG_ERROR',
        remaining,
        error: 'My AI credentials seem to be taking an unscheduled day off. Please let Krushnat know, or explore his portfolio sections directly!'
      }
    };
  }

  if (status === 429 || /429|resource_exhausted|quota|rate limit|too many requests/i.test(msg)) {
    return {
      httpStatus: 503,
      body: {
        code: 'UPSTREAM_QUOTA',
        remaining,
        error: "My AI brain just hit its API quota for the moment—apparently even virtual assistants have a daily coffee budget! Your question wasn't counted, so please try again shortly or reach out to Krushnat directly."
      }
    };
  }

  if (status === 503 || /503|service unavailable|high demand|overloaded|temporarily unavailable/i.test(msg)) {
    return {
      httpStatus: 503,
      body: {
        code: 'UPSTREAM_OVERLOADED',
        remaining,
        error: "Looks like Gemini is stuck in rush-hour traffic right now (high server demand). Good news: this question didn't count against your limit—try again in a few seconds, or check out Krushnat's projects in the meantime!"
      }
    };
  }

  return {
    httpStatus: 500,
    body: {
      code: 'CHAT_ERROR',
      remaining,
      error: "I tripped over a loose wire trying to answer that—and your question didn't count against your limit. Please try asking again in a moment!"
    }
  };
}

/**
 * Create an in-memory session store with LRU cap, 3-hour window reset, and idle detection.
 */
function createSessionStore({
  maxSessions = 5000,
  maxQuestions = 5,
  resetWindowHours = 3
} = {}) {
  const sessions = new Map();
  const sessionWindowMs = resetWindowHours * 60 * 60 * 1000;

  const createFreshSession = (now = Date.now()) => ({
    count: 0,
    resetTime: now + sessionWindowMs,
    lastActivityAt: now,
    history: [],
    transcript: [],
    visitorContact: null,
    visitorWrapUp: null,
    lastAnalyzedCount: 0,
    lastAnalyzedContactAt: null,
    finalizingPromise: null
  });

  const getOrCreateSession = (sessionId, now = Date.now()) => {
    if (!sessions.has(sessionId)) {
      if (sessions.size >= maxSessions) {
        const oldestKey = sessions.keys().next().value;
        if (oldestKey) sessions.delete(oldestKey);
      }
      sessions.set(sessionId, createFreshSession(now));
    }

    const session = sessions.get(sessionId);
    if (now > session.resetTime) {
      Object.assign(session, createFreshSession(now));
    }
    return session;
  };

  const hasUnanalyzedChanges = (session) => {
    if (!session || session.transcript.length === 0) return false;
    const contactAt = session.visitorContact?.submittedAt || null;
    return (
      session.transcript.length !== session.lastAnalyzedCount ||
      contactAt !== session.lastAnalyzedContactAt
    );
  };

  const consumeQuestion = (sessionId, now = Date.now()) => {
    const session = getOrCreateSession(sessionId, now);
    if (session.count >= maxQuestions) {
      return { allowed: false, session, remaining: 0 };
    }
    session.count += 1;
    session.lastActivityAt = now;
    return {
      allowed: true,
      session,
      remaining: maxQuestions - session.count
    };
  };

  const refundQuestion = (session) => {
    if (!session) return 0;
    session.count = Math.max(0, session.count - 1);
    return Math.max(0, maxQuestions - session.count);
  };

  return {
    sessions,
    getOrCreateSession,
    hasUnanalyzedChanges,
    consumeQuestion,
    refundQuestion
  };
}

module.exports = {
  loadChatbotConfig,
  sanitizeFallbackTranscript,
  classifyLlmError,
  createSessionStore
};
