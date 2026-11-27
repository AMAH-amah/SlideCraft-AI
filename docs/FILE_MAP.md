# File Map

This map focuses on source files that agents are likely to edit. Generated `dist/`, `node_modules/`, and legacy `testing/old/` are not source-of-truth.

## Root And Config

### `package.json`

- Purpose: package metadata, scripts, dependencies.
- Main exports: none.
- Dependencies/imports: npm package graph.
- Files depending on it: tooling, install/build/runtime commands.
- Env vars: indirectly relies on backend `.env` during `npm run server` or `npm run dev`.
- Risks: changing scripts can break dev startup; dependencies include unused `mongoose`.
- When to edit: add/remove dependencies, change npm scripts.
- When not to edit: feature logic, UI changes, prompt changes.
- Related files: `package-lock.json`, `vite.config.ts`, `eslint.config.js`.

### `vite.config.ts`

- Purpose: Vite React plugin and dev server proxy/HMR settings.
- Responsibilities: proxy `/api` to backend target; configure host/HMR.
- Main exports: default Vite config.
- Dependencies/imports: `vite`, `@vitejs/plugin-react`.
- Files depending on it: Vite dev server; all frontend API calls during dev.
- Risks: proxy target mismatch breaks every `/api` call; keep it aligned with backend `PORT`.
- When to edit: backend port/host changes, proxy path changes, Vite plugin changes.
- When not to edit: API route logic, frontend feature logic.
- Related files: `server/index.js`, `.env`, `src/services/api.ts`, `src/services/authApi.ts`.

### `.env`

- Purpose: local backend environment variables.
- Responsibilities: `OPENROUTER_API_KEY`, `PORT`, `JWT_SECRET`.
- Security considerations: contains sensitive secrets; do not commit or copy values.
- When to edit: local setup only.
- When not to edit: code changes, docs that would expose values.
- Related files: `server/index.js`, `server/middleware/auth.js`, `vite.config.ts`.

## Frontend Entry And Shell

### `src/main.tsx`

- Purpose: React entrypoint.
- Responsibilities: mount `App` into `#root`; wrap with `StrictMode` and `ErrorBoundary`.
- Main exports: none.
- Dependencies/imports: React DOM, `src/index.css`, `App`, `ErrorBoundary`.
- Files depending on it: Vite entry via `index.html`.
- When to edit: add global top-level providers that must wrap the entire app.
- When not to edit: route additions; use `src/App.tsx` instead.
- Related files: `index.html`, `src/App.tsx`, `src/components/ErrorBoundary.tsx`.

### `src/App.tsx`

- Purpose: app providers, auth gate, layout, routing, session initialization.
- Responsibilities: define routes; show `LoginPage` when unauthenticated; load current user and project list when auth exists; render Navbar/Sidebar; lazy-load Preview.
- Main exports: default `App`.
- Main functions: `PageLoader`, `AppInner`, `App`.
- Dependencies/imports: React Router, Framer Motion, pages, Navbar, Sidebar, stores, ToastProvider, ThemeProvider, `getMe`.
- Files depending on it: `src/main.tsx`.
- Env vars: none directly.
- Security: token validation uses `/api/auth/me`; invalid token triggers logout.
- Performance: `Preview` is lazy loaded because Monaco/PDF-related path is heavier.
- Risk areas: route path changes must match navigation in pages/components; `useEffect` session init depends on `isAuthenticated`.
- What breaks if modified: app routing, auth gating, initial project load, layout visibility.
- When to edit: add/remove routes, change global layout/providers, change session bootstrap.
- When not to edit: page-specific UI or API implementation.
- Related files: `src/pages/*`, `src/components/Navbar.tsx`, `src/components/Sidebar.tsx`, `src/store/useAppStore.ts`, `src/store/useAuthStore.ts`.

## Stores

### `src/store/useAppStore.ts`

- Purpose: central application/project workflow state.
- Responsibilities: TypeScript project models; project CRUD sync; active project mutations; auto-save; model settings; review/fix toggle.
- Main exports: interfaces `Message`, `Slide`, `PresentationPlan`, `ClientBrief`, `ModelConfig`, `Project`; `useAppStore`.
- Main functions: `newProject`, `syncFromProject`, store actions including `loadAllProjects`, `createProject`, `loadProject`, `deleteProject`, `duplicateProject`, `renameProject`, `queueSave`, `addMessage`, `setClientBrief`, `setPresentationPlan`, `updateSlide`, `resetSlides`, `setStep`, `setProjectName`, `clearProject`, `setModels`, `setEnableReviewFix`.
- Parameters/returns: store actions mostly mutate state; async CRUD methods return `Promise<void>`, except `createProject` returns `Promise<string>` project id.
- Dependencies/imports: Zustand `create`, `devtools`, `persist`, project service wrappers.
- Files depending on it: most pages/components: `App`, `Dashboard`, `ClientChat`, `BriefReview`, `PlanReview`, `Generation`, `Preview`, `Navbar`, `Sidebar`, `StepIndicator`, `Settings`.
- External services: backend `/api/projects` via `src/services/api.ts`.
- Data touched: full project JSON and project index through backend.
- Env vars: none directly.
- Security: do not store secrets here; model IDs are safe; auth token belongs in `useAuthStore`.
- Performance: `queueSave` debounce prevents saving on every keystroke/action; large `slides[].code` can make full saves expensive.
- Common bugs/risk areas: derived fields can drift if mutations update one copy but not `activeProject`; project schema changes require backend compatibility; `renameProject` non-active catch swallows errors.
- What breaks if modified: entire workflow, persistence, dashboard list, generation state.
- When to edit: add project fields, alter workflow steps, change auto-save/server-sync behavior, add app-level settings, mutate slides/brief/plan.
- When not to edit: purely visual page changes, backend-only auth changes.
- Related files: `src/services/api.ts`, `server/routes/projects.js`, all workflow pages.

### `src/store/useAuthStore.ts`

- Purpose: client auth session store.
- Responsibilities: persist JWT/user, expose `setAuth` and `logout`.
- Main exports: `useAuthStore`.
- Dependencies/imports: Zustand persist/devtools.
- Files depending on it: `App`, `Navbar`, `LoginPage`, `src/services/api.ts`.
- Data touched: browser localStorage key `pitchforge-auth-storage`.
- Security: stores JWT in localStorage; XSS would expose token.
- When to edit: add auth fields, change storage behavior, logout semantics.
- When not to edit: server password rules or project data.
- Related files: `src/services/authApi.ts`, `server/routes/auth.js`, `server/middleware/auth.js`.

### `src/store/useThemeStore.ts`

- Purpose: theme preference and resolved theme state.
- Responsibilities: persist `theme`, hold `resolved`, expose setters.
- Main exports: type `Theme`, `useThemeStore`.
- Files depending on it: `ThemeProvider`, `Navbar`, `Settings`.
- Data touched: localStorage key `pitchforge-theme`.
- When to edit: add theme options or persistence behavior.
- When not to edit: CSS token values; edit `src/index.css` instead.
- Related files: `src/components/ThemeProvider.tsx`, `src/index.css`.

## Frontend Services

### `src/services/api.ts`

- Purpose: frontend API wrapper for LLM and project endpoints.
- Responsibilities: global Axios request interceptor attaches JWT; functions wrap `/api/*` calls.
- Main exports: `callLLM`, `extractBrief`, `createPlan`, `generateSlide`, `reviewSlide`, `fixSlide`, project CRUD wrappers.
- Parameters/returns: each function takes endpoint inputs and returns `response.data`.
- Dependencies/imports: `axios`, `useAuthStore`.
- Files depending on it: `useAppStore`, `ClientChat`, `BriefReview`, `Generation`, `Preview`, `LoginPage` migration.
- External services: Express backend; backend then calls OpenRouter for LLM endpoints.
- Security: interceptor sends JWT to all Axios requests, including auth/health calls when token exists.
- Common bugs/risk areas: changing endpoint paths must match backend; interceptor is global and affects `authApi.ts` too because it uses same Axios singleton.
- When to edit: add frontend wrapper for backend endpoint, change payload shape, change base API path/interceptor.
- When not to edit: server prompt content or UI behavior.
- Related files: `server/index.js`, `server/routes/projects.js`, `src/store/useAuthStore.ts`.

### `src/services/authApi.ts`

- Purpose: frontend wrapper for auth endpoints.
- Main exports: `register`, `login`, `getMe`.
- Dependencies/imports: `axios`.
- Files depending on it: `LoginPage`, `App`.
- Security: receives JWT/user from backend; global Axios interceptor from `api.ts` may attach token when loaded.
- When to edit: auth endpoint path/payload/response changes.
- When not to edit: project persistence or LLM endpoints.
- Related files: `server/routes/auth.js`, `src/store/useAuthStore.ts`.

## Pages

### `src/pages/LoginPage.tsx`

- Purpose: login/register UI and old localStorage project migration.
- Responsibilities: submit email/password; call auth API; set auth store; load projects; migrate old `pitchforge-v2-storage` projects using `createProjectOnServer`.
- Main exports: default `LoginPage`.
- Dependencies/imports: auth/app stores, auth API, project API, Toast.
- Security: password captured in local state; migration sends old local projects after auth.
- Risks: migration relies on token being applied after `setAuth` via timeout; changing interceptor/auth timing may break migration.
- When to edit: auth UI/flow, registration/login validation, legacy migration.
- When not to edit: backend credential storage; edit `server/routes/auth.js`.
- Related files: `src/store/useAuthStore.ts`, `src/services/authApi.ts`, `server/routes/auth.js`.

### `src/pages/Dashboard.tsx`

- Purpose: project dashboard.
- Responsibilities: search/sort/list projects; create/open/rename/duplicate/delete; route to current workflow step.
- Main exports: default `Dashboard`.
- Dependencies/imports: `useAppStore`, Toast, Router, Framer Motion, icons.
- Data touched: project index via store actions.
- Risks: route map must match `src/App.tsx`; uses lightweight project entries where full fields may be unavailable.
- When to edit: dashboard UI/actions, project card metadata, open route behavior.
- When not to edit: project save implementation; edit `useAppStore`/backend routes.
- Related files: `src/store/useAppStore.ts`, `server/routes/projects.js`.

### `src/pages/ClientChat.tsx`

- Purpose: collect client requirements through chat and extract structured brief.
- Responsibilities: greeting; user input; generic chat LLM call; brief extraction; project name update; step transition to brief review.
- Main exports: default `ClientChat`.
- Main functions: `handleSend`, `handleFinalize`.
- Dependencies/imports: `useAppStore`, `ChatMessage`, `callLLM`, `extractBrief`, Toast, `extractJSON`.
- External services: `/api/llm`, `/api/client-brief`.
- Risks: `handleSend` builds `historyText` from stale `chatHistory` before new user message is added; LLM response shape assumed `choices[0].message.content`.
- When to edit: chat UX, interview prompt, finalization trigger, brief extraction flow.
- When not to edit: server-side extraction prompt; edit `server/index.js` if the endpoint contract changes.
- Related files: `server/index.js`, `src/utils/parseJSON.ts`, `src/pages/BriefReview.tsx`.

### `src/pages/BriefReview.tsx`

- Purpose: review/edit extracted brief and generate presentation plan.
- Responsibilities: field editing, list/color editing, call `/api/presentation-plan`, save plan, reset slide queue, step to plan review.
- Main exports: default `BriefReview`.
- Dependencies/imports: `useAppStore`, `createPlan`, `extractJSON`, Toast.
- Data touched: `ClientBrief`, `PresentationPlan`, `slides` reset.
- Risks: field definitions must match `ClientBrief`; malformed plan JSON breaks progression.
- When to edit: brief fields, brief editing UI, plan creation transition.
- When not to edit: prompt details; edit `server/index.js`.
- Related files: `src/store/useAppStore.ts`, `server/index.js`, `src/pages/PlanReview.tsx`.

### `src/pages/PlanReview.tsx`

- Purpose: review/edit/reorder/add/remove planned slides before generation.
- Responsibilities: mutate `presentationPlan.slides`; reset slide queue before generation; step to generation.
- Main exports: default `PlanReview`.
- Dependencies/imports: `useAppStore`, Toast, Router.
- Data touched: `PresentationPlan`, slide queue skeleton via `resetSlides`.
- Risks: removing/reordering renumbers plan slides; must keep plan slide numbers aligned with generated slide queue.
- When to edit: plan editing UI, slide list operations, generation entry behavior.
- When not to edit: generation/review/fix execution; edit `Generation.tsx`.
- Related files: `src/pages/Generation.tsx`, `src/store/useAppStore.ts`.

### `src/pages/Generation.tsx`

- Purpose: sequential AI slide generation pipeline.
- Responsibilities: run queue; generate slide; optionally review/fix; update slide status/code; cancellation after current slide; navigate to preview on completion.
- Main exports: default `Generation`.
- Main functions: `runQueue`, `handleCancel`, `addLog`.
- Dependencies/imports: `useAppStore`, `generateSlide`, `reviewSlide`, `fixSlide`, `extractJSON`, Toast.
- External services: `/api/generate-slide`, `/api/review-slide`, `/api/fix-slide`.
- Data touched: `Slide.status`, `Slide.code`, `Slide.issues`, `currentStep`.
- Performance: serial LLM calls; review/fix can double/triple API time and cost.
- Risks: status transitions drive UI; failure stops entire queue; `beforeunload` only warns during active generation.
- When to edit: pipeline order, retry/cancel behavior, slide status rules, progress/log UX.
- When not to edit: prompt content unless endpoint contract changes; use `server/index.js`.
- Related files: `server/index.js`, `src/pages/Preview.tsx`, `src/store/useAppStore.ts`.

### `src/pages/Preview.tsx`

- Purpose: preview, edit, regenerate, fullscreen, and export generated slides.
- Responsibilities: render `LivePreview`; switch preview/code; Monaco editing; regenerate current slide; PDF export through hidden iframes/canvas; keyboard navigation.
- Main exports: default `Preview`.
- Dependencies/imports: Monaco, `LivePreview`, `useAppStore`, LLM service wrappers, `extractJSON`, `jspdf`, `html2canvas` dynamic imports.
- Data touched: slide code/status through `updateSlide`.
- External services: regeneration calls same generate/review/fix endpoints.
- Performance: PDF export is CPU/memory heavy; hidden iframe per slide; scale 2 canvas.
- Security: renders generated HTML in sandboxed iframes; export uses `allow-scripts` and `allow-same-origin`.
- Risks: export CSS overrides can alter slide appearance; `handleCodeChange` auto-saves edits via store debounce.
- When to edit: preview UI, manual regeneration, PDF/fullscreen/code editing/export behavior.
- When not to edit: generation queue; use `Generation.tsx`.
- Related files: `src/components/LivePreview.tsx`, `server/index.js`.

### `src/pages/Settings.tsx`

- Purpose: configure model IDs, review/fix toggle, theme, server health.
- Responsibilities: edit `models`, `enableReviewFix`, theme preference; GET `/api/health`.
- Main exports: default `Settings`.
- Dependencies/imports: `useAppStore`, `useThemeStore`, Toast, Axios.
- Data touched: persisted settings only.
- Risks: labels mention React slide code but actual generated code is HTML; health check depends on Vite proxy/backend port.
- When to edit: model configuration UI/default choices, review toggle UI, health check display, theme controls.
- When not to edit: actual LLM endpoint behavior; edit `server/index.js`.
- Related files: `src/store/useAppStore.ts`, `src/store/useThemeStore.ts`, `server/index.js`.

### `src/pages/Landing.tsx`

- Purpose: marketing landing page component.
- Status: not routed in current `src/App.tsx`.
- When to edit: only if reintroducing a public unauthenticated landing flow.
- When not to edit: authenticated dashboard experience.

## Components

### `src/components/LivePreview.tsx`

- Purpose: render generated slide HTML inside a fixed 1280x720 iframe scaled to container.
- Responsibilities: build `srcDoc`; load Tailwind CDN and font; enable contenteditable body; post edited HTML back to parent; autoscale.
- Main exports: default `LivePreview`.
- Props: `code: string`, optional `onChange(code: string): void`.
- Dependencies/imports: React hooks only.
- Files depending on it: `Preview.tsx`.
- External services: Tailwind CDN and Google Fonts from inside iframe.
- Security: generated HTML and scripts run in sandbox with `allow-scripts allow-same-origin`; postMessage accepts any origin and only checks message type.
- Performance: iframe re-render on code changes; scale recalculated on window resize only.
- Risks: sandbox changes can break generated slides or weaken isolation; contenteditable can alter raw HTML unexpectedly.
- When to edit: sandbox behavior, scaling, live editing, iframe base CSS.
- When not to edit: generated prompt rules; edit `server/index.js` `SANDBOX_RULES`.
- Related files: `src/pages/Preview.tsx`, `server/index.js`.

### `src/components/Navbar.tsx`

- Purpose: top navigation and global actions.
- Responsibilities: logo/dashboard/settings links; project breadcrumb; step indicator; create new presentation; cycle theme; logout.
- Dependencies/imports: router, app/auth/theme stores, `StepIndicator`.
- Risks: new project action mutates store then navigates; logout only clears client store, not server token invalidation.
- When to edit: top bar UI/actions/theme cycle/logout behavior.
- When not to edit: sidebar workflow rules or auth API.
- Related files: `src/components/StepIndicator.tsx`, `src/store/useAuthStore.ts`.

### `src/components/Sidebar.tsx`

- Purpose: workflow navigation and slide queue status.
- Responsibilities: accessible prior/current steps only; collapsed desktop state; slide status list.
- Dependencies/imports: router, app store, icons.
- Risks: step IDs/paths must match `App.tsx` and `Project.currentStep` union.
- When to edit: side navigation UX, step accessibility rules, slide queue display.
- When not to edit: core workflow data shape; edit `useAppStore.ts` first.
- Related files: `src/components/StepIndicator.tsx`, `src/App.tsx`.

### `src/components/StepIndicator.tsx`

- Purpose: compact current workflow progress indicator.
- Responsibilities: visual active/completed states from `currentStep`.
- Dependencies/imports: `useAppStore`, Framer Motion, icons.
- Risks: step list must stay aligned with store union/routes.
- When to edit: step labels/icons/progress UI.
- When not to edit: step transition logic; use pages/sidebar/store.
- Related files: `src/components/Sidebar.tsx`, `src/store/useAppStore.ts`.

### `src/components/Toast.tsx`

- Purpose: global toast notification provider/hook.
- Responsibilities: `ToastProvider`, `useToast`, timed dismissal, action buttons, max visible toasts.
- Main exports: `ToastProvider`, `useToast`.
- Dependencies/imports: React context/hooks, Framer Motion, icons.
- Risks: `useToast` throws if provider missing; provider wraps app in `App.tsx`.
- When to edit: toast design, behavior, API, duration, action support.
- When not to edit: feature-specific error handling unless toast API changes.
- Related files: `src/App.tsx`.

### `src/components/ThemeProvider.tsx`

- Purpose: apply resolved light/dark/system theme to document root.
- Responsibilities: listen to system theme; set `light`/`dark` classes; maintain `color-scheme` meta.
- Dependencies/imports: `useThemeStore`.
- Risks: CSS expects dark default and `.light` override; class semantics matter.
- When to edit: theme resolution and document-level class/meta behavior.
- When not to edit: token colors; edit `src/index.css`.
- Related files: `src/store/useThemeStore.ts`, `src/index.css`.

### `src/components/ChatMessage.tsx`

- Purpose: render chat message bubbles with simple assistant markdown.
- Responsibilities: bold/list/line-break rendering; copy assistant messages.
- Props: `role`, `content`.
- Security: renders text as React nodes, not raw HTML.
- When to edit: chat message visual formatting or markdown subset.
- When not to edit: chat prompt/API logic; edit `ClientChat.tsx`/backend.
- Related files: `src/pages/ClientChat.tsx`.

### `src/components/ErrorBoundary.tsx`

- Purpose: catch React render/runtime errors below root.
- Responsibilities: display error and component stack.
- Main exports: `ErrorBoundary` class.
- Risks: error details are shown in UI, useful for local dev but not production-safe.
- When to edit: global error fallback/reporting.
- When not to edit: feature-level API error handling.
- Related files: `src/main.tsx`.

## Backend

### `server/index.js`

- Purpose: Express server entry, LLM endpoints, health, rate limit, startup.
- Responsibilities: load env; validate `OPENROUTER_API_KEY`; CORS/JSON middleware; `/api` rate limit; mount auth/project routes; define `callLLM`; define prompt endpoints; global process error handlers; ensure data dirs; listen on `PORT`.
- Main functions/constants: `rateLimit`, `callLLM`, `SANDBOX_RULES`, `startServer`.
- Dependencies/imports: Express, CORS, dotenv, Axios, path, fileStore, routes.
- Files depending on it: npm server script, Vite proxy clients.
- External services: OpenRouter `https://openrouter.ai/api/v1/chat/completions`.
- Env vars: `OPENROUTER_API_KEY` required; `PORT`; indirect `JWT_SECRET` through routes/middleware.
- Security: LLM endpoints lack JWT protection; logs API key prefix/suffix on startup; prompts allow Google Fonts imports in generated HTML.
- Performance: 2-minute Axios timeout; simple in-memory IP limiter 30 req/min; LLM endpoints are synchronous request/response.
- Common bugs/risk areas: prompt JSON contract changes require frontend parser/store/page updates; rate limiter resets on restart; body limit is 2mb.
- What breaks if modified: all backend startup, AI generation, health, proxy target compatibility.
- When to edit: add LLM endpoint, change prompt, change rate limit/CORS/body limit/startup, add route module.
- When not to edit: frontend pipeline UI only.
- Related files: `src/services/api.ts`, `src/pages/ClientChat.tsx`, `BriefReview.tsx`, `Generation.tsx`, `Preview.tsx`, `.env`.

### `server/routes/auth.js`

- Purpose: register/login/current-user routes.
- Responsibilities: read/write users; hash passwords; create per-user project dir/index; generate JWT; return safe user object.
- Main routes: `POST /register`, `POST /login`, `GET /me`.
- Dependencies/imports: Express, bcryptjs, crypto, path, fileStore, JWT middleware.
- Files depending on it: mounted at `/api/auth` by `server/index.js`; frontend `authApi.ts`.
- Data touched: `server/data/users.json`, `server/data/projects/<userId>/index.json`.
- Env vars: `JWT_SECRET` through `generateToken`.
- Security: currently stores plaintext `password` as well as `passwordHash`; fix by removing plaintext storage and migrating existing data.
- Risks: changing user shape affects auth store and existing users file.
- When to edit: auth validation, registration/login response, password hashing, user profile fields.
- When not to edit: project CRUD or LLM endpoints.
- Related files: `server/middleware/auth.js`, `src/services/authApi.ts`, `src/pages/LoginPage.tsx`.

### `server/middleware/auth.js`

- Purpose: JWT generation and verification.
- Responsibilities: read Bearer token; verify; set `req.user`; sign tokens for 7 days.
- Main exports: `verifyToken(req,res,next)`, `generateToken(payload)`.
- Dependencies/imports: `jsonwebtoken`.
- Env vars: `JWT_SECRET`, fallback hard-coded secret.
- Security: fallback secret is unsafe for production; no token revocation.
- When to edit: token claims, expiration, auth enforcement behavior, secret handling.
- When not to edit: password hashing or project access logic.
- Related files: `server/routes/auth.js`, `server/routes/projects.js`.

### `server/routes/projects.js`

- Purpose: authenticated project CRUD backed by JSON files.
- Responsibilities: require JWT; derive per-user paths; list/read/create/save/delete/duplicate projects; maintain `index.json`; lock writes per user.
- Main routes: `GET /`, `GET /:id`, `PUT /:id`, `POST /`, `DELETE /:id`, `POST /:id/duplicate`.
- Dependencies/imports: Express, path, crypto, fileStore, auth middleware.
- Files depending on it: mounted by `server/index.js`; frontend project service wrappers and `useAppStore`.
- Data touched: `server/data/projects/<userId>/index.json`, full project JSON files.
- Security: path uses userId and projectId-derived filename; project IDs come from URL/body and are not explicitly constrained to UUID; auth scopes by user directory.
- Performance: reads/writes whole project files; large slide HTML increases save time.
- Common bugs/risk areas: index and full file can drift; in-memory lock does not work across multiple Node processes; duplicate manually releases lock before return and finally releases again harmlessly.
- What breaks if modified: dashboard list, auto-save, project load, duplicate/delete.
- When to edit: project persistence schema, CRUD behavior, index metadata, storage paths.
- When not to edit: frontend-only display or LLM prompt logic.
- Related files: `src/store/useAppStore.ts`, `src/services/api.ts`, `server/fileStore.js`.

### `server/fileStore.js`

- Purpose: small JSON filesystem utility.
- Responsibilities: ensure directories, read JSON with defaults, write JSON atomically via temp rename, delete files, export data path.
- Main exports: `ensureDir`, `readJSON`, `writeJSON`, `deleteFile`, `dataPath`.
- Dependencies/imports: `fs/promises`, `path`.
- Data touched: arbitrary file paths passed by route modules, usually `server/data`.
- Performance: JSON.stringify/parse entire objects; no streaming.
- Risks: `writeJSON` assumes parent directory exists; temp file rename is local atomic only.
- When to edit: storage mechanics, atomic write behavior, data root location.
- When not to edit: project business rules; use `server/routes/projects.js`.
- Related files: `server/routes/auth.js`, `server/routes/projects.js`, `server/index.js`.

## Styling

### `src/index.css`

- Purpose: Tailwind import, design tokens, semantic utility classes, app-wide animations and scrollbar/focus styling.
- Responsibilities: dark default theme, `.light` overrides, utilities like `bg-base`, `text-primary`, `glass-card`, animations.
- Files depending on it: imported by `src/main.tsx`; all components use these classes.
- Risks: changing token names breaks many class references; changing `.light` semantics affects theme provider.
- When to edit: global theme tokens, semantic utility classes, shared animations.
- When not to edit: one-off component layout unless utility is shared.
- Related files: `src/components/ThemeProvider.tsx`, `src/store/useThemeStore.ts`.

### `tailwind.config.js`

- Purpose: Tailwind content paths and primary color extension.
- Responsibilities: include `index.html` and `src/**/*`; define primary palette.
- Risks: Tailwind v4 also uses `@theme` in CSS; keep config/CSS consistent.
- When to edit: Tailwind scanning paths, shared theme extension.
- When not to edit: CSS variable theme values; edit `src/index.css`.
