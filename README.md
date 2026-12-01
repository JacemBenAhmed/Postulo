# Postulo

Tailor your LaTeX CV to every job with AI, compile it to PDF, research the company and its recruiters,
and track your applications.

Postulo is **three independent services**. Each folder is a complete project with its own dependencies,
configuration, tests and README:

| Service | Folder | Tech | Port | Role |
| --- | --- | --- | --- | --- |
| frontend | [`frontend/`](frontend/README.md) | React + TypeScript, Vite | 5173 | The web app, including the CV editor |
| backend | [`backend/`](backend/README.md) | Node + Fastify, SQLite, Tectonic | 4000 | Accounts, encrypted API keys, CVs, LaTeX → PDF |
| ai-service | [`ai-service/`](ai-service/README.md) | Python + FastAPI | 8000 | All AI: Groq + Gemini, research, CV tailoring |

```
Browser ──► frontend :5173 ──/api──► backend :4000 ──token──► ai-service :8000 ──► Groq / Gemini
                                        ├── SQLite (backend/.data)
                                        └── Tectonic (backend/tools)
```

## Start everything: `postulo.sh`

You need Node 22.13+ and Python 3.10+. On Windows, run it in **Git Bash**.

```bash
./postulo.sh start      # installs what's missing (first time), starts the 3 services in the background
./postulo.sh restart    # stop + start (also stops copies started by hand on the same ports)
./postulo.sh stop
./postulo.sh status     # up / down for each service
./postulo.sh logs       # follow all logs (or: logs backend | ai | frontend)
./postulo.sh setup      # only install: npm packages, Python venv, Tectonic
```

Then open http://localhost:5173. Logs are in `.logs/`, process ids in `.run/` (both git-ignored).
Other ports: `BACKEND_PORT=4100 AI_SERVICE_PORT=8100 FRONTEND_PORT=5199 ./postulo.sh start`.

Then sign up, and add your free key in **Settings → API keys**
([Groq](https://console.groq.com/keys) and/or [Google AI Studio](https://aistudio.google.com/apikey)).

### Running a service on its own

Each folder is a complete project (see its README). One terminal per service:

| Folder | Command |
| --- | --- |
| `backend/` | `npm install`, `npm run setup:latex` (once), then `npm run dev` |
| `ai-service/` | `python -m venv .venv`, `.venv\Scripts\python -m pip install -r requirements-dev.txt` (once), then `.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000` |
| `frontend/` | `npm install` (once), then `npm run dev` |

In VS Code, **Terminal → Run Task… → Postulo: start all** opens the three in separate terminals instead.

## What you can do

- **Track applications**: paste a job offer, the AI fills in company, role, location and what it asks for. Board and table, follow-up reminders 7 days after you apply, CSV export.
- **CV editor**: LaTeX with autosave, compile to PDF, click anywhere in the PDF to jump to its code, AI edits and *Tailor to a job* with a diff to accept or discard. Fonts without bold in XeTeX (e.g. `\usepackage{charter}`) are swapped automatically at compile time, with a button to write the fix into the source.
- **Templates & countries**: CV rules for 34 countries (length, paper, photo, personal data, mandatory clauses such as Italy's GDPR line) drive a template designer: 8 layouts × 14 fonts × 10 colours × 7 CV languages, with a real PDF preview. *Template* in the editor moves an existing CV into another layout/country with AI (diff review).
- **CV checks** (editor → *Check*): country compliance (no AI, instant), job keyword match for ATS, and an AI recruiter review.
- **Emails**: 9 kinds (application, spontaneous, follow-up, networking, referral, thank-you, accept/decline an offer, withdraw), in French or English, in your own style, checked against generic AI phrases; history with search; Gmail/Outlook buttons.
- **CV ↔ job match score**: on each application (keywords found/missing, required ones highlighted) and as a badge in the tracker.
- **Agenda**: month calendar of sent applications, follow-ups to check and to-dos; mark "no answer yet" (next check in 3 days) or the answer (interview / offer / rejected); reminders with an in-app toast and a desktop notification while Postulo is open.
- **Instant template switch**: CVs in a Postulo template change layout, font, colour, country or language without AI, keeping the text exactly.
- **Interview prep** (application → *Interview prep*): likely questions, STAR stories built from your CV, questions to ask.
- **Interface in English or French** (sidebar switch). `npm run i18n:check` in `frontend/` lists untranslated keys.
- **Company research**: company profile and who to contact (LinkedIn, email) with a 0–10 confidence score, and a button to write to them.
- **Home**: weekly trend, response rate, time to an answer, 4-week activity chart, pipeline, next best actions, recruiter tip of the day.

- **Master profile** (*My profile → Experience & skills*): every experience, project, degree and skill once, imported from a CV with AI and reviewed. Tailoring and cover letters can bring in facts from it, and nothing else.
- **Gap report** on each application: each requirement is on your CV, only in your profile (tailoring can add it) or missing, where you answer *I have it* / *Learning* / *Skip*.
- **The exact CV sent**: a version is frozen when an application is sent (PDF on demand); save and restore versions in the editor (*CV menu → Versions*).
- **Smarter matching**: synonyms (k8s ↔ Kubernetes, JS ↔ JavaScript, anglais ↔ English…); the match score *before → after* in every AI review; *What an ATS reads* in the Check tab shows the text extracted from your PDF and what would break.
- **AI conversation** in the editor: follow-up requests remember the earlier ones.
- **Import**: a job from its link (most job boards, SSRF-safe), a CV from PDF or Word, jobs from any site with the browser extension (`extension/`) or a bookmarklet; duplicate warnings.
- **Cover letters** in the same layout, font and colour as your CV.
- **Mock interview** with feedback per answer (score, STAR, a stronger version), voice input, and a printable interview brief.
- **Insights**: interview rates by match score, day, follow-ups, layout, country; requirements often missing in rejections. **Compare offers** side by side.
- **Follow-up sequence** (e.g. day 7 and 14) and *close it?* suggestions; the agenda as a calendar feed (Google, Outlook, Apple), on top of the in-app and desktop reminders.
- **Account** (no email needed): recovery codes at sign-up for a forgotten password, change password, export all data (JSON), delete the account. Admin fallback: `cd backend && npm run reset-password -- user@example.com`. AI usage per provider in *Settings → API keys*; repeated analyses and research are answered from history.
- **Share a CV** with a read-only link and a view count.

## Configuration

Optional in development. Each service has its own `.env.example`; copy it to `.env` in the same folder.
The only value shared between services is `AI_SERVICE_TOKEN`: set the **same** value in `backend/.env` and
`ai-service/.env` before going to production. Set `APP_URL` in `backend/.env` to the address of the web app (used in the
calendar feed link).

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| "The AI service is not running" | Start the ai-service (terminal 2) |
| "use different tokens" | Same `AI_SERVICE_TOKEN` in `backend/.env` and `ai-service/.env` |
| "No LaTeX engine is installed" | `cd backend && npm run setup:latex`, then restart the backend |
| First compile slow or times out | Tectonic downloads packages once; compile again |
| "address already in use" / "Found another Vite dev process" | That service is already running in another terminal |
| "…rejected your API key" / "rate limit" / "daily quota" | Settings → API keys: replace the key, wait, or add the other provider |

See [PLAN.md](PLAN.md) for the roadmap.
