const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BACKEND_DIR = __dirname;
const FRONTEND_DATA_DIR = path.join(ROOT, 'frontend', 'src', 'data');

test('backend/knowledge.json and frontend data JSON files are valid and well-structured', () => {
  const knowledge = JSON.parse(fs.readFileSync(path.join(BACKEND_DIR, 'knowledge.json'), 'utf8'));
  assert.ok(knowledge.portfolio, 'knowledge.json must have root "portfolio" key');
  assert.ok(typeof knowledge.portfolio.name === 'string' && knowledge.portfolio.name.length > 0);
  assert.ok(knowledge.portfolio.skills && typeof knowledge.portfolio.skills === 'object');
  assert.ok(Array.isArray(knowledge.portfolio.experience) && knowledge.portfolio.experience.length > 0);
  assert.ok(Array.isArray(knowledge.portfolio.education) && knowledge.portfolio.education.length > 0);
  assert.ok(Array.isArray(knowledge.portfolio.blogs) && knowledge.portfolio.blogs.length > 0);

  for (const fileName of ['blogs.json', 'experience.json', 'education.json', 'projects.json']) {
    const data = JSON.parse(fs.readFileSync(path.join(FRONTEND_DATA_DIR, fileName), 'utf8'));
    assert.ok(Array.isArray(data), `${fileName} must be an array`);
  }
});

test('backend/chatbot-config.json stays synced with frontend/src/data/chatbotConfig.json', () => {
  const backendCfg = JSON.parse(fs.readFileSync(path.join(BACKEND_DIR, 'chatbot-config.json'), 'utf8'));
  const frontendCfg = JSON.parse(fs.readFileSync(path.join(FRONTEND_DATA_DIR, 'chatbotConfig.json'), 'utf8'));

  assert.deepEqual(backendCfg, frontendCfg);
  assert.equal(typeof backendCfg.enabled, 'boolean');
  assert.ok(backendCfg.maxQuestions >= 1);
  assert.ok(backendCfg.resetWindowHours >= 1);
  assert.ok(backendCfg.idleTimeoutMinutes >= 1);
});
