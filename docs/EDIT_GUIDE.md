# Edit Guide

Use this file to choose exact edit locations. Prefer the smallest edit that satisfies the task.

## Before Editing Checklist

- Identify the task category below.
- Read the listed primary files.
- Check related files only if the primary edit changes contracts, state shape, route paths, or response shapes.
- Do not edit `dist/`, `node_modules/`, or legacy `testing/old/` unless explicitly requested.
- Do not copy `.env` secrets into code/docs/logs.

## If Task Is Related To Login/Auth

Edit:

- `src/pages/LoginPage.tsx` for login/register UI, form behavior, old localStorage migration.
- `src/services/authApi.ts` for auth endpoint payload/response path changes.
- `src/store/useAuthStore.ts` for persisted client session shape.
- `server/routes/auth.js` for registration/login/me behavior.
- `server/middleware/auth.js` for JWT verification, claims, expiry, secret handling.

Maybe edit:

- `src/App.tsx` for session initialization/auth gating.
- `src/services/api.ts` if Authorization interceptor behavior changes.
- `server/routes/projects.js` if auth claims used for project scoping change.

Never edit:

- `server/index.js` LLM prompts unless adding auth to LLM endpoints.
- `src/pages/Generation.tsx` or `Preview.tsx` unless auth gates AI work.

Risks:

- Existing `users.json` shape may need migration.
- Token storage is localStorage-based.
- Plaintext password is currently stored on registration and should be removed with care.

## If Task Is Related To UI Styling

Edit:

- Target component/page file for local layout and classes.
- `src/index.css` for shared tokens, semantic utilities, global animations.

Maybe edit:

- `src/components/ThemeProvider.tsx` and `src/store/useThemeStore.ts` for theme behavior.
- `tailwind.config.js` for Tailwind scan paths or shared theme extension.

Never edit:

- Backend routes for visual-only changes.
- `useAppStore.ts` unless UI needs new persisted state.

Risks:

- Classes like `bg-base`, `text-primary`, `glass-card` are custom semantic utilities in `src/index.css`.
- Some components hard-code slate colors instead of using semantic classes.

## If Task Is Related To Navbar

Edit:

- `src/components/Navbar.tsx`.

Maybe edit:

- `src/components/StepIndicator.tsx` for center workflow indicator.
- `src/store/useThemeStore.ts` for theme cycle semantics.
- `src/store/useAuthStore.ts` if logout behavior changes.

Never edit:

- `server/routes/projects.js` unless navbar action changes project persistence.

## If Task Is Related To Sidebar Or Step Navigation

Edit:

- `src/components/Sidebar.tsx`.
- `src/components/StepIndicator.tsx`.

Maybe edit:

- `src/App.tsx` if route paths change.
- `src/store/useAppStore.ts` if `currentStep` union changes.
- `Dashboard.tsx` route map if opening projects changes.

Never edit:

- LLM prompt endpoints for navigation-only work.

Risks:

- Step IDs must remain aligned across store union, routes, Dashboard route map, Sidebar, and StepIndicator.

## If Task Is Related To Dashboard/Projects

Edit:

- `src/pages/Dashboard.tsx` for dashboard UI and project actions.
- `src/store/useAppStore.ts` for project CRUD state behavior.
- `server/routes/projects.js` for backend CRUD/storage behavior.
- `src/services/api.ts` for project endpoint wrappers.

Maybe edit:

- `server/fileStore.js` only if storage mechanics change.
- `src/App.tsx` if app should load projects differently.

Never edit:

- `server/index.js` LLM prompts.

Risks:

- Dashboard project objects are lightweight index entries, not full project files.
- Full project changes require `useAppStore` and `server/routes/projects.js` alignment.

## If Task Is Related To Database/Storage

There is no DB. Storage is JSON files.

Edit:

- `server/routes/projects.js` for project file schema and index metadata.
- `server/routes/auth.js` for user file schema.
- `server/fileStore.js` for low-level read/write/delete/data root.
- `src/store/useAppStore.ts` for frontend project TypeScript schema and state mutations.

Maybe edit:

- Existing data under `server/data/` only for deliberate local migration/testing.
- `src/pages/*` that read/write changed fields.

Never edit:

- `mongoose` setup because none exists.
- `dist/` generated output.

Migration notes:

- Existing JSON files may not have new fields.
- Add defensive defaults when loading or rendering changed schema.
- Keep `index.json` and full project files consistent.

## If Task Is Related To AI Prompts Or Models

Edit:

- `server/index.js` for server-side prompt contracts and OpenRouter payloads.
- `src/pages/ClientChat.tsx` for frontend chat interview prompt sent to `/api/llm`.
- `src/pages/Settings.tsx` for model UI/default choices shown to users.
- `src/store/useAppStore.ts` for default model config and persisted settings shape.

Maybe edit:

- `src/utils/parseJSON.ts` if response format/parser tolerance changes.
- `src/pages/BriefReview.tsx`, `Generation.tsx`, `Preview.tsx` if response shape changes.

Never edit:

- Project CRUD routes unless AI outputs need persisted schema changes.

Risks:

- Frontend assumes OpenRouter response shape `choices[0].message.content`.
- Prompt output schemas must match TypeScript interfaces in `useAppStore.ts`.
- Generated slide prompt must remain compatible with `LivePreview.tsx` iframe sandbox.

## If Task Is Related To Slide Generation Pipeline

Edit:

- `src/pages/Generation.tsx` for full queue behavior.
- `src/pages/Preview.tsx` for single-slide regeneration.
- `server/index.js` for generate/review/fix prompt contracts.
- `src/services/api.ts` for endpoint wrappers.
- `src/store/useAppStore.ts` for slide status/schema changes.

Maybe edit:

- `src/components/Sidebar.tsx` and `Dashboard.tsx` if status display changes.
- `src/components/LivePreview.tsx` if generated code requirements change.

Never edit:

- Auth route files unless generation must be auth-gated.

Risks:

- `Generation.tsx` and `Preview.tsx` duplicate regenerate/review/fix logic; keep contracts aligned.
- `enableReviewFix` changes status flow.
- Queue cancellation is cooperative only between slides.

## If Task Is Related To Slide Preview/Sandbox

Edit:

- `src/components/LivePreview.tsx` for iframe rendering/editing/scaling.
- `src/pages/Preview.tsx` for preview UI, code editor, fullscreen, PDF export.
- `server/index.js` `SANDBOX_RULES` if generated HTML rules change.

Maybe edit:

- `src/index.css` only for outer app preview container styles, not iframe injected styles.

Never edit:

- `src/pages/Generation.tsx` unless generated output contract changes.

Risks:

- Sandboxed iframe currently allows scripts and same-origin.
- Generated HTML can include `<style>` and script behavior if prompt allows; restrictions are prompt-based, not enforced by sanitizer.
- Export path has separate iframe HTML and CSS overrides; changes to preview may need export parity.

## If Task Is Related To PDF Export

Edit:

- `src/pages/Preview.tsx` `handleExport`.

Maybe edit:

- `src/components/LivePreview.tsx` only if preview/export base HTML should be shared.
- `server/index.js` prompt if generated slides need export-safe constraints.

Never edit:

- Backend project routes unless export files are stored server-side.

Risks:

- html2canvas does not handle all CSS features; existing code forces gradient text fallback and animation freeze.
- External fonts/Tailwind CDN must load before capture.

## If Task Is Related To Adding An API Endpoint

Edit:

- `server/index.js` for simple/global or LLM-related endpoint.
- `server/routes/<new-or-existing>.js` for grouped domain endpoints.
- `src/services/api.ts` or `src/services/authApi.ts` for frontend wrapper.

Maybe edit:

- `src/store/useAppStore.ts` if endpoint changes global/project state.
- `vite.config.ts` only if path prefix or backend target changes.

Never edit:

- UI pages until service contract is clear.

Checklist:

- Decide if endpoint requires `verifyToken`.
- Validate request body.
- Define response shape.
- Add frontend wrapper.
- Update flows/docs if new high-level flow is introduced.

## If Task Is Related To Validation

Edit:

- Server route receiving untrusted input first.
- Frontend form/page for immediate UX feedback second.
- `src/utils/parseJSON.ts` only for LLM response parsing validation.

Maybe edit:

- Store actions if invalid state can be created locally.

Never edit:

- Styling-only files.

## If Task Is Related To Caching/Auto-Save

Edit:

- `src/store/useAppStore.ts` `queueSave` and CRUD methods.

Maybe edit:

- `server/routes/projects.js` if backend needs conflict detection, versioning, or partial updates.
- `src/pages/Preview.tsx` if code editor save behavior changes.

Never edit:

- `server/fileStore.js` unless low-level write semantics change.

Risks:

- Current saves write the entire active project.
- Large slide HTML makes frequent saves expensive.
- No conflict resolution between multiple browser tabs.

## If Task Is Related To File Upload

No upload exists.

Edit/create:

- New backend route module or route in `server/index.js` with auth and size/MIME validation.
- Storage logic under a new safe directory, not arbitrary paths.
- Frontend page/component and service wrapper.
- Project schema in `useAppStore.ts` if uploads attach to projects.

Never edit:

- Existing project save endpoint to accept arbitrary base64 blobs without size limits.

## If Task Is Related To Payments

No payment exists.

Edit/create:

- New payment service/backend routes.
- User/account schema in `server/data/users.json` with migration plan.
- Frontend billing UI.
- AI endpoint gating if required.

Never edit:

- Existing auth/project route behavior without a clear billing model.

## If Task Is Related To Background Jobs/Queues

No server queue exists.

Edit/create:

- New server job module and persisted job state.
- New API endpoints for enqueue/status/cancel.
- Refactor `Generation.tsx` from direct sequential calls to job polling or streaming.

Maybe edit:

- `src/store/useAppStore.ts` for job IDs/status.

Never edit:

- Current sequential pipeline blindly into a partial queue; design state transitions first.

## After Editing Checklist

- Run `npm run build` for TypeScript/build verification when frontend or shared types changed.
- Run `npm run lint` for lint verification when practical.
- Manually test route/flow affected by the change.
- Explain modified files, behavior changes, side effects, and remaining risks.
