# Frontend - Portfolio UI & AI Assistant

React application for Krushnat Khawale's portfolio website, deployed to GitHub Pages.

## Local Development

1. Install dependencies:
   ```bash
   cd frontend
   npm install
   ```
2. (Optional) Create `.env` from `.env.example` to point to a local backend:
   ```env
   REACT_APP_BACKEND_URL=http://localhost:3001
   ```
3. Start the dev server:
   ```bash
   npm start
   ```

## Externalized Chatbot Configuration (`src/data/chatbotConfig.json`)

The chatbot widget and its limits can be updated from a single JSON file before redeploying:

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

| Field | Description |
| :--- | :--- |
| `enabled` | `true` to show the chat widget; `false` to hide it completely and skip backend wake-up |
| `maxQuestions` | Questions allowed per session window (default `5`) |
| `reminderAfterQuestion` | Question number after which a reminder & contact prompt appears (default `3`) |
| `resetWindowHours` | Cooldown window in hours before local and backend counters reset (default `3`) |
| `idleTimeoutMinutes` | Minutes of inactivity before an unfinalized session is sent to `/api/session/finalize` (default `10`) |
| `wakeBackendOnLoad` | When `true`, sends a silent `GET /health` ping once on initial page load so Render free tier starts waking up before the user opens chat |
| `backendUrl` | Default backend API base URL (overridden if `REACT_APP_BACKEND_URL` is set) |

## Chatbot UX & Lifecycle

- **Initial Render Wake-Up:** `App.js` invokes `wakeBackendOnInitialLoad()` (`src/utils/chatbotConfig.js`) once on initial mount when `enabled` and `wakeBackendOnLoad` are `true`.
- **Resizable Chat Window:** `Chatbot.js` renders a `440px × 600px` window on desktop with a header expand/compact toggle (`540px × 680px`), responsive mobile layout, and IME-safe `Enter`-to-submit.
- **Reminder & Inline Contact Form:** When 2 questions remain (after question 3 by default), a notice card invites the visitor to share their email or LinkedIn (validated after blur/submit) without consuming question quota.
- **Post-Quota Wrap-Up & Exit Capture:** At 0 remaining questions, displays the AI-generated `visitorWrapUp` card. If a visitor leaves mid-session or stays idle for 10 minutes, `src/utils/sessionBeacon.js` (`fetchLater` with `keepalive`/`sendBeacon` fallback) and the idle timer trigger `/api/session/finalize`.

## Testing

```bash
# Run all frontend tests once (non-watch)
npm run test:ci

# Run frontend tests + production build (prebuild runs test:ci automatically)
npm run build
```

## Deploying to GitHub Pages

1. Sync portfolio data and `chatbotConfig.json` into `backend/`, run backend and frontend test suites, and build `frontend/`:
   ```bash
   npm run predeploy
   ```
2. Publish to `gh-pages` (automatically triggers `predeploy` before pushing):
   ```bash
   npm run deploy
   ```
