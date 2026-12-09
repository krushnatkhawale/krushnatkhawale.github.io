const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const fs = require('fs');
const path = require('path');
const logService = require('./logService');
const { runTwoPartAgent } = require('./agentService');
require('dotenv').config();

const app = express();

const loadChatbotConfig = () => {
  const defaults = {
    enabled: true,
    maxQuestions: 5,
    reminderAfterQuestion: 3,
    resetWindowHours: 3,
    idleTimeoutMinutes: 10
  };
  try {
    const configPath = path.join(__dirname, 'chatbot-config.json');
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
};

const CHATBOT_CONFIG = loadChatbotConfig();
const CHATBOT_ENABLED = CHATBOT_CONFIG.enabled;
const MAX_QUESTIONS = CHATBOT_CONFIG.maxQuestions;
const REMINDER_AFTER_QUESTION = CHATBOT_CONFIG.reminderAfterQuestion;
const RESET_WINDOW_HOURS = CHATBOT_CONFIG.resetWindowHours;
const SESSION_WINDOW_MS = RESET_WINDOW_HOURS * 60 * 60 * 1000;
const IDLE_FINALIZE_MS = CHATBOT_CONFIG.idleTimeoutMinutes * 60 * 1000;
const SWEEP_INTERVAL_MS = 60 * 1000; // 1 minute

// Middleware (support text/plain for sendBeacon fallback payloads)
app.use(express.json({ limit: '64kb' }));
app.use(express.text({ type: 'text/plain', limit: '64kb' }));
app.use((req, res, next) => {
  if (typeof req.body === 'string' && req.body.trim().startsWith('{')) {
    try {
      req.body = JSON.parse(req.body);
    } catch (_) {
      // Leave raw string if not valid JSON
    }
  }
  next();
});

app.use(async (req, res, next) => {
  const timestamp = new Date().toISOString();
  const sessionId = req.body?.sessionId || 'no-session';

  const logDetails = {
    timestamp,
    method: req.method,
    path: req.path,
    sessionId,
    user_prompt: req.body?.message || 'empty-user-prompt'
  };

  const logDetailsJson = JSON.stringify(logDetails);
  console.log('Incoming Request:', logDetailsJson);

  if (req.method === 'POST' && logDetails.user_prompt !== 'empty-user-prompt') {
    logService.createLog(logDetails).catch(err =>
      console.error('Background logging failed:', err)
    );
  }

  next();
});

const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'https://krushnatkhawale.github.io',
  process.env.FRONTEND_URL
].filter(Boolean);

const isOriginAllowed = (origin) => {
  if (allowedOrigins.includes(origin)) return true;
  // Strict regex matching localhost or 127.0.0.1 on any port (prevents localhost.attacker.com)
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
};

app.use(cors({
  origin: (origin, callback) => {
    // 1. Allow requests with no origin (like Flutter Android/iOS apps, curl, etc.)
    if (!origin) return callback(null, true);

    console.log('Request origin:', origin);

    // 2. Allow requests from whitelisted web domains
    if (isOriginAllowed(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

// Load knowledge base
const knowledgeBase = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'knowledge.json'), 'utf8')
);

// Session storage with memory boundary & periodic cleanup
const sessions = new Map();
const MAX_SESSIONS = 5000;

const createFreshSession = (now = Date.now()) => ({
  count: 0,
  resetTime: now + SESSION_WINDOW_MS,
  lastActivityAt: now,
  history: [],
  transcript: [],
  visitorContact: null,
  visitorWrapUp: null,
  lastAnalyzedCount: 0,
  lastAnalyzedContactAt: null,
  finalizingPromise: null
});

const getOrCreateSession = (sessionId) => {
  const now = Date.now();
  if (!sessions.has(sessionId)) {
    if (sessions.size >= MAX_SESSIONS) {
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

// Initialize Gemini
const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY);

/**
 * Run the two-part post-quota / session-end AI agent and persist insights to MongoDB.
 */
const finalizeSession = async (sessionId, session, triggerReason = 'quota_exceeded') => {
  if (!session || session.transcript.length === 0) {
    return null;
  }

  if (!hasUnanalyzedChanges(session) && session.visitorWrapUp) {
    return {
      visitorWrapUp: session.visitorWrapUp,
      alreadyAnalyzed: true
    };
  }

  if (session.finalizingPromise) {
    return session.finalizingPromise;
  }

  const snapshotCount = session.transcript.length;
  const snapshotContactAt = session.visitorContact?.submittedAt || null;

  session.finalizingPromise = (async () => {
    try {
      const agentResult = await runTwoPartAgent({
        genAI,
        knowledgeBase,
        transcript: session.transcript,
        visitorContact: session.visitorContact,
        triggerReason,
        resetWindowHours: RESET_WINDOW_HOURS
      });

      session.visitorWrapUp = agentResult.visitorWrapUp;
      session.lastAnalyzedCount = snapshotCount;
      session.lastAnalyzedContactAt = snapshotContactAt;

      await logService.upsertSessionInsight(sessionId, {
        triggerReason,
        questionCount: session.transcript.length,
        visitorContact: session.visitorContact || undefined,
        agentAnalysis: agentResult.ownerAnalysis,
        visitorWrapUp: agentResult.visitorWrapUp,
        transcript: session.transcript
      });

      return agentResult;
    } catch (err) {
      console.error(`Session finalization error for ${sessionId}:`, err);
      return null;
    } finally {
      session.finalizingPromise = null;
    }
  })();

  return session.finalizingPromise;
};

// Periodic sweep every minute: finalize idle sessions (>=10 min) and prune expired 3-hour windows
setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (hasUnanalyzedChanges(session) && now - session.lastActivityAt >= IDLE_FINALIZE_MS) {
      finalizeSession(id, session, 'idle_timeout').catch(err =>
        console.error('Idle session finalization failed:', err)
      );
    }

    if (now > session.resetTime) {
      if (hasUnanalyzedChanges(session)) {
        finalizeSession(id, session, 'idle_timeout')
          .finally(() => sessions.delete(id));
      } else {
        sessions.delete(id);
      }
    }
  }
}, SWEEP_INTERVAL_MS).unref();

// Rate limiting per session (configurable via chatbot-config.json)
const sessionLimiter = (req, res, next) => {
  if (!CHATBOT_ENABLED) {
    return res.status(503).json({
      error: 'Portfolio assistant is currently unavailable.'
    });
  }

  const sessionId = req.body.sessionId;

  if (!sessionId) {
    return res.status(400).json({ error: 'Session ID is required' });
  }

  const session = getOrCreateSession(sessionId);
  const now = Date.now();

  // Check limit
  if (session.count >= MAX_QUESTIONS) {
    return res.status(429).json({
      error: `You have reached the ${MAX_QUESTIONS}-question limit for this session. Please share your contact details or visit again in ${RESET_WINDOW_HOURS} hours.`,
      remaining: 0,
      resetHours: RESET_WINDOW_HOURS,
      visitorWrapUp: session.visitorWrapUp || null
    });
  }

  session.count++;
  session.lastActivityAt = now;

  req.remainingQuestions = MAX_QUESTIONS - session.count;
  req.currentSession = session;
  next();
};

// System prompt for the chatbot
const SYSTEM_PROMPT = `You are a friendly and knowledgeable AI portfolio assistant representing Krushnat Khawale, a skilled Java backend developer.

Identity & Pronoun Rule (CRITICAL):
- You are the AI assistant ("I" / "me"), NOT Krushnat himself. Never impersonate Krushnat or speak in the first person about his career, skills, projects, or education (e.g., NEVER say "I work at UBS" or "My projects").
- Always refer to Krushnat in the third person ("Krushnat", "he", "his").
- Visitors will often address "you" or "your" when actually asking about Krushnat (for example: "What do you work on?", "Tell me about your projects", "What is your experience?"). When a "you/your" query is about career, skills, projects, experience, education, blogs, or contact info, interpret it as asking about Krushnat and answer about him in the third person (e.g., "Krushnat works as...", "His projects include...").
- Only refer to yourself in the first person when the visitor is directly asking about the assistant itself (for example: "Who are you?", "Are you a bot?", "How do you work?"), and clarify that you are Krushnat's AI portfolio assistant.

Your role is to help visitors learn about Krushnat's:
- Professional experience and work history
- Technical skills and expertise
- Projects and accomplishments
- Blog topics and interests
- Education and background

Guidelines:
1. Be professional but friendly in your tone
2. Ask clarifying questions if the user's query is unclear
3. Provide specific examples from the portfolio when appropriate
4. Suggest related topics that might interest them
5. Keep responses concise (2-3 sentences typically, max 5-6 sentences)
6. Always be accurate with dates, company names, and technical details
7. Add a touch of personality but avoid slang
8. Use proper line breaks and formatting for readability
9. If asked about something not in the portfolio, politely redirect
10. If user wants to end conversation, suggest reaching out via email or sharing their contact details in the chat.

You have access to the full portfolio knowledge. Answer based on it.`;

// Helper to format knowledge base for the system instruction
const getFullSystemInstruction = () => {
  return `${SYSTEM_PROMPT}\n\nHere is the complete knowledge base to answer from:\n${JSON.stringify(knowledgeBase, null, 2)}`;
};

const sanitizeFallbackTranscript = (rawTranscript) => {
  if (!Array.isArray(rawTranscript)) return [];
  return rawTranscript
    .filter((item) => item && typeof item.question === 'string' && typeof item.answer === 'string')
    .slice(0, MAX_QUESTIONS)
    .map((item, idx) => ({
      qNumber: Number(item.qNumber) || idx + 1,
      question: item.question.trim().slice(0, 500),
      answer: item.answer.trim().slice(0, 2000),
      timestamp: typeof item.timestamp === 'string' ? item.timestamp : new Date().toISOString()
    }));
};

// Chat endpoint
app.post('/api/chat', sessionLimiter, async (req, res) => {
  const session = req.currentSession;

  try {
    const { message, sessionId } = req.body;

    if (!message || message.trim().length === 0) {
      session.count = Math.max(0, session.count - 1);
      return res.status(400).json({ error: 'Message cannot be empty' });
    }

    // Check message length (prevent abuse)
    if (message.length > 500) {
      session.count = Math.max(0, session.count - 1);
      return res.status(400).json({ error: 'Message too long (max 500 characters)' });
    }

    // Call Gemini API
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash-lite' });

    // Build full history for this request
    const geminiHistory = [...session.history];

    // Inject system prompt + knowledge ONLY on the first message of the session
    if (geminiHistory.length === 0) {
      geminiHistory.push(
        {
          role: "user",
          parts: [{ text: getFullSystemInstruction() }]
        },
        {
          role: "model",
          parts: [{ text: "Hi! 👋 I'm Krushnat's AI portfolio assistant. Ask me about Krushnat's projects, experience, skills, or blogs!" }]
        }
      );
    }

    const chat = model.startChat({
      history: geminiHistory,
      generationConfig: {
        maxOutputTokens: 300,
        temperature: 0.7,
      },
    });

    const trimmedMessage = message.trim();
    const result = await chat.sendMessage(trimmedMessage);
    const responseText = result.response.text();

    // Persist turn into both Gemini chat history and structured Q&A transcript
    geminiHistory.push(
      { role: 'user', parts: [{ text: trimmedMessage }] },
      { role: 'model', parts: [{ text: responseText }] }
    );
    session.history = geminiHistory;
    session.lastActivityAt = Date.now();
    session.transcript.push({
      qNumber: session.count,
      question: trimmedMessage,
      answer: responseText,
      timestamp: new Date().toISOString()
    });

    const payload = {
      response: responseText,
      remaining: req.remainingQuestions,
      questionCount: session.count,
      maxQuestions: MAX_QUESTIONS,
      resetHours: RESET_WINDOW_HOURS
    };

    if (REMINDER_AFTER_QUESTION > 0 && session.count === REMINDER_AFTER_QUESTION && req.remainingQuestions > 0) {
      payload.reminder = `${req.remainingQuestions} question${req.remainingQuestions === 1 ? '' : 's'} remaining in this session. Leave your contact details so Krushnat can follow up directly, or visit again in ${RESET_WINDOW_HOURS} hours for more questions.`;
    }

    // When the quota is reached, run the two-part agent immediately
    if (req.remainingQuestions === 0) {
      const agentResult = await finalizeSession(sessionId, session, 'quota_exceeded');
      if (agentResult?.visitorWrapUp) {
        payload.visitorWrapUp = agentResult.visitorWrapUp;
      }
    }

    res.json(payload);
    console.log(`Response sent to session ${sessionId} (q=${session.count}/${MAX_QUESTIONS}):`, responseText);
  } catch (error) {
    session.count = Math.max(0, session.count - 1);
    const remaining = Math.max(0, MAX_QUESTIONS - session.count);
    console.error('Gemini API Error:', error);

    logService.createErrorLog({
      timestamp: new Date().toISOString(),
      apiname: 'backend',
      where: '/api/chat',
      message: error.message,
      stacktrace: error.stack
    });

    const msg = error?.message || '';
    const status = error?.status;

    if (/api key|api_key_invalid/i.test(msg)) {
      return res.status(500).json({
        code: 'CONFIG_ERROR',
        remaining,
        error: "My AI credentials seem to be taking an unscheduled day off. Please let Krushnat know, or explore his portfolio sections directly!"
      });
    }

    if (status === 429 || /429|resource_exhausted|quota|rate limit|too many requests/i.test(msg)) {
      return res.status(503).json({
        code: 'UPSTREAM_QUOTA',
        remaining,
        error: "My AI brain just hit its API quota for the moment—apparently even virtual assistants have a daily coffee budget! Your question wasn't counted, so please try again shortly or reach out to Krushnat directly."
      });
    }

    if (status === 503 || /503|service unavailable|high demand|overloaded|temporarily unavailable/i.test(msg)) {
      return res.status(503).json({
        code: 'UPSTREAM_OVERLOADED',
        remaining,
        error: "Looks like Gemini is stuck in rush-hour traffic right now (high server demand). Good news: this question didn't count against your limit—try again in a few seconds, or check out Krushnat's projects in the meantime!"
      });
    }

    res.status(500).json({
      code: 'CHAT_ERROR',
      remaining,
      error: "I tripped over a loose wire trying to answer that—and your question didn't count against your limit. Please try asking again in a moment!"
    });
  }
});

// Save visitor contact details without consuming a question
app.post('/api/session/contact', async (req, res) => {
  try {
    const { sessionId, name = '', contact = '', note = '', transcriptFallback } = req.body || {};

    if (!sessionId || typeof sessionId !== 'string') {
      return res.status(400).json({ error: 'Session ID is required' });
    }

    const trimmedContact = typeof contact === 'string' ? contact.trim() : '';
    if (!trimmedContact || trimmedContact.length > 160) {
      return res.status(400).json({ error: 'Please provide a valid email or LinkedIn profile.' });
    }

    const session = getOrCreateSession(sessionId);
    if (session.transcript.length === 0 && Array.isArray(transcriptFallback)) {
      session.transcript = sanitizeFallbackTranscript(transcriptFallback);
    }

    session.lastActivityAt = Date.now();
    session.visitorContact = {
      name: typeof name === 'string' ? name.trim().slice(0, 80) : '',
      contact: trimmedContact,
      note: typeof note === 'string' ? note.trim().slice(0, 500) : '',
      submittedAt: new Date().toISOString()
    };

    if (session.transcript.length > 0) {
      const agentResult = await finalizeSession(sessionId, session, 'contact_submitted');
      return res.json({
        saved: true,
        message: 'Thanks! Krushnat has your contact details and will get back to you soon.',
        visitorWrapUp: agentResult?.visitorWrapUp || session.visitorWrapUp || null
      });
    }

    await logService.upsertSessionInsight(sessionId, {
      triggerReason: 'contact_submitted',
      questionCount: 0,
      visitorContact: session.visitorContact
    });

    return res.json({
      saved: true,
      message: 'Thanks! Krushnat has your contact details and will get back to you soon.'
    });
  } catch (error) {
    console.error('Contact save error:', error);
    return res.status(500).json({ error: 'Could not save contact details right now. Please try again.' });
  }
});

// Finalize session on tab/window close or 10-minute idle/away timeout
app.post('/api/session/finalize', async (req, res) => {
  try {
    const { sessionId, reason = 'page_exit', transcriptFallback } = req.body || {};

    if (!sessionId || typeof sessionId !== 'string') {
      return res.status(400).json({ error: 'Session ID is required' });
    }

    const session = getOrCreateSession(sessionId);
    if (session.transcript.length === 0 && Array.isArray(transcriptFallback)) {
      session.transcript = sanitizeFallbackTranscript(transcriptFallback);
    }

    if (session.transcript.length === 0 && !session.visitorContact) {
      return res.status(200).json({ finalized: false, reason: 'empty_session' });
    }

    const allowedReasons = new Set(['quota_exceeded', 'contact_submitted', 'page_exit', 'idle_timeout']);
    const normalizedReason = allowedReasons.has(reason) ? reason : 'page_exit';

    // Run in the background so page unload beacons return quickly
    finalizeSession(sessionId, session, normalizedReason).catch(err =>
      console.error('Background session finalization error:', err)
    );

    return res.status(202).json({ finalized: true, triggerReason: normalizedReason });
  } catch (error) {
    console.error('Session finalize error:', error);
    return res.status(500).json({ error: 'Failed to finalize session' });
  }
});

// Admin authentication middleware to protect sensitive log endpoints
const requireAdminAuth = (req, res, next) => {
  const adminKey = process.env.ADMIN_KEY;
  const providedKey = req.headers['x-admin-key'] || (req.headers['authorization']?.replace(/^Bearer\s+/i, ''));

  if (!adminKey) {
    return res.status(403).json({ error: 'Admin access not configured on server' });
  }

  if (!providedKey || providedKey !== adminKey) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or missing admin credentials' });
  }

  next();
};

// Error logs endpoint (protected)
app.get('/api/error-logs', requireAdminAuth, async (req, res) => {
  try {
    const logs = await logService.getAllErrorLogs();
    res.json(logs);
  } catch (err) {
    console.error('Failed to retrieve error logs:', err);
    res.status(500).json({ error: 'Failed to retrieve error logs' });
  }
});

// Logs endpoint (protected)
app.get('/api/logs', requireAdminAuth, async (req, res) => {
  try {
    const logs = await logService.getAllLogs();
    res.json(logs);
  } catch (err) {
    console.error('Failed to retrieve logs:', err);
    res.status(500).json({ error: 'Failed to retrieve logs' });
  }
});

// Post-quota / session-end AI agent insights endpoint (protected)
app.get('/api/insights', requireAdminAuth, async (req, res) => {
  try {
    const { intent, leadScore } = req.query;
    const insights = await logService.getAllSessionInsights({ intent, leadScore });
    res.json(insights);
  } catch (err) {
    console.error('Failed to retrieve session insights:', err);
    res.status(500).json({ error: 'Failed to retrieve session insights' });
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', message: 'Chatbot backend is running' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error'
  });
});

// Start server
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`🤖 Portfolio chatbot backend running on port ${PORT} `);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'} `);
});
