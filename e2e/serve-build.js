const http = require('http');
const fs = require('fs');
const path = require('path');
const { createApp } = require('../backend/server');

const FRONTEND_BUILD_DIR = path.resolve(__dirname, '../frontend/build');
const STATIC_PORT = Number(process.env.E2E_STATIC_PORT || 4173);
const API_PORT = Number(process.env.E2E_API_PORT || 4174);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function startStaticServer() {
  const server = http.createServer((req, res) => {
    const cleanPath = (req.url || '/').split('?')[0];
    const requested = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
    let filePath = path.join(FRONTEND_BUILD_DIR, requested);

    if (!filePath.startsWith(FRONTEND_BUILD_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(FRONTEND_BUILD_DIR, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(STATIC_PORT, '127.0.0.1', () => resolve(server));
  });
}

function startMockedBackendServer() {
  const stubLlmClient = {
    createChatCompletion: async ({ messages }) => {
      const prompt = messages[messages.length - 1]?.content || '';
      if (prompt.includes('two-part portfolio intelligence agent')) {
        return JSON.stringify({
          visitorWrapUp: {
            summary: 'You explored Krushnat’s Java microservices, Spring Batch ETL work, and UBS architecture.',
            highlights: [
              { title: 'Experience & Architecture', reason: 'UBS & Capgemini backend milestones', targetUrl: '#about' },
              { title: 'Technical Blogs', reason: 'Spring Integration & Spring AI articles', targetUrl: '#/blogs' }
            ],
            closingNote: 'Krushnat has your contact details and will follow up soon, or revisit in 3 hours.'
          },
          ownerAnalysis: {
            visitorIntent: 'recruiter',
            leadScore: 'high',
            confidence: 0.94,
            executiveSummary: 'E2E test visitor asked 5 questions about backend stack and submitted contact details.',
            keyTopics: ['Java', 'Spring Boot', 'Spring Batch'],
            knowledgeGaps: [],
            suggestedReply: 'Thanks for connecting!'
          }
        });
      }
      return `Krushnat works extensively with Java, Spring Boot microservices, and Spring Batch (${prompt.slice(0, 40)}).`;
    }
  };

  const stubLogService = {
    createLog: async () => ({}),
    createErrorLog: async () => ({}),
    upsertSessionInsight: async () => ({}),
    getAllSessionInsights: async () => [],
    getAllLogs: async () => [],
    getAllErrorLogs: async () => []
  };

  const { app } = createApp({
    llmClient: stubLlmClient,
    logService: stubLogService,
    chatbotConfig: {
      enabled: true,
      maxQuestions: 5,
      reminderAfterQuestion: 3,
      resetWindowHours: 3,
      idleTimeoutMinutes: 10
    }
  });

  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(API_PORT, '127.0.0.1', () => resolve(server));
  });
}

async function main() {
  if (!fs.existsSync(path.join(FRONTEND_BUILD_DIR, 'index.html'))) {
    console.error('frontend/build/index.html not found. Run `cd frontend && npm run build` first.');
    process.exit(1);
  }

  const staticServer = await startStaticServer();
  const apiServer = await startMockedBackendServer();
  console.log(`E2E static server: http://127.0.0.1:${STATIC_PORT}`);
  console.log(`E2E backend server: http://127.0.0.1:${API_PORT}`);

  const shutdown = () => {
    staticServer.close();
    apiServer.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
