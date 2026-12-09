const VALID_INTENTS = new Set([
  'recruiter',
  'hiring_manager',
  'developer',
  'client',
  'casual',
  'noise'
]);

const VALID_LEAD_SCORES = new Set(['high', 'medium', 'low']);

/**
 * Extract the first JSON object from model output, tolerating markdown code fences.
 */
function parseJsonResponse(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;

  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (_) {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch (__) {
        return null;
      }
    }
    return null;
  }
}

/**
 * Build a deterministic fallback response if Gemini is unavailable or returns invalid JSON.
 */
function buildFallbackResult({ transcript, visitorContact, resetWindowHours = 3 }) {
  const questionCount = transcript.length;
  const firstTopics = transcript
    .map((item) => item.question)
    .filter(Boolean)
    .slice(0, 3);

  const hasContact = Boolean(visitorContact?.contact);

  return {
    visitorWrapUp: {
      summary: `Thanks for exploring Krushnat's portfolio across ${questionCount} question${questionCount === 1 ? '' : 's'}. Feel free to review his featured backend projects and experience sections on this page.`,
      highlights: [
        {
          title: 'Experience & Backend Architecture',
          reason: 'Review Krushnat’s Java, Spring Boot, and cloud roles at UBS and Capgemini.',
          targetUrl: '#about'
        },
        {
          title: 'Featured Projects',
          reason: 'Explore full-stack and microservices repositories.',
          targetUrl: '#projects'
        }
      ],
      closingNote: hasContact
        ? `Krushnat has your contact details and will follow up soon. You can also revisit in ${resetWindowHours} hours for a fresh set of questions.`
        : `Leave your contact details below so Krushnat can follow up directly, or visit again in ${resetWindowHours} hours for more questions.`
    },
    ownerAnalysis: {
      visitorIntent: hasContact ? 'recruiter' : 'casual',
      leadScore: hasContact ? 'high' : 'low',
      confidence: 0.4,
      executiveSummary: `Visitor asked ${questionCount} question(s) in this session.${hasContact ? ` Contact details were submitted (${visitorContact.contact}).` : ''}`,
      keyTopics: firstTopics,
      knowledgeGaps: [],
      suggestedReply: hasContact
        ? `Hi${visitorContact?.name ? ` ${visitorContact.name}` : ''}, thanks for reaching out via my portfolio assistant. Happy to connect and share more details!`
        : ''
    }
  };
}

/**
 * Normalize and sanitize the parsed agent payload so database storage and UI rendering stay predictable.
 */
function normalizeAgentOutput(parsed, fallback) {
  if (!parsed || typeof parsed !== 'object') return fallback;

  const rawVisitor = parsed.visitorWrapUp || {};
  const rawOwner = parsed.ownerAnalysis || {};

  const highlights = Array.isArray(rawVisitor.highlights)
    ? rawVisitor.highlights
        .filter((h) => h && typeof h.title === 'string')
        .slice(0, 3)
        .map((h) => ({
          title: h.title.trim().slice(0, 80),
          reason: typeof h.reason === 'string' ? h.reason.trim().slice(0, 140) : '',
          targetUrl: typeof h.targetUrl === 'string' && h.targetUrl.trim() ? h.targetUrl.trim() : '#projects'
        }))
    : fallback.visitorWrapUp.highlights;

  const intent = VALID_INTENTS.has(rawOwner.visitorIntent)
    ? rawOwner.visitorIntent
    : fallback.ownerAnalysis.visitorIntent;

  const leadScore = VALID_LEAD_SCORES.has(rawOwner.leadScore)
    ? rawOwner.leadScore
    : fallback.ownerAnalysis.leadScore;

  const confidence = typeof rawOwner.confidence === 'number' && Number.isFinite(rawOwner.confidence)
    ? Math.max(0, Math.min(1, Number(rawOwner.confidence.toFixed(2))))
    : fallback.ownerAnalysis.confidence;

  return {
    visitorWrapUp: {
      summary: typeof rawVisitor.summary === 'string' && rawVisitor.summary.trim()
        ? rawVisitor.summary.trim().slice(0, 360)
        : fallback.visitorWrapUp.summary,
      highlights: highlights.length > 0 ? highlights : fallback.visitorWrapUp.highlights,
      closingNote: typeof rawVisitor.closingNote === 'string' && rawVisitor.closingNote.trim()
        ? rawVisitor.closingNote.trim().slice(0, 220)
        : fallback.visitorWrapUp.closingNote
    },
    ownerAnalysis: {
      visitorIntent: intent,
      leadScore,
      confidence,
      executiveSummary: typeof rawOwner.executiveSummary === 'string' && rawOwner.executiveSummary.trim()
        ? rawOwner.executiveSummary.trim().slice(0, 500)
        : fallback.ownerAnalysis.executiveSummary,
      keyTopics: Array.isArray(rawOwner.keyTopics)
        ? rawOwner.keyTopics.filter((t) => typeof t === 'string' && t.trim()).slice(0, 8)
        : fallback.ownerAnalysis.keyTopics,
      knowledgeGaps: Array.isArray(rawOwner.knowledgeGaps)
        ? rawOwner.knowledgeGaps.filter((g) => typeof g === 'string' && g.trim()).slice(0, 6)
        : [],
      suggestedReply: typeof rawOwner.suggestedReply === 'string'
        ? rawOwner.suggestedReply.trim().slice(0, 400)
        : fallback.ownerAnalysis.suggestedReply
    }
  };
}

/**
 * Run the two-part post-quota / session-end AI agent over the captured Q&A transcript.
 */
async function runTwoPartAgent({ genAI, knowledgeBase, transcript, visitorContact, triggerReason, resetWindowHours = 3 }) {
  const safeTranscript = Array.isArray(transcript) ? transcript : [];
  const fallback = buildFallbackResult({ transcript: safeTranscript, visitorContact, resetWindowHours });

  if (safeTranscript.length === 0) {
    return fallback;
  }

  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash-lite' });

    const formattedTranscript = safeTranscript
      .map((item, idx) => `Q${item.qNumber || idx + 1}: ${item.question}\nA${item.qNumber || idx + 1}: ${item.answer}`)
      .join('\n\n');

    const contactContext = visitorContact?.contact
      ? `Visitor already provided contact details: name="${visitorContact.name || 'N/A'}", contact="${visitorContact.contact}", note="${visitorContact.note || 'N/A'}".`
      : 'Visitor has NOT provided contact details yet.';

    const prompt = `You are a two-part portfolio intelligence agent for Krushnat Khavale (Java Backend Developer).
Analyze the captured Q&A session and return ONLY valid JSON matching the exact schema below.

Trigger reason: ${triggerReason || 'quota_exceeded'}
${contactContext}

Portfolio sections & links available in knowledge base:
${JSON.stringify({
  experience: knowledgeBase?.portfolio?.experience?.map((e) => ({ title: e.title, company: e.company, time: e.time })),
  projects: knowledgeBase?.portfolio?.projects?.map((p) => ({ title: p.title, techStack: p.techStack, link: p.link })),
  blogs: knowledgeBase?.portfolio?.blogs?.map((b) => ({ title: b.title, category: b.category, link: b.link }))
})}

Captured Q&A Transcript:
${formattedTranscript}

Output requirements:
1. "visitorWrapUp": Concise, warm, professional closing message for the visitor.
   - "summary": 1-2 short sentences synthesizing what they explored.
   - "highlights": 1 to 2 relevant recommendations from Krushnat's portfolio. Use "#about", "#projects", "#blogs", "#contact", or an exact URL from the blogs/projects above for "targetUrl".
   - "closingNote": Short 1-sentence recommendation. ${visitorContact?.contact ? `Confirm Krushnat received their contact details and mention they can return in ${resetWindowHours} hours for more questions.` : `Recommend leaving their contact details so Krushnat can get back to them, or returning in ${resetWindowHours} hours for more questions.`}
2. "ownerAnalysis": Structured intelligence report for Krushnat to store in MongoDB.
   - "visitorIntent": one of "recruiter", "hiring_manager", "developer", "client", "casual", "noise".
   - "leadScore": one of "high", "medium", "low".
   - "confidence": number between 0 and 1.
   - "executiveSummary": 2-3 concise sentences explaining who the visitor likely is, what they care about, and follow-up priority.
   - "keyTopics": array of 2-6 short topic tags.
   - "knowledgeGaps": array of questions or topics from the transcript that were missing from the knowledge base or deflected (empty array if none).
   - "suggestedReply": short, professional 1-2 sentence follow-up message Krushnat could send.

Return strict JSON only, with no markdown fences or commentary:
{
  "visitorWrapUp": {
    "summary": "",
    "highlights": [{ "title": "", "reason": "", "targetUrl": "" }],
    "closingNote": ""
  },
  "ownerAnalysis": {
    "visitorIntent": "casual",
    "leadScore": "low",
    "confidence": 0.5,
    "executiveSummary": "",
    "keyTopics": [],
    "knowledgeGaps": [],
    "suggestedReply": ""
  }
}`;

    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens: 650,
        temperature: 0.3
      }
    });

    const rawText = result?.response?.text?.();
    const parsed = parseJsonResponse(rawText);
    return normalizeAgentOutput(parsed, fallback);
  } catch (error) {
    console.error('Post-quota agent execution failed, using fallback:', error.message);
    return fallback;
  }
}

module.exports = {
  runTwoPartAgent,
  parseJsonResponse,
  normalizeAgentOutput
};
