const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  loadChatbotConfig,
  sanitizeFallbackTranscript,
  classifyLlmError,
  createSessionStore
} = require('./serverHelpers');

test('loadChatbotConfig returns defaults when file is missing or invalid JSON', () => {
  const missing = loadChatbotConfig('/nonexistent/path/chatbot-config.json');
  assert.deepEqual(missing, {
    enabled: true,
    maxQuestions: 5,
    reminderAfterQuestion: 3,
    resetWindowHours: 3,
    idleTimeoutMinutes: 10
  });

  const tmpFile = path.join(os.tmpdir(), `bad-config-${Date.now()}.json`);
  fs.writeFileSync(tmpFile, '{bad-json', 'utf8');
  try {
    const fallback = loadChatbotConfig(tmpFile);
    assert.equal(fallback.enabled, true);
    assert.equal(fallback.maxQuestions, 5);
  } finally {
    fs.unlinkSync(tmpFile);
  }
});

test('loadChatbotConfig reads valid overrides and clamps reminderAfterQuestion', () => {
  const tmpFile = path.join(os.tmpdir(), `good-config-${Date.now()}.json`);
  fs.writeFileSync(
    tmpFile,
    JSON.stringify({
      enabled: false,
      maxQuestions: 4,
      reminderAfterQuestion: 99,
      resetWindowHours: 6,
      idleTimeoutMinutes: 15
    }),
    'utf8'
  );
  try {
    const cfg = loadChatbotConfig(tmpFile);
    assert.equal(cfg.enabled, false);
    assert.equal(cfg.maxQuestions, 4);
    assert.equal(cfg.reminderAfterQuestion, 4);
    assert.equal(cfg.resetWindowHours, 6);
    assert.equal(cfg.idleTimeoutMinutes, 15);
  } finally {
    fs.unlinkSync(tmpFile);
  }
});

test('sanitizeFallbackTranscript filters invalid entries and enforces caps', () => {
  const raw = [
    null,
    { question: 'Missing answer' },
    { question: '  Q1?  ', answer: '  A1  ', qNumber: 1 },
    { question: 'Q2?', answer: 'A2' },
    { question: 'Q3?', answer: 'A3' }
  ];

  const sanitized = sanitizeFallbackTranscript(raw, 2);
  assert.equal(sanitized.length, 2);
  assert.equal(sanitized[0].qNumber, 1);
  assert.equal(sanitized[0].question, 'Q1?');
  assert.equal(sanitized[0].answer, 'A1');
  assert.equal(sanitized[1].qNumber, 2);
});

test('classifyLlmError maps API key, quota, 503 overload, and generic errors cleanly', () => {
  const missingKey = classifyLlmError({ code: 'MISSING_API_KEY', message: 'missing' }, 5);
  assert.equal(missingKey.httpStatus, 500);
  assert.equal(missingKey.body.code, 'CONFIG_ERROR');
  assert.equal(missingKey.body.remaining, 5);

  const quota = classifyLlmError({ status: 429, message: 'RESOURCE_EXHAUSTED' }, 4);
  assert.equal(quota.httpStatus, 503);
  assert.equal(quota.body.code, 'UPSTREAM_QUOTA');
  assert.equal(quota.body.remaining, 4);

  const overload = classifyLlmError({ status: 503, message: 'high demand' }, 3);
  assert.equal(overload.httpStatus, 503);
  assert.equal(overload.body.code, 'UPSTREAM_OVERLOADED');
  assert.equal(overload.body.remaining, 3);

  const generic = classifyLlmError(new Error('socket hang up'), 2);
  assert.equal(generic.httpStatus, 500);
  assert.equal(generic.body.code, 'CHAT_ERROR');
});

test('createSessionStore enforces 5-question quota, refunds errors, resets after 3h, and caps sessions', () => {
  const store = createSessionStore({ maxSessions: 2, maxQuestions: 5, resetWindowHours: 3 });
  const t0 = 1_700_000_000_000;

  for (let i = 1; i <= 5; i += 1) {
    const res = store.consumeQuestion('s1', t0 + i * 1000);
    assert.equal(res.allowed, true);
    assert.equal(res.remaining, 5 - i);
  }

  const blocked = store.consumeQuestion('s1', t0 + 6000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);

  // Refunding restores 1 remaining question
  const afterRefund = store.refundQuestion(blocked.session);
  assert.equal(afterRefund, 1);
  assert.equal(store.consumeQuestion('s1', t0 + 7000).allowed, true);

  // After 3-hour window expires, quota resets
  const after3Hours = store.consumeQuestion('s1', t0 + 3 * 60 * 60 * 1000 + 10_000);
  assert.equal(after3Hours.allowed, true);
  assert.equal(after3Hours.remaining, 4);

  // LRU cap evicts oldest session when maxSessions is exceeded
  store.consumeQuestion('s2', t0);
  store.consumeQuestion('s3', t0);
  assert.equal(store.sessions.size, 2);
  assert.equal(store.sessions.has('s1'), false);
});

test('hasUnanalyzedChanges detects new transcript turns and newly submitted contacts', () => {
  const store = createSessionStore();
  const session = store.getOrCreateSession('s-track');
  assert.equal(store.hasUnanalyzedChanges(session), false);

  session.transcript.push({ qNumber: 1, question: 'Hi', answer: 'Hello' });
  assert.equal(store.hasUnanalyzedChanges(session), true);

  session.lastAnalyzedCount = 1;
  assert.equal(store.hasUnanalyzedChanges(session), false);

  session.visitorContact = { contact: 'a@b.com', submittedAt: '2026-12-29T00:00:00.000Z' };
  assert.equal(store.hasUnanalyzedChanges(session), true);

  session.lastAnalyzedContactAt = '2026-12-29T00:00:00.000Z';
  assert.equal(store.hasUnanalyzedChanges(session), false);
});
