# Postulo — Project Plan

An AI-powered workspace for daily job applications: paste a job description, get a CV tailored to it (LaTeX), check the ATS match, edit by hand or with an agent, compile, preview, download, and track the application.

---

## 1. Product vision

**One loop, done in under 5 minutes per job:**

```
Paste job  →  AI reads it  →  Score current CV  →  Agent tailors CV  →  Review diff
   →  Compile & preview  →  Re-score  →  Download PDF (+ cover letter)  →  Track application
```

### Core features (requested)
| # | Feature | Notes |
|---|---------|-------|
| F1 | LaTeX editor | Monaco editor, LaTeX syntax highlighting, autocomplete for common commands |
| F2 | Compile & preview | Server-side compile, live PDF preview, errors mapped to editor lines |
| F3 | Download | PDF + `.tex` source, auto-named `Firstname_Lastname_Company_Role.pdf` |
| F4 | Job description intake | Paste text (URL import later) → structured job: role, seniority, location, must-have, nice-to-have, keywords, language |
| F5 | AI tailoring agent | Rewrites summary, reorders/selects projects & experience, adapts skills section, adjusts wording to the job's keywords |
| F6 | Region / CV type | EU, France, Germany (DACH), UK, US/Canada, Gulf: page length, photo, personal info, date formats, language, section order |
| F7 | ATS score | Before/after score with a breakdown, not a single magic number |
| F8 | Agent chat on the CV | "Make it one page", "Emphasize backend", "Translate to French": the agent edits and you review |

### Extra ideas (proposed)
| # | Feature | Why it helps |
|---|---------|--------------|
| X1 | **Master profile** | One source of truth with ALL your experiences, projects, skills, and tags. The AI *selects and rephrases* from it instead of making things up. This is what makes tailoring reliable. |
| X2 | **Diff review** | Every AI change shows as a diff (accept/reject per change). You stay in control. |
| X3 | **Gap report** | "The job asks for Kubernetes, but it's not in your profile." Choose: *I know this → add to profile*, or *skip*. No fabrication. |
| X4 | **Application tracker** | Kanban: Saved → Applied → Interview → Offer / Rejected. Each card links to the exact CV + JD used. |
| X5 | **Versions per application** | Every tailored CV is saved as a version of the base CV, so you can always see what you sent to whom. |
| X6 | **Cover letter generator** | Same LaTeX pipeline and same tone, matched to the job and region. |
| X7 | **JD keyword highlighter** | The job description with keywords colored: found in CV / missing / irrelevant. |
| X8 | **ATS parse preview** | Shows the plain text an ATS would extract from your PDF. Catches broken columns, icons, and tables. |
| X9 | **Interview prep** | Likely questions from the JD + your CV, plus STAR-format talking points for your matching projects. |
| X10 | **Daily dashboard** | Applications today/this week, goal and streak, average score, response rate, follow-ups due. |
| X11 | **Follow-up reminders** | "Applied 7 days ago, no answer": draft a follow-up email. |
| X12 | **Command palette (Ctrl+K)** | Compile, new application, switch template, ask the agent: all from the keyboard. |
| X13 | **Multi-language output** | EN / FR / DE versions generated from the same profile. |
| X14 | **Browser extension (later)** | One click on any job page → sent to Resumy. |

### Non-negotiable principle: honest tailoring
The AI may **select, reorder, rephrase, emphasize, and translate**. It must **not invent** experience, tools, degrees, or numbers. Tech is "changed" by bringing relevant items from your master profile to the front. Missing tech goes to the Gap report (X3), where you decide. This keeps every CV defensible in an interview.

---

## 2. Tech stack

| Layer | Choice | Reason |
|-------|--------|--------|
| Monorepo | **pnpm workspaces** | `apps/web`, `apps/api`, `packages/shared`; one language (TypeScript) everywhere |
| Frontend | **React + TypeScript + Vite** | As requested; fast dev server |
| Routing | TanStack Router (or React Router) | Typed routes |
| Server state | TanStack Query | Caching, retries, optimistic updates |
| UI state | Zustand | Small and simple |
| Styling | **Tailwind CSS + Radix UI primitives** | Accessible primitives, fully custom look (no default UI-kit styling) |
| Editor | **Monaco** (`@monaco-editor/react`) | VS Code-level editing, markers for LaTeX errors, diff editor built in |
| PDF preview | **pdf.js** (`react-pdf`) | Real rendering, text layer for ATS preview |
| Backend | **Node + Fastify + TypeScript** | Fast, light, shares types with the frontend |
| Validation | **Zod** (in `packages/shared`) | Same schemas on front, back, and for AI JSON output |
| DB | **SQLite + Prisma** to start → Postgres when deployed | Zero setup locally |
| LaTeX engine | **Tectonic** (in Docker) | Single binary, downloads packages on demand, deterministic; `latexmk` + TeX Live as fallback |
| AI providers | **Groq** + **Gemini** (free tiers) | Behind one provider interface with automatic fallback |
| Jobs/queue | In-process queue first (p-queue) | Compile and AI calls are rate-limited and serialized |

### AI routing (free-tier aware)
| Task | Primary | Fallback | Why |
|------|---------|----------|-----|
| JD parsing → structured JSON | Gemini Flash | Groq Llama 3.3 70B | Long context, reliable JSON |
| ATS semantic scoring | Gemini Flash | Groq | Long context (CV + JD) |
| Agent edits / chat | Groq Llama 3.3 70B | Gemini Flash | Very fast, good for interactive use |
| Fix LaTeX compile errors | Groq | Gemini | Short, fast loop |
| Translation / cover letter | Gemini Flash | Groq | Better multilingual quality |

API keys live **only in the backend `.env`** and are never sent to the browser. A usage meter in settings shows calls per provider per day, so you can see free-tier limits coming.

---

## 3. Architecture

```
apps/web (React)                         apps/api (Fastify)
┌──────────────────────────┐   HTTP/SSE   ┌────────────────────────────────┐
│ Editor (Monaco)          │◄────────────►│ /compile   → Tectonic (Docker) │
│ PDF preview (pdf.js)     │              │ /jobs      → JD parser (AI)    │
│ Diff review              │              │ /score     → ATS engine        │
│ Agent chat (streaming)   │              │ /agent     → tailoring agent   │
│ Tracker / Dashboard      │              │ /profile, /cvs, /applications  │
└──────────────────────────┘              │ AI provider layer (Groq|Gemini)│
             ▲                            │ Prisma → SQLite/Postgres       │
             └── packages/shared (Zod schemas + types) ──┘
```

### How the agent edits LaTeX safely
1. **Plan:** the AI reads the JD analysis + master profile + current `.tex` and returns a JSON edit plan (which sections, why).
2. **Patch:** the AI returns **search/replace patches** (not a whole new file), validated with Zod.
3. **Apply + compile:** the patches are applied in a sandbox and compiled.
4. **Self-repair:** if compilation fails, the error log goes back to the AI (max 3 attempts).
5. **Review:** you see the diff with the reason for each change, accept/reject each one, and the new score.

### ATS score engine (hybrid, explainable)
| Component | Weight | Method |
|-----------|--------|--------|
| Hard-skill keyword coverage | 40% | Deterministic matching, normalized with synonyms (`JS`↔`JavaScript`, `k8s`↔`Kubernetes`) |
| Must-have requirements | 20% | AI rubric: met / partial / missing, with evidence quoted from the CV |
| Experience & seniority fit | 15% | Years and level vs. JD |
| Job title alignment | 10% | Title/summary similarity |
| Parsability | 10% | Text extracted from the compiled PDF: columns, icons, tables, fonts |
| Format & region rules | 5% | Length, sections, photo/personal info for the target region |

The score is shown as **an estimate with reasons**, never as a guarantee. Real ATS systems differ.

### Data model (first version)
- `Profile`: identity, contacts, links, languages
- `ProfileItem`: experience / project / education / skill / certification, with tags and bullet variants
- `Template`: LaTeX template + region rules
- `CV`: `.tex` source, template, region, language, parent version
- `Job`: raw JD, parsed JSON, company, role, location, URL
- `Application`: job + CV version + cover letter + status + dates + notes
- `Score`: CV × Job → breakdown JSON
- `AgentRun`: prompt, plan, patches, outcome (for history and debugging)

---

## 4. Design direction

Goal: looks like a **serious professional tool** (in the family of Linear, Overleaf, Notion, Raycast), not a generated "AI app".

**Avoid:** purple/blue gradients, glassmorphism, sparkle ✨ icons on everything, big rounded cards with an icon in a circle, emoji headings, centered hero layouts inside the app, glowing "AI" buttons.

### Three directions to choose from

**A. "Studio": dense, keyboard-first (recommended)**
- Graphite neutrals (light and dark), one sharp accent (e.g. signal orange or deep green)
- Inter / Geist for UI, JetBrains Mono for code and numbers
- 3-pane workspace: *Job | Editor | Preview*, resizable, thin 1px borders, 6px radius
- Feels like an IDE for job applications; best for daily heavy use

**B. "Paper": editorial and calm**
- Warm off-white paper, ink-black text, serif headings (e.g. Newsreader / Source Serif)
- The CV preview is the hero; panels feel like documents on a desk
- Elegant and distinctive; slightly less dense

**C. "Swiss": grid and data**
- Strict grid, big tabular numbers for scores, monochrome + one primary color
- Strongest for the dashboard/tracker; the editor feels more neutral

**Signature details (whichever direction):**
- Score shown as a **segmented bar per component**, not a generic circular gauge
- Diffs styled like code review (subtle red/green gutters, reason on hover)
- Status chips in the tracker with clear, muted colors
- Micro-interactions only where useful (compile progress, patch applied); no decorative animation
- Full dark mode, keyboard shortcuts shown in tooltips

---

## 5. Screens

1. **Dashboard**: today's goal, recent applications, average score, follow-ups due
2. **New application**: paste JD → parsed job card + keyword highlight + gap report + "Tailor" button
3. **Workspace**: Job panel | LaTeX editor (+ agent chat drawer) | PDF preview (+ ATS text tab), score bar at the top
4. **Diff review**: the agent's changes, accept/reject, before → after score
5. **Master profile**: experiences, projects, skills with tags; import from existing CV
6. **Templates**: region/type templates with preview
7. **Tracker**: Kanban + table view, filters by status/region/date
8. **Settings**: API key status, provider usage, default region/language, identity

---

## 6. Implementation roadmap

Each step ends with something usable. We build and verify one step at a time.

### Step 0: Project setup — done (npm workspaces; Docker deferred to Step 2)
- `git init` inside the project folder (your home folder is currently a git repo; this project gets its own)
- pnpm monorepo: `apps/web`, `apps/api`, `packages/shared`
- ESLint + Prettier + TS strict, `.env.example`, `.gitignore`
- Docker Compose with the API + Tectonic
- **Done when:** `pnpm dev` starts web + api and the web app calls `/health`

### Step 1: Design system & app shell — done, then redesigned ("Bright & friendly")

### Step 1b: Accounts, per-user API keys, company research — done
- Folders: `frontend/`, `backend/`, `ai-service/`, `shared/`
- Email + password accounts, httpOnly session cookies, login lockout
- Each user's Groq / Gemini keys: tested on save, stored AES-256-GCM encrypted, reminder banner when missing or broken, clear messages for invalid key / rate limit / daily quota, automatic fallback between providers
- Company & recruiter research (Gemini + Google Search, Groq compound fallback): company profile, contacts with LinkedIn / email and a 0–10 confidence score with reasons
- Step 3 (AI provider layer) and the auth part of Step 11 are therefore done early
- Pick direction A/B/C → design tokens (color, type, spacing, radius) for light and dark
- Base components on Radix: Button, Input, Tabs, Dialog, Dropdown, Tooltip, Toast, Resizable panels, Command palette
- App shell: sidebar navigation, routes for all screens (empty states)
- **Done when:** you can click through every screen in the final look

### Step 1c: ai-service in Python (FastAPI) — done
- `ai-service/` rewritten in Python: providers, fallback, research, plus a new CV edit / tailor endpoint
- Backend calls it over HTTP with a shared internal token; README documents each service

### Step 1d: Standalone services — done
- No root monorepo: `frontend/`, `backend/`, `ai-service/` each have their own dependencies, config, .env, tests and README
- API contracts copied into backend (`src/contracts.ts`) and frontend (`src/lib/contracts.ts`)
- Tectonic moved to `backend/tools/`; VS Code task "Postulo: start all"

### Step 2b: Real data, emails, click-to-code — done
- Sample data removed: Home, Tracker, Profile and Templates read real data
- Applications: tracker (board + table), detail page, notes, dates, follow-up in 7 days, CSV export, AI job analysis that fills the form
- Emails: application / follow-up / thank-you, FR or EN, style examples, cliché check + automatic rewrite
- CV editor: font measurement fix (cursor offset), no auto-closed `$`, pdf.js preview, click in the PDF → jump to the LaTeX line (SyncTeX)
- Templates: Classic, Modern, CV français
- `./postulo.sh start | stop | restart | status | logs | setup` manages the three services

### Step 2: LaTeX workspace — done (Tectonic, Monaco, autosave, problems, downloads, AI edit + diff review)
- Monaco with LaTeX language + snippets
- `POST /compile` → Tectonic → PDF; error log parsed into editor markers
- PDF preview with zoom and page count; compile on Ctrl+S
- Download PDF and `.tex`; seed with your current CV + 2 clean ATS-friendly templates
- **Done when:** you edit your CV, compile, see it, and download it — Overleaf-lite

### Step 3: AI provider layer
- Unified `AIProvider` interface (Groq, Gemini), streaming, JSON mode + Zod validation, retry/fallback on 429, usage logging
- **Done when:** a test endpoint returns validated JSON from both providers and falls back automatically

### Step 4: Master profile
- Import: paste LaTeX / upload PDF → AI extracts into `Profile` + `ProfileItem`s, you correct the result
- Profile editor: items, tags, multiple bullet variants
- **Done when:** your whole career is in structured form and editable

### Step 5: Job intake & analysis
- Paste JD → structured job (role, seniority, region, language, must/nice-to-have, keywords)
- Keyword highlighter + gap report against the profile
- **Done when:** pasting any JD gives a clean job card in under 5 seconds

### Step 6: ATS scoring engine
- Keyword engine + synonym dictionary, AI rubric, PDF text extraction for parsability
- Score bar + detailed breakdown + "how to improve" list
- **Done when:** current CV × job → explainable score

### Step 7: Tailoring agent
- Plan → patches → compile → self-repair loop, streamed to the UI step by step
- Diff review screen with accept/reject per change, before/after score
- Agent chat for free-form instructions ("one page", "more backend", "in French")
- **Done when:** one click produces a tailored, compiling CV you can review change by change

### Step 8: Regions & CV types
- Region rule sets (EU/FR/DACH/UK/US-CA/Gulf): page limit, photo, personal info, date format, section order, language
- Auto-detected from the job's location, can be overridden; templates per region
- **Done when:** the same job in Berlin vs. Toronto gives correctly different CVs

### Step 9: Applications & versions
- Save each tailored CV as a version linked to the job; tracker Kanban + table
- Dashboard stats, daily goal, follow-up reminders
- **Done when:** your daily routine (apply → track → follow up) runs fully in Resumy

### Step 10: Extras
- Cover letter (LaTeX, same pipeline), interview prep, multi-language output, follow-up email drafts
- JD import from URL (where the site allows it)

### Step 11: Hardening & release
- Tests: unit (score engine, patch applier), API integration, a few Playwright end-to-end flows
- Compile sandbox limits (timeout, no shell-escape, size caps), rate limiting
- Optional auth (if multiple users) and deployment (e.g. Render/Fly.io for API + Docker, Vercel for web)

### Later
Browser extension (X14), email/calendar integration for interviews, analytics on which CV versions get answers.

---

## 7. Open decisions (defaults in bold)

1. Users: **just you (local, no login) first**, multi-user with auth later?
2. Running: **locally with Docker** first, deploy later?
3. Design direction: **A "Studio"**, B "Paper", or C "Swiss"?
4. Your current CV: do you already have it in LaTeX? (If yes, it becomes the seed template in Step 2.)
5. Main target markets: e.g. France / Germany / remote EU / Canada? (Decides which region rules come first.)
