const test = require('node:test');
const assert = require('node:assert/strict');
const {
  runTwoPartAgent,
  parseJsonResponse,
  normalizeAgentOutput
} = require('./agentService');

test('parseJsonResponse handles fenced markdown JSON and clean JSON', () => {
  const fenced = '```json\n{"visitorWrapUp":{"summary":"Hi"},"ownerAnalysis":{"visitorIntent":"recruiter"}}\n```';
  const parsed = parseJsonResponse(fenced);
  assert.equal(parsed.visitorWrapUp.summary, 'Hi');
  assert.equal(parsed.ownerAnalysis.visitorIntent, 'recruiter');
});

test('normalizeAgentOutput clamps confidence and falls back on invalid enum values', () => {
  const fallback = {
    visitorWrapUp: {
      summary: 'Fallback summary',
      highlights: [{ title: 'Projects', reason: 'See work', targetUrl: '#projects' }],
      closingNote: 'Revisit in 3 hours.'
    },
    ownerAnalysis: {
      visitorIntent: 'casual',
      leadScore: 'low',
      confidence: 0.4,
      executiveSummary: 'Fallback exec',
      keyTopics: ['Java'],
      knowledgeGaps: [],
      suggestedReply: ''
    }
  };

  const normalized = normalizeAgentOutput(
    {
      visitorWrapUp: {
        summary: 'Custom summary',
        highlights: [{ title: 'UBS Role', reason: 'Batch work', targetUrl: '#about' }],
        closingNote: 'Share contact details.'
      },
      ownerAnalysis: {
        visitorIntent: 'not-a-valid-intent',
        leadScore: 'high',
        confidence: 1.7,
        executiveSummary: 'Strong hiring lead',
        keyTopics: ['Spring Boot', 'Azure'],
        knowledgeGaps: ['Notice period'],
        suggestedReply: 'Happy to chat!'
      }
    },
    fallback
  );

  assert.equal(normalized.ownerAnalysis.visitorIntent, 'casual');
  assert.equal(normalized.ownerAnalysis.leadScore, 'high');
  assert.equal(normalized.ownerAnalysis.confidence, 1);
  assert.equal(normalized.visitorWrapUp.highlights[0].targetUrl, '#about');
});

test('runTwoPartAgent parses structured two-part Gemini output', async () => {
  const mockGenAI = {
    getGenerativeModel: () => ({
      generateContent: async () => ({
        response: {
          text: () => JSON.stringify({
            visitorWrapUp: {
              summary: 'You explored Krushnat’s Spring Boot and UBS experience.',
              highlights: [
                {
                  title: 'UBS & Capgemini Experience',
                  reason: 'Matches your microservices and batch questions.',
                  targetUrl: '#about'
                }
              ],
              closingNote: 'Leave your contact details or return in 3 hours.'
            },
            ownerAnalysis: {
              visitorIntent: 'hiring_manager',
              leadScore: 'high',
              confidence: 0.91,
              executiveSummary: 'Asked deep questions on Spring Batch and Azure deployments.',
              keyTopics: ['Spring Batch', 'Azure', 'UBS'],
              knowledgeGaps: [],
              suggestedReply: 'Thanks for checking out my backend architecture work!'
            }
          })
        }
      })
    })
  };

  const result = await runTwoPartAgent({
    genAI: mockGenAI,
    knowledgeBase: { portfolio: { experience: [], projects: [], blogs: [] } },
    transcript: [
      { qNumber: 1, question: 'What does Krushnat do at UBS?', answer: 'Associate Director working on SQL batch apps.' }
    ],
    visitorContact: null,
    triggerReason: 'quota_exceeded'
  });

  assert.equal(result.ownerAnalysis.visitorIntent, 'hiring_manager');
  assert.equal(result.ownerAnalysis.leadScore, 'high');
  assert.equal(result.visitorWrapUp.highlights.length, 1);
  assert.match(result.visitorWrapUp.summary, /Spring Boot/);
});

test('runTwoPartAgent returns deterministic fallback when Gemini throws', async () => {
  const failingGenAI = {
    getGenerativeModel: () => ({
      generateContent: async () => {
        throw new Error('Quota exhausted');
      }
    })
  };

  const result = await runTwoPartAgent({
    genAI: failingGenAI,
    knowledgeBase: {},
    transcript: [
      { qNumber: 1, question: 'Tell me about Java projects', answer: 'Built Spring Boot apps.' }
    ],
    visitorContact: { name: 'Riya', contact: 'riya@example.com', note: 'Backend role' },
    triggerReason: 'contact_submitted'
  });

  assert.equal(result.ownerAnalysis.visitorIntent, 'recruiter');
  assert.equal(result.ownerAnalysis.leadScore, 'high');
  assert.match(result.visitorWrapUp.closingNote, /3 hours/);
  assert.match(result.ownerAnalysis.suggestedReply, /Riya/);
});
