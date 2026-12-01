# Postulo · backend

The server the browser talks to. It owns the data and the secrets: accounts and sessions, users' API keys
(encrypted), CVs, LaTeX → PDF compilation, research history. For anything AI it calls the **ai-service**
with the current user's keys. Node + Fastify + TypeScript, SQLite (Node's built-in `node:sqlite`),
Tectonic for LaTeX.

## Run

Needs Node 22.13+.

```bash
npm install
npm run setup:latex   # once: downloads Tectonic (LaTeX engine) into tools/
npm run dev           # http://127.0.0.1:4000/api/health
```

AI features also need the ai-service running (see `../ai-service/README.md`). Without it, everything
else works and AI actions answer "The AI service is not running".

Configuration is optional: copy `.env.example` to `.env`. The variable that matters across services is
`AI_SERVICE_TOKEN`: it must be the **same** in `backend/.env` and `ai-service/.env` (a development default
is used when both are empty; it is required in production).

| Command | What it does |
| --- | --- |
| `npm run dev` | Server with auto-restart on change |
| `npm start` | Server without watch |
| `npm run setup:latex` | Install Tectonic into `tools/tectonic/` |
| `npm test` | API tests (accounts, keys, CVs, AI pass-through, LaTeX errors) |
| `npm run typecheck` / `npm run format` | Checks and formatting |

## Data

`.data/` (created on first start, git-ignored):

- `postulo.db`: SQLite: users, sessions, encrypted API keys, CVs, applications, profiles, emails, research
- `app-secret`: encrypts users' API keys. If lost, users must re-enter their keys. Or set `APP_SECRET`.

## LaTeX

Engine search order: `LATEX_ENGINE` → `tools/tectonic` → `tectonic` / `pdflatex` on PATH. Each compile runs in a
temporary folder with shell-escape disabled, 2 at a time, 3 minutes max. The first Tectonic compile downloads
LaTeX packages (about a minute); then 5–10 seconds.

## API (all under `/api`; all but auth need a session)

| Route | Purpose |
| --- | --- |
| `POST /auth/register`, `/auth/login`, `/auth/logout`, `GET /auth/me`, `PATCH /account` | Accounts and sessions (httpOnly cookie) |
| `GET /keys`, `PUT /keys/:provider`, `POST /keys/:provider/test`, `DELETE /keys/:provider` | Per-user Groq / Gemini keys: tested via the ai-service, stored AES-256-GCM encrypted |
| `GET/POST /cvs`, `GET/PATCH/DELETE /cvs/:id` | CVs (LaTeX source) |
| `POST /latex/compile`, `GET /latex/status` | LaTeX → PDF (with SyncTeX); which engine is installed |
| `POST /latex/synctex` | A click in the PDF (page, x, y) → the LaTeX line that produced it |
| `GET /templates` | Built-in CV templates (Classic, Modern, CV français); `POST /cvs` takes a `templateId` |
| `GET/POST /applications`, `GET/PATCH/DELETE /applications/:id`, `GET /applications/export.csv` | The tracker. Marking "applied" dates it and plans a follow-up in 7 days |
| `GET /stats` | Home page numbers: sent, response rate, daily goal, streak, follow-ups due |
| `GET/PUT /profile` | Headline, phone, links, email signature, default language, daily goal |
| `GET/POST /email-examples`, `DELETE /email-examples/:id` | Example emails the AI copies the style of |
| `POST /emails/generate`, `GET /emails` | Write an email (application, follow-up, thank-you) via the ai-service; history |
| `POST /jobs/analyze` | Job description → company, role, location, must-haves… (via the ai-service) |
| `POST /cvs/ai-edit` | AI edit or tailor-to-job (forwarded to the ai-service) |
| `POST /research`, `GET /research`, `GET/DELETE /research/:id` | Company & recruiter research and history |

## Structure

| Path | Contents |
| --- | --- |
| `src/index.ts`, `src/app.ts` | Start-up; app assembly (used by tests too) |
| `src/config.ts` | Settings from `.env` |
| `src/contracts.ts` | API types and Zod schemas (copied in `frontend/src/lib/contracts.ts`: keep in sync) |
| `src/db/` | SQLite connection and numbered migrations |
| `src/lib/` | `ai-client` (calls the ai-service), `crypto` (encryption, passwords, tokens), `errors`, `rate-limit` |
| `src/modules/` | One folder per area: `auth`, `keys`, `cvs` (+ templates), `latex` (+ SyncTeX), `applications` (+ stats), `profile`, `emails` (+ job analysis), `research` |
| `scripts/setup-latex.mjs` | Tectonic installer |
