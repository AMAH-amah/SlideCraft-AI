# Dependencies

## Runtime Dependency Map

```text
src/main.tsx
  -> src/App.tsx
    -> ThemeProvider -> useThemeStore
    -> ToastProvider
    -> useAuthStore
    -> useAppStore
    -> pages/components

src/services/api.ts
  -> axios
  -> useAuthStore for Authorization header
  -> server/index.js LLM endpoints
  -> server/routes/projects.js project endpoints

src/services/authApi.ts
  -> axios
  -> server/routes/auth.js

server/index.js
  -> server/routes/auth.js
  -> server/routes/projects.js
  -> server/fileStore.js
  -> OpenRouter via axios

server/routes/auth.js
  -> server/fileStore.js
  -> server/middleware/auth.js
  -> server/data/users.json
  -> server/data/projects/<userId>/index.json

server/routes/projects.js
  -> server/fileStore.js
  -> server/middleware/auth.js
  -> server/data/projects/<userId>/*.json
```

## Frontend Store Consumers

| Store | Consumers | Impact Of Changes |
| --- | --- | --- |
| `useAppStore` | `App`, `Dashboard`, `ClientChat`, `BriefReview`, `PlanReview`, `Generation`, `Preview`, `Navbar`, `Sidebar`, `StepIndicator`, `Settings` | Very high. Shape/action changes can break almost every feature screen. |
| `useAuthStore` | `App`, `LoginPage`, `Navbar`, `src/services/api.ts` | High. Breaks auth gate and API authorization. |
| `useThemeStore` | `ThemeProvider`, `Navbar`, `Settings` | Medium. Breaks theme switching and resolved UI state. |

## Service Wrapper Dependencies

| Frontend Function | Backend Route | Main Callers |
| --- | --- | --- |
| `callLLM` | `POST /api/llm` | `ClientChat.handleSend` |
| `extractBrief` | `POST /api/client-brief` | `ClientChat.handleFinalize` |
| `createPlan` | `POST /api/presentation-plan` | `BriefReview.handleProceed` |
| `generateSlide` | `POST /api/generate-slide` | `Generation.runQueue`, `Preview.regenerateSlide` |
| `reviewSlide` | `POST /api/review-slide` | `Generation.runQueue`, `Preview.regenerateSlide` |
| `fixSlide` | `POST /api/fix-slide` | `Generation.runQueue`, `Preview.regenerateSlide` |
| `fetchProjects` | `GET /api/projects` | `useAppStore.loadAllProjects` |
| `fetchProject` | `GET /api/projects/:id` | `useAppStore.loadProject`, `renameProject` non-active path |
| `createProjectOnServer` | `POST /api/projects` | `useAppStore.createProject`, `LoginPage.handleMigration` |
| `saveProjectOnServer` | `PUT /api/projects/:id` | `useAppStore.queueSave`, `renameProject` non-active path |
| `deleteProjectOnServer` | `DELETE /api/projects/:id` | `useAppStore.deleteProject` |
| `duplicateProjectOnServer` | `POST /api/projects/:id/duplicate` | `useAppStore.duplicateProject` |
| `register` | `POST /api/auth/register` | `LoginPage.handleSubmit` |
| `login` | `POST /api/auth/login` | `LoginPage.handleSubmit` |
| `getMe` | `GET /api/auth/me` | `AppInner` session init |

## Page Dependencies

| Page | Depends On | Used By |
| --- | --- | --- |
| `Dashboard.tsx` | `useAppStore`, Toast, Router | Route `/` |
| `ClientChat.tsx` | `useAppStore`, `callLLM`, `extractBrief`, `extractJSON`, `ChatMessage`, Toast | Route `/chat` |
| `BriefReview.tsx` | `useAppStore`, `createPlan`, `extractJSON`, Toast | Route `/brief-review` |
| `PlanReview.tsx` | `useAppStore`, Toast | Route `/plan-review` |
| `Generation.tsx` | `useAppStore`, `generateSlide`, `reviewSlide`, `fixSlide`, `extractJSON`, Toast | Route `/generate` |
| `Preview.tsx` | `useAppStore`, `LivePreview`, Monaco, `generateSlide/reviewSlide/fixSlide`, `extractJSON`, `jspdf`, `html2canvas` | Lazy route `/preview` |
| `Settings.tsx` | `useAppStore`, `useThemeStore`, Toast, Axios health | Route `/settings` |
| `LoginPage.tsx` | `useAuthStore`, `useAppStore`, `authApi`, project create wrapper, Toast | Auth gate in `AppInner` |

## Component Dependencies

| Component | Depends On | Used By |
| --- | --- | --- |
| `Navbar.tsx` | Router, `useAppStore`, `useAuthStore`, `useThemeStore`, `StepIndicator` | `AppInner` |
| `Sidebar.tsx` | Router, `useAppStore` | `AppInner` when current step is generate/preview and route allows |
| `StepIndicator.tsx` | `useAppStore` | `Navbar` |
| `LivePreview.tsx` | React hooks, iframe browser APIs | `Preview` |
| `Toast.tsx` | React Context, Framer Motion | `App` provider and many pages through `useToast` |
| `ThemeProvider.tsx` | `useThemeStore`, `matchMedia`, document classes | `App` provider |
| `ChatMessage.tsx` | Framer Motion, Clipboard API | `ClientChat` |
| `ErrorBoundary.tsx` | React class component APIs | `main.tsx` |

## Critical Central Files

- `src/store/useAppStore.ts`: central state and persistence adapter. Changing it can affect every workflow page and project files.
- `server/index.js`: central LLM contract. Changing prompts or response structure affects parsing and store schemas.
- `src/services/api.ts`: central frontend API path and auth interceptor. Changing it affects all server communication.
- `server/routes/projects.js`: central persistence layer for user projects.
- `src/components/LivePreview.tsx`: central generated HTML execution surface.

## Dangerous/High-Impact Edits

| Edit | Potential Breakage |
| --- | --- |
| Rename `Project.currentStep` values | Routes, Sidebar, StepIndicator, Dashboard route map, persisted project files. |
| Change `Slide.status` union | Generation progress, Preview icons, Sidebar queue, Dashboard progress. |
| Change LLM response JSON keys | `extractJSON` call sites, store interfaces, rendering. |
| Change Axios interceptor | Auth on project routes and auth/me session validation. |
| Change Vite proxy target | All frontend API calls in dev. |
| Change `dataPath` | Existing users/projects become invisible unless migrated. |
| Change iframe sandbox flags | Generated slide behavior or security isolation. |
| Change `queueSave` debounce/full-save behavior | Data loss, stale dashboard index, excessive writes. |

## Shared Utilities

### `src/utils/parseJSON.ts`

- Used by `ClientChat`, `BriefReview`, `Generation`, `Preview`.
- Handles direct parse, markdown fences, brace extraction, and common malformed JSON fixes.
- High impact because every LLM structured-output stage depends on it.

### `server/fileStore.js`

- Used by `server/index.js`, `server/routes/auth.js`, `server/routes/projects.js`.
- Low-level storage utility. Keep business rules out of this file.

## External Dependencies By Feature

| Feature | Packages/Services |
| --- | --- |
| React SPA | `react`, `react-dom`, `react-router-dom`, `vite`, `@vitejs/plugin-react` |
| State | `zustand` |
| Motion/UI | `framer-motion`, `lucide-react`, Tailwind CSS classes/CSS |
| API | `axios`, Vite proxy |
| Auth | `bcryptjs`, `jsonwebtoken` |
| Backend | `express`, `cors`, `dotenv`, `nodemon` |
| AI | OpenRouter chat completions API |
| Code editor | `@monaco-editor/react` |
| Slide export | `jspdf`, `html2canvas` |
| Generated slide assets | Tailwind CDN and Google Fonts inside iframe |

## Circular Dependency Risks

No direct ES module circular dependency was observed in source files, but there are implicit cycles through global state and services:

- `src/services/api.ts` imports `useAuthStore` and is imported by `useAppStore`; this is acceptable but global Axios interceptor side effects happen when module is loaded.
- Pages import store actions and service functions; stores import service functions. Avoid importing pages/components into stores/services.
- Do not import `useAppStore` into `server` files or backend routes into frontend files.

## Dependency Change Rules

- If changing a backend route path, update the matching frontend service wrapper immediately.
- If changing a response shape, update the TypeScript interface and every parser/caller.
- If changing persisted project shape, account for old JSON files.
- If changing auth token claims, update all uses of `req.user.userId` and frontend user assumptions.
- If changing generated slide rules, update both `SANDBOX_RULES` and `LivePreview`/export behavior as needed.
