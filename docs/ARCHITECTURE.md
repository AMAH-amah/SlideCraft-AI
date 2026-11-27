# Architecture

## Architecture Style

This is a local full-stack single-page application with a thin Express backend.

- Frontend is a route-based React SPA.
- State is centralized in Zustand stores, not Redux or React Context except toast provider.
- Backend is route-handler oriented, with LLM prompt endpoints colocated in `server/index.js` and auth/project routes split into `server/routes/`.
- Persistence is JSON files on disk; there is no database schema, ORM, migrations, or repository layer.
- Generated slides are HTML strings, not React components, rendered inside a sandboxed iframe.

## Layering

| Layer | Files | Responsibility |
| --- | --- | --- |
| Entry/app shell | `src/main.tsx`, `src/App.tsx` | Mount React, wrap providers, gate app by auth, define routes/layout. |
| Pages | `src/pages/*.tsx` | Feature screens and workflow orchestration. |
| Components | `src/components/*.tsx` | Reusable UI, navigation, toast, preview iframe, error boundary. |
| Stores | `src/store/*.ts` | Auth, theme, project workflow, server sync, persisted settings. |
| Frontend API | `src/services/*.ts` | Axios wrappers and global Authorization interceptor. |
| Backend routes | `server/index.js`, `server/routes/*.js` | API surface, OpenRouter prompts, auth, project CRUD. |
| Persistence | `server/fileStore.js`, `server/data/` | JSON file reads/writes/deletes and data directory location. |
| Styling | `src/index.css`, `tailwind.config.js` | Tailwind import, CSS variables, semantic utility classes, animations. |

## Module Boundaries

- UI pages should call store actions and service wrappers, not raw backend URLs except isolated cases like `Settings.tsx` health check.
- `useAppStore.ts` owns the `Project`, `ClientBrief`, `PresentationPlan`, and `Slide` TypeScript shapes.
- `server/routes/projects.js` trusts and stores the full frontend project object; it only enforces ID match and per-user directory scoping.
- `server/index.js` owns prompt contracts and expected LLM JSON response structures.
- `LivePreview.tsx` owns browser-side rendering of generated slide HTML; do not duplicate iframe construction elsewhere unless export-specific behavior is required.

## State Management

### `useAuthStore`

- Persisted under `pitchforge-auth-storage`.
- Holds `user`, `token`, `isAuthenticated`.
- `setAuth` and `logout` are the only mutations.
- `src/services/api.ts` reads token from this store in a global Axios request interceptor.

### `useAppStore`

- Persisted under `pitchforge-settings`, but only `models` and `enableReviewFix` are persisted by `partialize`.
- Server is source of truth for projects after authentication.
- Holds lightweight `projects` for dashboard and full `activeProject` for active workflow.
- Also mirrors active project fields into derived top-level fields: `chatHistory`, `clientBrief`, `presentationPlan`, `slides`, `currentStep`, `currentProjectName`.
- `queueSave` debounces full active project saves by 1500ms.

### `useThemeStore`

- Persisted under `pitchforge-theme`, only `theme` preference is persisted.
- `ThemeProvider` resolves system theme and toggles `document.documentElement` classes.

## API Structure

API paths are relative to `/api` from the frontend.

- `src/services/authApi.ts` covers `/api/auth/*`.
- `src/services/api.ts` covers LLM endpoints and `/api/projects/*`.
- `vite.config.ts` proxies `/api` to `http://localhost:3001`.
- `server/index.js` applies a simple IP rate limiter to all `/api` paths.

## Auth Strategy

- Email/password credentials are stored in `server/data/users.json`.
- Password validation uses `bcryptjs` against `passwordHash`.
- JWT is signed by `JWT_SECRET` or a hard-coded fallback.
- Tokens expire after `7d`.
- `verifyToken` reads `Authorization: Bearer <token>`, verifies JWT, and sets `req.user`.
- `projects` routes and `/auth/me` are protected.
- LLM endpoints are not currently protected by `verifyToken`.

## Persistence Strategy

```text
server/data/users.json
server/data/projects/<userId>/index.json
server/data/projects/<userId>/<projectId>.json
```

- `index.json` is a lightweight dashboard list with `id`, `name`, `currentStep`, `slideCount`, `createdAt`, `updatedAt`.
- Full project files contain chat history, brief, plan, slides, and current step.
- Writes use temp file plus rename in `server/fileStore.js`.
- `server/routes/projects.js` uses in-memory per-user locks to reduce concurrent write corruption.

## Caching Strategy

- No server cache.
- Browser localStorage persists auth token, theme preference, and model settings.
- Dashboard project list is refreshed after create/delete/duplicate and on app session init.
- Active project changes are debounced and saved to server by `queueSave`.

## AI Processing Strategy

- Chat interview uses generic `/api/llm` with a frontend-built system prompt in `ClientChat.tsx`.
- Brief extraction uses `/api/client-brief`; server prompt requires a JSON object.
- Plan generation uses `/api/presentation-plan`; server prompt requires JSON with title/theme/style/slides.
- Slide generation uses `/api/generate-slide`; server prompt requires JSON containing generated HTML code and notes.
- Optional review/fix loop uses `/api/review-slide` and `/api/fix-slide`.
- Frontend uses `extractJSON` to tolerate markdown fences or malformed LLM output.

## Slide Rendering Architecture

- Generated slide `code` is an HTML string stored in `Slide.code`.
- `LivePreview.tsx` injects `code` into an iframe `srcDoc` with Tailwind CDN, Inter font, animation helpers, and contenteditable body.
- Edits inside the iframe post `PITCHFORGE_UPDATE` messages to the parent, which calls `onChange` and updates store state.
- PDF export in `Preview.tsx` creates hidden iframes for each slide, waits for Tailwind/fonts, freezes animations, captures with `html2canvas`, and writes with `jspdf`.

## Build And Runtime

- `npm run dev`: concurrently starts backend (`nodemon server/index.js`) and Vite client.
- `npm run server`: backend only.
- `npm run client`: Vite only.
- `npm run build`: TypeScript project build then Vite production build.
- `npm run lint`: ESLint across repo.
- `npm run preview`: Vite preview server.

## Unused Or Legacy Areas

- `dist/` is generated build output.
- `testing/old/` appears to contain old code and should not be edited unless explicitly reviving it.
- `src/pages/Landing.tsx` exists but is not routed in `App.tsx` for authenticated app flow.
- `src/pages/Test.tsx.txt` is not imported.
- `mongoose` is installed but unused.
