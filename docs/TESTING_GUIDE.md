# Testing Guide

## Current Test State

- No automated test files were found.
- No `test` script exists in `package.json`.
- Available verification commands are build, lint, and manual flow testing.

## Available Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Express backend and Vite client together. |
| `npm run server` | Start backend only with nodemon. |
| `npm run client` | Start Vite client only. |
| `npm run build` | TypeScript project build plus Vite production build. |
| `npm run lint` | ESLint verification. |
| `npm run preview` | Preview production build. |

## Required Environment

- Backend requires `OPENROUTER_API_KEY` in `.env`; server exits if missing.
- Backend uses `PORT` from `.env` or defaults to `3001`.
- Vite proxy currently targets `http://localhost:3001`; keep backend port aligned.
- `JWT_SECRET` should be set for auth token stability.

## Basic Verification Flow

1. Run `npm run build` after TypeScript/frontend changes.
2. Run `npm run lint` after code edits when practical.
3. Run `npm run dev` for manual integration testing.
4. Open the Vite URL shown by the client.
5. Register or login.
6. Create a presentation.
7. Send at least two chat messages.
8. Extract brief.
9. Generate plan.
10. Start generation.
11. Preview a slide.
12. Edit slide code or rendered text and confirm it persists.

## Feature-Specific Manual Tests

### Auth

- Register a new user.
- Confirm `server/data/users.json` receives the user and a hash.
- Login with correct password.
- Login with wrong password returns error toast.
- Refresh browser; app should call `/api/auth/me` and keep session.
- Logout; app should return to login page.

### Projects

- Create project from Dashboard and Navbar.
- Rename active and inactive projects.
- Duplicate project.
- Delete project and confirm it disappears from dashboard.
- Refresh after changes and confirm data persists from server files.
- Inspect `server/data/projects/<userId>/index.json` and full project JSON for consistency.

### Chat And Brief

- Start a new project.
- Verify assistant greeting appears once.
- Send messages and receive assistant response.
- Try finalizing before two user messages; button should be disabled.
- Extract brief; confirm route changes to `/brief-review` and fields populate.
- Edit text/list/color fields and confirm changes persist after refresh.

### Plan

- Generate plan from a brief.
- Confirm `presentationPlan.slides.length` matches initialized slide queue length.
- Edit slide title/purpose/content.
- Add, remove, and reorder slides.
- Start generation and confirm route changes to `/generate`.

### Generation

- Start queue.
- Confirm statuses move through `generating`, `reviewing`, `fixing`, `approved` when review/fix is enabled.
- Disable review/fix in Settings and confirm generated slides go directly to approved.
- Cancel during generation and confirm it stops after current slide.
- Force an invalid model or network failure and confirm failed status/toast.

### Preview

- Navigate slides with buttons and arrow keys.
- Toggle preview/code mode.
- Edit code in Monaco and verify preview updates.
- Edit rendered text in `LivePreview` and verify code/store updates.
- Regenerate current slide.
- Enter fullscreen with button or F5 and exit with Escape.
- Export PDF and inspect downloaded file.

### Theme

- Cycle theme from Navbar.
- Change theme in Settings.
- Refresh browser and confirm preference persists.
- Test system theme if possible.

### Server Health

- In Settings, click Test Connection.
- Confirm success when backend is running.
- Stop backend and confirm error toast.

## Regression Areas To Prioritize

| Changed Area | Test These Flows |
| --- | --- |
| `useAppStore.ts` | create/load/save project, workflow steps, generation status, refresh persistence. |
| `server/index.js` prompts | chat extraction, plan generation, slide generation, review/fix parsing. |
| `src/services/api.ts` | all API calls, auth header attachment, unauthenticated login/register. |
| `server/routes/projects.js` | dashboard list, full load, save debounce, delete, duplicate. |
| `LivePreview.tsx` | preview render, rendered text editing, fullscreen, export parity. |
| `Preview.tsx` export | PDF appearance, multi-slide export, animation freeze. |
| Auth files | register, login, refresh, project route authorization. |

## Suggested Automated Tests To Add

### Unit Tests

- `extractJSON` direct JSON, fenced JSON, text-wrapped JSON, trailing commas, invalid input.
- `timeAgo` and `stepLabel` if extracted from `Dashboard.tsx`.
- Store action reducers if store logic is refactored into testable pure functions.

### Backend Integration Tests

- Register/login/me.
- Project CRUD isolated by user.
- Project ID mismatch returns 400.
- Missing token on project routes returns 401.
- LLM endpoint validation returns 400 for missing fields.

### Frontend Component Tests

- Login form success/error states.
- BriefReview field editing.
- PlanReview add/remove/reorder.
- Sidebar step accessibility.

### End-To-End Tests

- Full presentation happy path with mocked LLM responses.
- Failed LLM response path.
- Preview/code edit persistence.

## Mocking Strategy For Future Tests

- Mock OpenRouter at Express route level or mock `callLLM` function in `server/index.js` after refactoring it into a module.
- Use temporary data directories for backend tests; avoid real `server/data` mutation.
- Mock `crypto.randomUUID` when deterministic project IDs are needed.
- Mock `html2canvas` and `jspdf` for PDF export unit tests; use manual/E2E for visual PDF validation.

## Known Testing Gaps

- No current CI configuration.
- No automated protection against prompt response shape drift.
- No automated security tests for route auth or project path validation.
- No visual regression testing for generated slide rendering.
