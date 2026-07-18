# WeEducate

WeEducate is an original, local-first AI learning companion. It takes a topic, learning goal, starting level, and weekly time budget; creates a structured course; then offers a lesson-aware tutor chat.

It is inspired by the *product idea* of [EduGPT](https://github.com/hqanhh/EduGPT), but it is a fresh implementation: new architecture, interface, names, prompts, and source code. Do not copy another project’s branding, code, assets, or license text into a commercial project without checking its license.

## What works in this starter

- Course-plan creation with outcomes, modules, lessons, exercises, and study tips.
- A tutor conversation that receives the plan and active lesson as context.
- Local progress tracking in the browser.
- A server-only OpenAI API key (never exposed to browser JavaScript).
- Preview mode that works without an API key.

## Run it locally

You need Node.js 20 or later. No package installation is needed for this starter.

1. Open a terminal in this folder.
2. Copy `.env.example` to `.env`.
3. For a no-cost walkthrough, leave `MOCK_MODE=true`.
4. Run:

   ```powershell
   npm start
   ```

5. Open `http://localhost:3000`.

To use the OpenAI API, update `.env`:

```env
MOCK_MODE=false
OPENAI_API_KEY=your_api_key_here
OPENAI_MODEL=your_model_here
```

Choose a model your account can use and keep the key only in `.env`, which is excluded by `.gitignore`. Restart the server after changing `.env`.

## How it is put together

```mermaid
flowchart LR
  B[Browser] -->|topic and goals| S[Node server]
  S -->|structured plan request| A[OpenAI Responses API]
  A -->|JSON plan| S
  S -->|plan and session ID| B
  B -->|lesson-aware question| S
  S -->|plan, active lesson, recent chat| A
  A -->|structured tutor reply| S
  S --> B
```

The small Node server is deliberately dependency-free, so its moving parts are easy to understand:

- `server.js` validates input, creates temporary learning sessions, calls the model, and serves the app.
- `public/index.html` defines the experience.
- `public/app.js` renders plans, stores completed lessons in local storage, and calls the server.
- `public/styles.css` contains the visual design.

## Your beginner-to-final build path

### 1. Understand the MVP (this project)

Run it in preview mode. Read `server.js` from top to bottom, then change one UI label or colour. This builds confidence without introducing a database, authentication, or deployment at once.

### 2. Connect a model safely

Add the API key to `.env`, set `MOCK_MODE=false`, and generate a real plan. Test with three very different topics. Verify that poor or vague prompts get sensible, limited answers.

### 3. Make the learning experience better

Add features one at a time: lesson notes, richer progress, course regeneration, flashcards, quizzes, and a “resume where I stopped” screen. Each feature should have a clear user story and acceptance check.

### 4. Add real accounts and storage

Before deployment, replace the in-memory `sessions` map with a database. Add authentication, per-user course records, rate limits, audit logging, encrypted secret management, and a privacy policy. Never store API keys in browser storage or client-side code.

### 5. Evaluate the AI, not just the interface

Create a small set of representative learner requests. For each, check: is the course level correct, does the schedule fit, are exercises doable, and does the tutor stay on the active lesson? Keep examples of failures and improve the prompts/schema deliberately.

### 6. Prepare for production

Add server-side tests, error monitoring, content-safety handling, accessibility checks, analytics with consent, backups, and a deployment pipeline. Get legal and subject-matter review before positioning the app for medical, legal, financial, or other high-stakes education.

## Useful commands

```powershell
npm start   # run the app
npm run dev # restart automatically when server.js changes
npm test    # run Node's built-in test runner when tests are added
```

## Current limits

This is an MVP for local development. Its server sessions are erased on restart, progress is browser-local, and there is no account system or persistent database yet. Those are intentional next milestones—not hidden production features.
