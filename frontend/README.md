# Postulo · frontend

The web app: every screen, including the LaTeX CV editor. React 19 + TypeScript, Vite, Tailwind CSS,
Radix UI, TanStack Query, Monaco editor. It talks only to the **backend** (never to AI providers).

## Run

Needs Node 20.19+ and the backend running (see `../backend/README.md`).

```bash
npm install
npm run dev          # http://localhost:5173
```

`/api/*` requests are forwarded to the backend at `BACKEND_URL` (default `http://127.0.0.1:4000`).
To change it, copy `.env.example` to `.env`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Typecheck + production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` / `npm run lint` / `npm run format` | Checks and formatting |

## Structure

| Path | Contents |
| --- | --- |
| `src/main.tsx` | Routes and providers |
| `src/pages/` | One file per screen: Dashboard, NewApplication, ApplicationDetail, Tracker, Emails, Research, Profile, Templates; `editor/` = CV editor, `settings/`, `auth/` |
| `src/layout/` | `AppShell` (login guard, sidebar, key reminder), `AuthLayout`, command palette (Ctrl+K) |
| `src/components/` | Shared pieces: `EmailComposer`, `PdfViewer` (pdf.js, click-to-code), `KeyReminder`, `ConfidenceMeter`… and `ui/` base components |
| `src/lib/api.ts` | `fetch` wrapper: sends the session cookie, turns errors into `ApiError` |
| `src/lib/queries.ts` | One TanStack Query hook per API call |
| `src/lib/contracts.ts` | API types and Zod schemas (a copy of `backend/src/contracts.ts`: keep them in sync) |
| `src/lib/monaco.ts` | Monaco editor bundled locally, with a LaTeX mode, snippets and themes |
| `src/lib/format.ts` | Date helpers ("12 Nov", "in 3 days") |
| `src/styles/index.css` | Design tokens (colours, type, radius) for light and dark mode |

The CV editor page is lazy-loaded, so Monaco and pdf.js are only downloaded when you open it.
Clicking in the PDF preview sends the page and position to the backend, which answers with the LaTeX line
(SyncTeX); the editor jumps there and highlights it.
