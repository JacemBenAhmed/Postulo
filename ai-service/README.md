# Postulo · ai-service

All the AI: Groq and Gemini providers with automatic fallback, company & recruiter research, CV
editing / tailoring, job analysis and email writing. Python + FastAPI. Stateless: it stores nothing. Only the **backend** calls it, sending
the current user's keys with each request and a shared token in `X-Internal-Token`.

## Run

Needs Python 3.10+.

```bash
python -m venv .venv
# Windows
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
# macOS / Linux
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m uvicorn app.main:app --reload --port 8000
```

- Health: http://127.0.0.1:8000/health
- Interactive API docs: http://127.0.0.1:8000/docs

Configuration is optional: copy `.env.example` to `.env`. `AI_SERVICE_TOKEN` must be the **same** value as in
`backend/.env` (a development default is used when both are empty; required when `ENV=production`).

**Tests** (no server, no real key needed): `.venv\Scripts\python -m pytest` (Windows) or
`.venv/bin/python -m pytest`.

## API

Every `/v1/*` route needs the `X-Internal-Token` header.

| Route | Purpose |
| --- | --- |
| `GET /health` | Liveness (no token) |
| `POST /v1/keys/test` | Check a key with a free provider call. Rejected → 424; rate limited → a status to store |
| `POST /v1/research` | Company profile + contacts with a 0–10 confidence score (Gemini + Google Search, Groq fallback) |
| `POST /v1/cv/edit` | Edit a LaTeX CV from an instruction, or tailor it to a job description. Never invents experience |
| `POST /v1/job/analyze` | Job description → company, role, location, language, must-have / nice-to-have, keywords |
| `POST /v1/email/generate` | Subject + email (application, follow-up, thank-you) in FR or EN, in the style of the user's example |
| `POST /v1/profile/extract` | CV (LaTeX or text) → master-profile entries, copied facts only |
| `POST /v1/letter/generate` | Cover letter text (subject, salutation, paragraphs, closing) in the CV's language; the backend lays it out |
| `POST /v1/interview/mock` | Mock interviewer: feedback on the last answer (score, STAR, better answer) and the next question |

`/v1/cv/edit` also takes the master profile (facts it may bring in, marked "From profile:" in the changes) and the
earlier turns of the conversation. `/v1/cv/convert` takes `sourceIsText` for CVs read from a PDF or Word file.

Answers include `keyEvents` (for example "groq: quota_exceeded"), which the backend stores as the key's status.
Errors: `{ "error": { "code", "message", "provider", "retryAfterSeconds" }, "keyEvents": [...] }` with codes
`ai_no_key` (412), `ai_invalid_key` (424), `ai_rate_limited` / `ai_quota_exceeded` (429),
`ai_model_unavailable` (503), `ai_provider_error` / `ai_bad_output` (502). Messages are written for end users.

## Structure

| Path | Contents |
| --- | --- |
| `app/main.py` | FastAPI app, routes, token check, error format |
| `app/config.py` | Settings from `.env` (port, token, model names) |
| `app/providers/` | `groq.py`, `gemini.py` (plain HTTP, no SDKs) and `generate_with_fallback` |
| `app/errors.py` | `AiError` and every user-facing message |
| `app/research/` | Prompt, lenient parsing, scoring (incl. DNS MX check), orchestration |
| `app/cv/service.py` | CV edit / tailor prompt and answer parsing |
| `app/emails.py` | Email writing: brief, style example, cliché check and one automatic rewrite |
| `app/jobs.py` | Job description analysis |
| `app/text.py` | LaTeX CV → plain text for the AI |
| `app/schemas.py` | Request bodies (camelCase JSON) |
| `tests/` | pytest: scoring, parsing, API with mocked providers |

Model names: `GROQ_MODEL`, `GROQ_SEARCH_MODEL`, `GEMINI_MODEL` in `.env` (defaults in `app/config.py`).
