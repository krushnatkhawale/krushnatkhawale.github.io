## About this project

There are two projects in the repository:

1. [frontend](frontend/README.md) — React portfolio UI & AI assistant widget
2. [backend](backend/README.md) — Node.js/Express API with OpenAI-compatible Chat Completions, two-part post-quota agent, and MongoDB logging

## PR Checks & CI Pipeline

Every pull request targeting `master` and every push to `master` runs the `backend` and `frontend` jobs in [CI Checks](.github/workflows/ci.yml) automatically; the `e2e-evidence` job runs on pull requests only:

1. **Backend Tests & JSON Validation (`backend`)**
   - Syntax-checks all backend scripts (`node -c`) and validates JSON formatting across `backend/knowledge.json`, `backend/chatbot-config.json`, and `frontend/src/data/*.json`.
   - Runs `cd backend && npm test` (`node --test *.test.js`), covering config loading, error classification, session rate limiting, LLM client + fallback, two-part agent parsing, data sync, and Express + Mongoose integration tests (`server.integration.test.js`).
2. **Frontend Tests & Build (`frontend`)**
   - Runs `npm run build`, which triggers `prebuild` → `npm run test:ci` (`react-scripts test --watchAll=false`) across all component tests and the unmocked `react-router-dom` integration test (`RouterIntegration.test.js`) before producing `frontend/build/`.
3. **E2E Visual Evidence (`e2e-evidence`, PRs only)**
   - Reuses the `frontend-build` artifact and launches `e2e/serve-build.js` (static build + local Express test server) against Playwright headless Chromium (using CI's pre-installed/cached browser without `sudo`).
   - Exercises navigation, theme switching, the Blogs year navigator, the About WakaTime modal, and the full 5-question Chatbot + contact form + wrap-up flow.
   - Uploads 4 milestone JPEG screenshots (plus `.webm` video and trace on failure) as the `e2e-visual-evidence` artifact, publishes screenshots to the `pr-evidence` branch, and embeds them inline in the PR description (skipped for `dependabot[bot]` PRs due to read-only tokens, though artifacts still attach to the Checks run).

### Local Deploy Gates

Running `npm run predeploy` or `npm run deploy` inside `frontend/` automatically runs:
1. `npm run sync-data` (`backend/update-knowledge.js`)
2. `npm --prefix ../backend test`
3. `npm run build` (`prebuild` runs `npm run test:ci` first)

---

Also, another information:

The Chatbot from UI already gives user below message and then user sends the message. should this also be considered in history? I think we should.

"
Hi! 👋 I'm a portfolio assistant. Ask me about Krushnat's projects, experience, skills, or blogs!
"
