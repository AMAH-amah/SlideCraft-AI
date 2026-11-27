# AI Project Context

Primary context source for AI agents working on this project. Read this file before editing code, then use the linked docs (if present in `docs/`) for deeper details.

## Project Summary

SlideCraft AI is a local full-stack AI presentation builder.

- Frontend: Vite, React 19, TypeScript, React Router, Zustand, Tailwind CSS, Framer Motion.
- Backend: Express 5 ESM server with JWT auth, JSON-file persistence, OpenRouter LLM calls through Axios, Resend for transactional email.
- Persistence: filesystem JSON under `server/data/` (`users.json`, `projects/<userId>/`), not a database.
- Main product flow: register (email OTP verification required) / login -> dashboard -> chat requirements -> extract brief -> create plan -> generate/review/fix HTML slides -> preview/edit -> export PDF or PPTX.
- Security posture: this project has undergone a structured security hardening pass (see "Security Model" below). Treat every existing guard as intentional — do not remove or weaken it while implementing new features.

## Source Of Truth

- App shell and routing: `src/App.tsx`, `src/main.tsx`.
- Global presentation/project state: `src/store/useAppStore.ts`.
- Auth state: `src/store/useAuthStore.ts`, `server/routes/auth.js`, `server/middleware/auth.js`.
- Theme state: `src/store/useThemeStore.ts`, `src/components/ThemeProvider.tsx` (two-way toggle only: `light` | `dark`, no `system` option).
- API client wrappers: `src/services/api.ts`, `src/services/authApi.ts`.
- LLM prompt/API endpoints and model allowlist: `server/index.js`.
- Email delivery (OTP, account-exists notice, password reset): `server/mailer.js`.
- Project persistence API: `server/routes/projects.js`, `server/fileStore.js`.
- Slide rendering sandbox: `src/components/LivePreview.tsx`.
- Export (PDF/PPTX): `src/pages/Preview.tsx` (`renderSlidesToImages`, `handleExportPDF`, `handleExportPPTX`).
- Design tokens and semantic classes: `src/index.css`.

## AI_AGENT_RULES

- Read `AI_PROJECT_CONTEXT.md` first.
- Never modify unrelated files.
- Prefer minimal edits that preserve existing patterns.
- Trace dependencies before changing shared stores, services, prompt contracts, auth middleware, `LivePreview`, or filesystem persistence.
- Do not rewrite working code unnecessarily.
- Do not treat `dist/` or `node_modules/` as source.
- Do not copy secrets from `.env` into docs, logs, commits, or UI.
- **Never reintroduce a fixed vulnerability.** Specifically: never add a hard-coded/default JWT secret, never expose an AI endpoint without `verifyToken` + the per-user quota, never accept a `model` value without checking it against `ALLOWED_MODELS`, never use a raw `:id` route param in a file path without UUID validation, and never store a one-time code as plaintext.
- If a new AI-facing or project-facing route is added, it must go through `verifyToken` (and `aiRateLimit` if it calls the LLM), matching the existing pattern in `server/index.js`.
- If the model allowlist changes, update it in both `server/index.js` (`ALLOWED_MODELS`) and `src/pages/Settings.tsx` (`ALLOWED_MODELS`) — the two lists must stay identical.
- Before editing, identify affected files, dependent systems, and verification steps.
- After editing, explain changed files, side effects, risks, and how to test.
- If architecture changes are needed, explain why first.

## High-Impact Files

| File | Why It Is High Impact |
| --- | --- |
| `src/store/useAppStore.ts` | Owns project shape, active workflow state, auto-save, server sync, model settings, slide mutations. |
| `server/index.js` | Owns server startup, OpenRouter integration, the AI model allowlist, global + per-user rate limiting, health check, all LLM prompt contracts. |
| `server/routes/auth.js` | Owns registration, login, OTP verification, password reset, the users-file mutex lock, and the anti-enumeration response shape. High risk of reintroducing a fixed vulnerability if edited carelessly. |
| `server/routes/projects.js` | Owns per-user project CRUD, UUID validation, and file write locks. Bugs can corrupt or expose data across users. |
| `server/middleware/auth.js` | JWT verification and token generation. Loads its own `dotenv.config()` — do not remove, this fixes a real import-order bug (see Section "Resolved Issues"). |
| `server/mailer.js` | All outbound email (verification OTP, account-exists notice, password-reset OTP) via Resend. |
| `src/services/api.ts` | Central frontend API client and global Axios auth interceptor. |
| `src/pages/Generation.tsx` | Sequential AI pipeline orchestration, slide status transitions, per-slide `AbortController` for immediate cancellation. A failed slide must `continue`, never `return`, out of the loop. |
| `src/pages/Preview.tsx` | Manual regeneration, code editing, fullscreen, PDF and PPTX export. |
| `src/pages/Settings.tsx` | Model selection dropdown (must mirror the server allowlist) and theme toggle. |
| `src/components/LivePreview.tsx` | Sandboxed generated-slide renderer and editable iframe bridge. |

## Architecture At A Glance

```text
Browser
  src/App.tsx
    providers: ThemeProvider -> ToastProvider -> routes
    Zustand stores: useAuthStore, useAppStore, useThemeStore
    pages/components
      services/api.ts, services/authApi.ts
        /api/* via Vite proxy (Authorization: Bearer <JWT> attached automatically)

Express server
  server/index.js
    /api/auth -> server/routes/auth.js
    /api/projects -> server/routes/projects.js + verifyToken
    /api/llm, /api/client-brief, /api/presentation-plan,
    /api/generate-slide, /api/review-slide, /api/fix-slide
      -> verifyToken + aiRateLimit + ALLOWED_MODELS check -> OpenRouter
  server/mailer.js -> Resend (OTP emails, account-exists notice, password-reset emails)
  server/fileStore.js
    server/data/users.json
    server/data/projects/<userId>/index.json
    server/data/projects/<userId>/<projectId>.json
```

## Real Routes

Frontend routes in `src/App.tsx`:

| Path | Component | Purpose |
| --- | --- | --- |
| `/login` | `LoginPage` | Login, registration, OTP verification, forgot/reset password (single component, internal view switch). |
| `/` | `Dashboard` | List, create, open, rename, duplicate, delete projects. |
| `/chat` | `ClientChat` | Requirements interview and brief extraction. |
| `/brief-review` | `BriefReview` | Review/edit extracted brief and request plan. |
| `/plan-review` | `PlanReview` | Review/edit/reorder/add/remove planned slides. |
| `/generate` | `Generation` | Run slide generation/review/fix queue; supports immediate cancellation. |
| `/preview` | lazy `Preview` | Preview, edit HTML, regenerate slide, fullscreen, export PDF or PPTX. |
| `/settings` | `Settings` | Model config (dropdown, allowlisted only), review/fix toggle, theme (light/dark), server health. |

Backend API routes:

| Method/Path | Handler | Auth | Purpose |
| --- | --- | --- | --- |
| `GET /api/health` | `server/index.js` | No | Server/API-key health. |
| `POST /api/auth/register` | `server/routes/auth.js` | No (rate-limited) | Create/update pending user, send OTP. Generic response whether or not the email already exists (anti-enumeration). |
| `POST /api/auth/verify-email` | `server/routes/auth.js` | No (rate-limited) | Confirm OTP (hash-compared), mark verified, issue JWT. |
| `POST /api/auth/resend-code` | `server/routes/auth.js` | No (rate-limited) | Re-send a fresh verification OTP. |
| `POST /api/auth/login` | `server/routes/auth.js` | No (rate-limited) | Validate password; rejects unverified accounts. |
| `POST /api/auth/forgot-password` | `server/routes/auth.js` | No (rate-limited) | Send password-reset OTP if a verified account exists; same generic response either way. |
| `POST /api/auth/reset-password` | `server/routes/auth.js` | No (rate-limited) | Confirm reset OTP (hash-compared) and set a new, policy-validated password. |
| `GET /api/auth/me` | `server/routes/auth.js` | Yes | Validate current token and return user. |
| `POST /api/llm` | `server/index.js` | Yes (`verifyToken` + `aiRateLimit` + allowlist) | Generic OpenRouter proxy. |
| `POST /api/client-brief` | `server/index.js` | Yes (`verifyToken` + `aiRateLimit` + allowlist) | Convert chat to JSON brief. |
| `POST /api/presentation-plan` | `server/index.js` | Yes (`verifyToken` + `aiRateLimit` + allowlist) | Convert brief to slide plan JSON. |
| `POST /api/generate-slide` | `server/index.js` | Yes (`verifyToken` + `aiRateLimit` + allowlist) | Generate sandboxed slide HTML JSON. |
| `POST /api/review-slide` | `server/index.js` | Yes (`verifyToken` + `aiRateLimit` + allowlist) | Review generated HTML JSON. |
| `POST /api/fix-slide` | `server/index.js` | Yes (`verifyToken` + `aiRateLimit` + allowlist) | Fix generated HTML JSON. |
| `GET /api/projects` | `server/routes/projects.js` | Yes | List current user's project index. |
| `GET /api/projects/:id` | `server/routes/projects.js` | Yes (+ UUID validation) | Read full project JSON. |
| `POST /api/projects` | `server/routes/projects.js` | Yes | Create project JSON and index entry. |
| `PUT /api/projects/:id` | `server/routes/projects.js` | Yes (+ UUID validation) | Save full project and index entry. |
| `DELETE /api/projects/:id` | `server/routes/projects.js` | Yes (+ UUID validation) | Delete project and index entry. |
| `POST /api/projects/:id/duplicate` | `server/routes/projects.js` | Yes (+ UUID validation) | Duplicate project. |

## Security Model

All of the following are implemented and must be preserved by any future edit:

- **No default JWT secret.** `server/middleware/auth.js` calls `dotenv.config()` itself (import-order independent) and exits the process if `JWT_SECRET` is missing or under 32 characters.
- **AI endpoints require auth + quota + allowlist.** Every LLM-facing route runs `verifyToken`, then `aiRateLimit` (60 requests / 10 minutes per user ID, independent of the global per-IP limit), then an `ALLOWED_MODELS.includes(model)` check before any OpenRouter call is made.
- **UUID validation** on every `:id` route param in `routes/projects.js` prevents path traversal into another user's data.
- **Layered rate limiting:** global per-IP limiter on all of `/api` (30/min), a stricter per-IP+email limiter on auth routes (5/15min), a per-email OTP-send limiter (1/min), and the per-user AI quota above.
- **Password policy** (8+ chars, upper, lower, digit, special char) enforced server-side (authoritative) and mirrored client-side as a live checklist.
- **Mandatory email verification** via a 6-digit OTP (10-minute expiry) sent through Resend; login is rejected until verified.
- **Self-service password reset** reusing the same OTP mechanism, via a separate `resetCodeHash`/`resetExpires` pair (never shares state with email verification).
- **Anti-enumeration:** registration always returns the same response shape regardless of whether the email is new, pending, or already verified; an already-verified email instead receives a distinct "someone tried to register" notice by email, never via the API response.
- **Race-condition-safe writes:** a lightweight in-process mutex (`acquireLock`/`releaseLock`, keyed by `USERS_LOCK_KEY`) serializes read-check-write access to `users.json` across register/verify/resend/reset; the same pattern already existed for per-user project writes in `routes/projects.js`.
- **OTP codes are hashed** (SHA-256) before being written to `users.json`; the plaintext code exists only in memory and in the outbound email, never at rest.
- **Model allowlist mirrored client-side:** `Settings.tsx` exposes only the 8 allowlisted free-tier models via a `<select>`, matching `server/index.js` exactly — but the server-side check is the authoritative one and must never be removed even if the UI already constrains the choice.

## Resolved Issues (do not reintroduce)

- Hard-coded fallback JWT secret — removed.
- AI endpoints reachable without authentication — fixed (`verifyToken` added).
- Unrestricted AI model selection allowing cost abuse — fixed (server + client allowlist).
- No per-user cap on AI request volume — fixed (`aiRateLimit`).
- Path traversal via unvalidated project IDs — fixed (UUID validation).
- No brute-force protection on login/registration — fixed (dedicated rate limiter).
- Weak/absent password policy — fixed.
- No email ownership verification — fixed (OTP flow).
- `.env` not excluded from version control — fixed in `.gitignore`; rotate all credentials if it was ever committed before this fix.
- User enumeration via distinct registration responses — fixed (generic response + out-of-band notice).
- Race condition on concurrent registration — fixed (mutex lock).
- No account-recovery path — fixed (forgot/reset password flow).
- OTP codes stored in plaintext — fixed (SHA-256 hashed).
- Generation queue halting entirely after one slide's JSON failed to parse — fixed (`continue` instead of `return`; failed slide marked, rest of the queue proceeds).
- Cancel Generation only took effect between slides — fixed (per-slide `AbortController` aborts the in-flight request immediately).
- `dotenv.config()` running after `middleware/auth.js` was imported, causing `JWT_SECRET` to appear missing on startup — fixed (module loads its own dotenv).
- Export dropdown menu not rendering — fixed (CSS stacking/overflow issue on the toolbar container; `overflow-visible` + elevated `z-index`).
- Theme setting simplified from a three-way `light`/`system`/`dark` toggle to `light`/`dark` only, with a `persist` migration that converts any previously-stored `'system'` value.

## Known Open Gaps (not yet fixed — do not assume otherwise)

- No automated test files are present.
- CORS is currently unrestricted (`cors()` with no origin allowlist), and no HTTP security headers (e.g., Helmet.js) are configured.
- No token revocation or refresh mechanism — a JWT remains valid for its full lifetime even after logout.
- Data persistence is flat JSON files, not a transactional database — fine for this project's scope, but a real scalability/concurrency ceiling.
- Resend's free tier can only deliver to the developer's own verified address until a sending domain is verified — fine for local demo, blocks public multi-user deployment.
- Exported PPTX slides are flattened images, not editable native PowerPoint shapes/text (deliberate trade-off to preserve arbitrary AI-generated visual design).
- The system intentionally supports free-tier AI models only; no paid model is integrated. If one is added later, it must be gated behind a hard provider-side spending cap and a stricter per-user quota scoped to that model specifically — do not simply add it to `ALLOWED_MODELS` without those controls.
- Generated slide HTML is injected into a sandboxed iframe with `allow-scripts allow-same-origin`; this remains an inherent risk of the "render AI-generated HTML" feature and should be kept in mind for any change to `LivePreview.tsx` or the export rendering pipeline.

## Task-Oriented Index

| Task | Edit | Maybe Edit | Do Not Edit |
| --- | --- | --- | --- |
| Add/modify auth provider | `server/routes/auth.js`, `server/middleware/auth.js`, `src/services/authApi.ts`, `src/store/useAuthStore.ts`, `src/pages/LoginPage.tsx` | `src/App.tsx`, `src/services/api.ts` | LLM prompt endpoints unless auth must guard them. |
| Modify navbar/top actions | `src/components/Navbar.tsx` | `src/components/StepIndicator.tsx`, `src/store/useAppStore.ts` | Backend routes. |
| Modify sidebar/pipeline navigation | `src/components/Sidebar.tsx`, `src/components/StepIndicator.tsx` | `src/App.tsx`, page route names | Project persistence unless step names change. |
| Add API endpoint | `server/index.js` or `server/routes/*.js`, matching `src/services/*.ts` wrapper | `vite.config.ts` only if proxy changes | Zustand store until endpoint is actually consumed. |
| Change project schema | `src/store/useAppStore.ts`, `server/routes/projects.js`, existing `server/data/projects/*/*.json` migration plan | pages reading that field | `fileStore.js` unless storage mechanics change. |
| Change AI prompt handling | `server/index.js`, `src/utils/parseJSON.ts` if response parsing changes | `src/pages/ClientChat.tsx`, `BriefReview.tsx`, `Generation.tsx`, `Preview.tsx` | Auth/project routes. |
| Add or change an allowed AI model | `server/index.js` (`ALLOWED_MODELS`) **and** `src/pages/Settings.tsx` (`ALLOWED_MODELS`), kept identical | — | Do not add a model to only one of the two lists. |
| Add validation | Server route receiving untrusted input, frontend form/page using it | `src/store/useAppStore.ts` for shape validation | Styling-only files. |
| Change caching/auto-save behavior | `src/store/useAppStore.ts` | `server/routes/projects.js` locks | LLM endpoints. |
| Change slide preview sandbox | `src/components/LivePreview.tsx`, `server/index.js` `SANDBOX_RULES` | `src/pages/Preview.tsx`, `src/pages/Generation.tsx` | Auth files. |
| Change export behavior (PDF/PPTX) | `src/pages/Preview.tsx` (`renderSlidesToImages`, `handleExportPDF`, `handleExportPPTX`) | — | Auth/project routes. |
| Add file upload | New frontend upload UI, new Express route/middleware, filesystem storage design | Security docs, data layout | Current project JSON route without size/path validation. |
| Add notifications | `src/components/Toast.tsx`, calling page/component | Store only for persisted notification state | Backend unless server-sent notifications are added. |
| Add payment or a paid AI model | New backend routes/service, frontend pages/components, auth user model, provider-side spending cap | Security docs | Do not simply extend `ALLOWED_MODELS` without a spending cap and dedicated per-user quota for that model. |
| Add queue/background jobs | New server module; refactor `src/pages/Generation.tsx` orchestration only if server owns queue | Persistence schema for job state | Current sequential UI loop without a migration plan; preserve the `continue`-on-failure and `AbortController` cancellation behavior. |

## Deeper Docs (if maintained in `docs/`)

If a `docs/` folder with these files is kept up to date, consult it for depth beyond this summary. If any of these files do not exist or are stale, prefer this file and the actual source code as the source of truth.

- Architecture: `docs/ARCHITECTURE.md`
- File responsibilities and edit rules: `docs/FILE_MAP.md`
- End-to-end flows: `docs/FLOWS.md`
- Where to edit by task: `docs/EDIT_GUIDE.md`
- Dependency mapping: `docs/DEPENDENCIES.md`
- Security notes: `docs/SECURITY_NOTES.md`
- Testing guide: `docs/TESTING_GUIDE.md`