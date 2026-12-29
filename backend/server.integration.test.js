const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { PassThrough } = require('node:stream');
const logService = require('./logService');
const { createApp } = require('./server');

/**
 * Dispatch an HTTP request directly through Express without binding a TCP socket,
 * exercising real express, body-parser, cors, and qs middleware cleanly in sandboxes.
 */
function invokeExpressApp(app, { method = 'GET', url = '/', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const reqSocket = new PassThrough();
    const resSocket = new PassThrough();

    const req = new http.IncomingMessage(reqSocket);
    req.method = method;
    req.url = url;

    const normalizedHeaders = {};
    for (const [k, v] of Object.entries(headers)) {
      normalizedHeaders[k.toLowerCase()] = v;
    }

    const rawBody = body === null || body === undefined
      ? null
      : (typeof body === 'string' ? body : JSON.stringify(body));

    if (rawBody !== null) {
      normalizedHeaders['content-length'] = String(Buffer.byteLength(rawBody));
    }
    req.headers = normalizedHeaders;

    const res = new http.ServerResponse(req);
    const chunks = [];
    res.assignSocket(resSocket);
    resSocket.on('data', (chunk) => chunks.push(chunk));
    res.on('finish', () => {
      const rawHttp = Buffer.concat(chunks).toString('utf8');
      const headerEnd = rawHttp.indexOf('\r\n\r\n');
      const responseBodyText = headerEnd >= 0 ? rawHttp.slice(headerEnd + 4) : rawHttp;
      let json = null;
      try {
        json = responseBodyText ? JSON.parse(responseBodyText) : null;
      } catch (_) {
        json = null;
      }
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        text: responseBodyText,
        json
      });
    });
    res.on('error', reject);

    app(req, res);

    if (rawBody !== null) {
      req.push(rawBody);
    }
    req.push(null);
  });
}

test('mongoose models in logService compile and validate documents cleanly', () => {
  const { RequestLog, ErrorLog, SessionInsight } = logService.models;

  const reqDoc = new RequestLog({
    timestamp: '2026-12-29T00:00:00.000Z',
    method: 'POST',
    path: '/api/chat',
    sessionId: 's1',
    user_prompt: 'Hello'
  });
  assert.equal(reqDoc.validateSync(), undefined);

  const errDoc = new ErrorLog({
    timestamp: '2026-12-29T00:00:00.000Z',
    apiname: 'backend',
    where: '/api/chat',
    message: 'Test error'
  });
  assert.equal(errDoc.validateSync(), undefined);

  const invalidInsight = new SessionInsight({ questionCount: 2 });
  assert.ok(invalidInsight.validateSync(), 'SessionInsight requires sessionId');

  const validInsight = new SessionInsight({
    sessionId: 's-valid',
    questionCount: 5,
    agentAnalysis: { visitorIntent: 'recruiter', leadScore: 'high', confidence: 0.9 }
  });
  assert.equal(validInsight.validateSync(), undefined);
});

test('Express HTTP flow covers /health, /api/chat quota + wrap-up, contact, finalize beacon, admin auth, and 404', async () => {
  const upserts = [];
  let llmCallCount = 0;

  const mockLlmClient = {
    createChatCompletion: async ({ messages }) => {
      llmCallCount += 1;
      const last = messages[messages.length - 1]?.content || '';
      if (last.includes('two-part portfolio intelligence agent')) {
        return JSON.stringify({
          visitorWrapUp: {
            summary: 'Explored backend architecture.',
            highlights: [{ title: 'About', reason: 'UBS experience', targetUrl: '#about' }],
            closingNote: 'Visit again in 3 hours.'
          },
          ownerAnalysis: {
            visitorIntent: 'recruiter',
            leadScore: 'high',
            confidence: 0.9,
            executiveSummary: 'Recruiter inquiry.',
            keyTopics: ['Java', 'Spring Boot'],
            knowledgeGaps: [],
            suggestedReply: 'Thanks for reaching out!'
          }
        });
      }
      return `Answer #${llmCallCount}`;
    }
  };

  const mockLogService = {
    createLog: async () => ({}),
    createErrorLog: async () => ({}),
    upsertSessionInsight: async (sessionId, data) => {
      upserts.push({ sessionId, data });
      return { sessionId, ...data };
    },
    getAllSessionInsights: async (filters) => [{ sessionId: 's1', filters }],
    getAllLogs: async () => [{ path: '/api/chat' }],
    getAllErrorLogs: async () => []
  };

  const { app } = createApp({
    llmClient: mockLlmClient,
    logService: mockLogService,
    chatbotConfig: {
      enabled: true,
      maxQuestions: 5,
      reminderAfterQuestion: 3,
      resetWindowHours: 3,
      idleTimeoutMinutes: 10
    }
  });

  const previousAdminKey = process.env.ADMIN_KEY;
  process.env.ADMIN_KEY = 'test-secret-key';

  try {
    // 1. Health check + CORS header
    const healthRes = await invokeExpressApp(app, {
      method: 'GET',
      url: '/health',
      headers: { Origin: 'https://krushnatkhawale.github.io' }
    });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.json.status, 'OK');
    assert.equal(healthRes.headers['access-control-allow-origin'], 'https://krushnatkhawale.github.io');

    // 2. Empty message validation refunds quota
    const badMsgRes = await invokeExpressApp(app, {
      method: 'POST',
      url: '/api/chat',
      headers: { 'Content-Type': 'application/json' },
      body: { sessionId: 's-http', message: '   ' }
    });
    assert.equal(badMsgRes.status, 400);

    // 3. Questions 1..5, Q3 reminder, and Q5 wrap-up
    for (let q = 1; q <= 5; q += 1) {
      const chatRes = await invokeExpressApp(app, {
        method: 'POST',
        url: '/api/chat',
        headers: { 'Content-Type': 'application/json' },
        body: { sessionId: 's-http', message: `Question ${q}` }
      });
      assert.equal(chatRes.status, 200);
      assert.equal(chatRes.json.remaining, 5 - q);
      if (q === 3) {
        assert.match(chatRes.json.reminder, /2 questions remaining/);
      }
      if (q === 5) {
        assert.equal(chatRes.json.visitorWrapUp.summary, 'Explored backend architecture.');
      }
    }

    // 4. 6th question hits 429
    const limitRes = await invokeExpressApp(app, {
      method: 'POST',
      url: '/api/chat',
      headers: { 'Content-Type': 'application/json' },
      body: { sessionId: 's-http', message: 'Question 6' }
    });
    assert.equal(limitRes.status, 429);

    // 5. Contact submission works without quota
    const contactRes = await invokeExpressApp(app, {
      method: 'POST',
      url: '/api/session/contact',
      headers: { 'Content-Type': 'application/json' },
      body: {
        sessionId: 's-http',
        name: 'Aarav',
        contact: 'aarav@example.com',
        note: 'Backend role'
      }
    });
    assert.equal(contactRes.status, 200);
    assert.equal(contactRes.json.saved, true);
    assert.ok(upserts.length >= 2);

    // 6. Finalize supports text/plain sendBeacon JSON payloads
    const finalizeRes = await invokeExpressApp(app, {
      method: 'POST',
      url: '/api/session/finalize',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        sessionId: 's-beacon',
        reason: 'page_exit',
        transcriptFallback: [{ qNumber: 1, question: 'Hi', answer: 'Hello' }]
      })
    });
    assert.equal(finalizeRes.status, 202);

    // 7. Admin endpoints enforce auth and parse query string via qs
    const unauthRes = await invokeExpressApp(app, {
      method: 'GET',
      url: '/api/insights'
    });
    assert.equal(unauthRes.status, 401);

    const insightsRes = await invokeExpressApp(app, {
      method: 'GET',
      url: '/api/insights?intent=recruiter&leadScore=high',
      headers: { 'x-admin-key': 'test-secret-key' }
    });
    assert.equal(insightsRes.status, 200);
    assert.deepEqual(insightsRes.json[0].filters, { intent: 'recruiter', leadScore: 'high' });

    // 8. 404 handler
    const notFoundRes = await invokeExpressApp(app, {
      method: 'GET',
      url: '/non-existent-route'
    });
    assert.equal(notFoundRes.status, 404);
  } finally {
    if (previousAdminKey === undefined) {
      delete process.env.ADMIN_KEY;
    } else {
      process.env.ADMIN_KEY = previousAdminKey;
    }
  }
});
