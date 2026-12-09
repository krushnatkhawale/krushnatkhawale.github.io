# Portfolio Chatbot Backend

Node.js + Express backend for Krushnat Khawale's portfolio chatbot using a provider-agnostic **OpenAI Chat Completions** client (defaulting to Google Gemini's OpenAI-compatible endpoint with `gemini-2.5-flash-lite`) and MongoDB.

## Features

- OpenAI Chat Completions client (`llmClient.js`) supporting **Google Gemini, Groq, xAI Grok, OpenRouter, DeepSeek, or OpenAI** with zero code changes (plus optional `503`/`429` fallback model)
- Portfolio knowledge injection and assistant-vs-owner identity rules
- Externalized session & quota configuration via `chatbot-config.json` (default: 5 questions per 3-hour window, reminder after question 3)
- Two-part post-quota / session-end AI agent (`agentService.js`):
  - **Visitor wrap-up (`visitorWrapUp`):** Concise summary, tailored portfolio highlights, and 3-hour cooldown / contact reminder
  - **Owner intelligence (`ownerAnalysis`):** Intent classification, lead score, key topics, knowledge gaps, and suggested follow-up stored in MongoDB (`session_insights`)
- Automatic session capture via `POST /api/session/finalize` (tab close / idle beacon) and a 1-minute server sweep for sessions idle for 10+ minutes
- Inline visitor contact capture via `POST /api/session/contact` without consuming question quota
- Upstream Gemini error handling (`503` high demand / `429` API quota) that refunds the visitor's question count
- MongoDB request, error, and session insight logging with admin-protected endpoints (`ADMIN_KEY`)

## Prerequisites

- Node.js 18+ (Node 24+ supported; built-in `node --test` used for unit tests)
- npm
- Google Gemini API key from Google AI Studio (`https://aistudio.google.com/apikey`)
- MongoDB connection string (`MONGODB_URI`) for request logs, error logs, and `session_insights`

## Setup

### 1. Install Dependencies

```bash
cd backend
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in `backend/`:

```bash
cp .env.example .env
```

Set the required variables (existing `GOOGLE_GEMINI_API_KEY` works out of the box):

```env
GOOGLE_GEMINI_API_KEY=your_api_key_here
MONGODB_URI=mongodb+srv://...
ADMIN_KEY=your_secret_admin_key_here
FRONTEND_URL=https://krushnatkhawale.github.io
NODE_ENV=development
PORT=3001
```

To switch providers or add a fallback model with **zero code changes**, set:

```env
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_API_KEY=your_provider_api_key
LLM_MODEL=openai/gpt-oss-20b

# Optional fallback if primary returns 503 or 429
LLM_FALLBACK_BASE_URL=https://openrouter.ai/api/v1
LLM_FALLBACK_API_KEY=your_openrouter_key
LLM_FALLBACK_MODEL=openrouter/free
```

### 3. Externalized Configuration (`chatbot-config.json`)

Behavior and limits are read from `backend/chatbot-config.json` on server startup:

```json
{
  "enabled": true,
  "maxQuestions": 5,
  "reminderAfterQuestion": 3,
  "resetWindowHours": 3,
  "idleTimeoutMinutes": 10,
  "wakeBackendOnLoad": true,
  "backendUrl": "https://krushnatkhawale-github-io.onrender.com"
}
```

| Field | Effect in Backend |
| :--- | :--- |
| `enabled` | When `false`, `/api/chat` returns `503` (`Portfolio assistant is currently unavailable.`) |
| `maxQuestions` | Maximum questions per session window (default `5`) |
| `reminderAfterQuestion` | Question number after which `reminder` is included in `/api/chat` response (default `3`) |
| `resetWindowHours` | Session quota reset window in hours (default `3`) |
| `idleTimeoutMinutes` | Minutes of inactivity before the server sweep auto-finalizes unclosed sessions (default `10`) |

> Note: Running `npm run sync-data` (or `npm run predeploy`) from `frontend/` automatically syncs `frontend/src/data/chatbotConfig.json` and portfolio JSON files into `backend/chatbot-config.json` and `backend/knowledge.json`. If you redeploy only `backend/` on Render, update `backend/chatbot-config.json` directly.

### 4. Run Locally & Test

```bash
# Development (with hot reload)
npm run dev

# Production
npm start

# Unit tests for LLM client and two-part agent
npm test
```

## API Endpoints

### `POST /api/chat`

Send a visitor message and receive a reply, remaining quota, optional reminder, and post-quota wrap-up.

**Request:**
```json
{
  "message": "What does Krushnat work on at UBS?",
  "sessionId": "user_1765219400_k9x2m"
}
```

**Response (`200 OK`):**
```json
{
  "response": "At UBS, Krushnat works as an Associate Director...",
  "remaining": 4,
  "questionCount": 1,
  "maxQuestions": 5,
  "resetHours": 3
}
```
- After question `reminderAfterQuestion` (default `3`), includes `"reminder"`.
- When `remaining === 0` (after question `5`), runs the two-part AI agent and includes `"visitorWrapUp"`.
- Returns `429` if the visitor's session quota is already exhausted.
- Returns `503` (`UPSTREAM_OVERLOADED` / `UPSTREAM_QUOTA`) when Gemini is overloaded or out of API quota, without counting the failed request against the visitor's limit.

### `POST /api/session/contact`

Saves optional visitor contact details (`name`, `contact`, `note`) linked to `sessionId` (plus `transcriptFallback` if available) without consuming a question, and triggers session insight upsert in MongoDB.

### `POST /api/session/finalize`

Accepts `{ sessionId, reason, transcriptFallback }` (`reason`: `page_exit`, `idle_timeout`, `quota_exceeded`, or `contact_submitted`) and triggers background analysis + MongoDB persistence (`202 Accepted`).

### Admin Endpoints (`x-admin-key` or `Authorization: Bearer <ADMIN_KEY>`)

- `GET /api/insights` — Lists stored `session_insights` sorted newest first (supports `?intent=` and `?leadScore=`)
- `GET /api/logs` — Lists `RequestLog` entries
- `GET /api/error-logs` — Lists `ErrorLog` entries

### `GET /health`

Lightweight health check endpoint used by the frontend on initial page load to wake Render's free-tier container.

## File Structure

```text
backend/
├── server.js            # Express server, rate limiter, endpoints & idle sweep
├── llmClient.js         # Zero-dependency OpenAI Chat Completions client + fallback
├── llmClient.test.js    # Unit tests for OpenAI-compatible client & config resolution
├── agentService.js      # Two-part post-quota / session-end AI agent
├── agentService.test.js # Unit tests for agent parsing, normalization & fallback
├── logService.js        # MongoDB schemas (RequestLog, ErrorLog, SessionInsight)
├── chatbot-config.json  # Externalized chatbot quota, toggle & timeout config
├── knowledge.json       # Portfolio knowledge base
├── update-knowledge.js  # Syncs frontend data & chatbotConfig.json into backend/
├── render.yaml          # Render deployment config
├── .env.example         # Environment variable template
└── README.md
```

## License

MIT
