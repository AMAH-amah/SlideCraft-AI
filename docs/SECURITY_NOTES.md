# Security Notes

## Current Security Model

- JWT auth protects `/api/auth/me` and every `/api/projects/*` route.
- LLM endpoints under `/api/llm`, `/api/client-brief`, `/api/presentation-plan`, `/api/generate-slide`, `/api/review-slide`, and `/api/fix-slide` are rate-limited but not protected by `verifyToken`.
- User and project data are stored as local JSON files under `server/data/`.
- Generated slide HTML runs in sandboxed iframes with scripts allowed.
- Auth token is persisted in browser localStorage.

## Critical Findings

### Secrets In `.env`

- `.env` contains `OPENROUTER_API_KEY` and `JWT_SECRET` values.
- Do not copy these values into docs, UI, logs, commits, screenshots, or issue reports.
- If this project was shared or committed, rotate the OpenRouter key and JWT secret.
- `.env` should remain ignored and local-only.

### Plaintext Password Storage

- `server/routes/auth.js` stores `password` and `passwordHash` on registration.
- This is a critical bug. Only `passwordHash` should be stored.
- Fix requires removing `password` from new writes and considering cleanup/migration for existing `server/data/users.json`.

### LLM Endpoints Are Unauthenticated

- Project routes require JWT, but LLM routes do not.
- Anyone able to reach the backend can potentially consume OpenRouter credits through LLM endpoints.
- Recommended fix: apply `verifyToken` to LLM routes or all `/api` routes except explicit public auth/health routes.

### Generated HTML Execution

- `LivePreview.tsx` and PDF export render generated HTML in iframes with `allow-scripts allow-same-origin`.
- Prompt rules forbid external images and React syntax, but there is no sanitizer enforcing all restrictions.
- Generated code can include `<style>` and potentially `<script>` unless blocked by prompt/model behavior.
- `postMessage` listener accepts messages from any origin and checks only `e.data?.type`.

## Authentication Details

### Server

- `server/middleware/auth.js` reads `JWT_SECRET` or falls back to hard-coded `pitchforge-super-secret-key-change-in-prod`.
- `generateToken(payload)` signs with `expiresIn: '7d'`.
- `verifyToken` expects `Authorization: Bearer <token>` and sets `req.user` to decoded claims.
- Project routes use `req.user.userId` for filesystem scoping.

### Client

- `useAuthStore` persists token and user under `pitchforge-auth-storage`.
- `src/services/api.ts` globally attaches the token to Axios requests.
- `App.tsx` calls `getMe()` on session restore and logs out on failure.

Risks:

- localStorage token is vulnerable to XSS.
- No refresh token or server-side revocation exists.
- Logout only clears local state; old JWT remains valid until expiry.

## Data Access And Isolation

- Projects are stored per user directory: `server/data/projects/<userId>/`.
- `server/routes/projects.js` derives paths from JWT `userId`, so cross-user project reads are blocked if token verification is correct.
- Project IDs from params/body are not validated to UUID format.
- `getProjectFile(userId, projectId)` appends `${projectId}.json`; path traversal should be considered if project ID validation is not added.

Recommended validation:

- Enforce UUID format for project IDs in route params/body.
- Reject path separators and unexpected characters.
- Validate full project object size and shape before saving.

## Input Validation Gaps

- Auth requires email/password presence but does not validate email format or password strength server-side.
- Project save accepts arbitrary JSON body up to Express `2mb` limit.
- LLM endpoints validate only required top-level fields.
- No schema validation library is used.

Recommended approach:

- Add route-level validation before filesystem writes or LLM calls.
- Validate arrays and string lengths for prompts to avoid excessive token/API usage.
- Validate generated/parsed objects before storing them in `useAppStore`.

## Rate Limiting

- `server/index.js` uses an in-memory Map keyed by `req.ip`.
- Window: 60 seconds.
- Max: 30 requests per window.
- Applied to all `/api` routes.

Limitations:

- Resets on server restart.
- Not shared across multiple Node processes.
- May be inaccurate behind proxies without trusted proxy configuration.

## CORS

- `app.use(cors())` allows default broad CORS behavior.
- Fine for local development but not production-hardened.
- Restrict origins before deployment.

## OpenRouter Key Handling

- `server/index.js` requires `OPENROUTER_API_KEY` at startup.
- Startup logs first and last characters of the API key.
- LLM requests set `Authorization: Bearer <key>` and OpenRouter metadata headers.

Recommended changes:

- Do not log API key fragments in production.
- Protect LLM endpoints with auth.
- Add per-user or per-project usage limits if this becomes multi-user.

## Sandboxed Slide Rules

`server/index.js` `SANDBOX_RULES` tells the model:

- Generate raw HTML only.
- Use `class`, not `className`.
- Use Tailwind utilities.
- Avoid external images/URLs.
- Keep inline SVGs simple.
- Use root `w-full h-full` for 1280x720.

Important: these are prompt constraints, not hard enforcement.

Hardening options:

- Sanitize generated HTML before storage/rendering.
- Strip `<script>`, event handler attributes, external URLs, and dangerous protocols.
- Consider removing `allow-same-origin` if not required.
- Validate postMessage origin/source.

## Sensitive Files And Data

| Path | Sensitivity |
| --- | --- |
| `.env` | Secrets. Do not expose. |
| `server/data/users.json` | User emails, password hashes, currently plaintext password risk. |
| `server/data/projects/*/*.json` | User-generated presentation content and generated HTML. |
| Browser localStorage `pitchforge-auth-storage` | JWT token and user id/email. |

## Production Readiness Checklist

- Rotate exposed API keys/secrets.
- Remove plaintext password storage and migrate existing data.
- Require JWT for LLM endpoints.
- Restrict CORS origins.
- Replace hard-coded JWT fallback with required env var.
- Validate project IDs and request bodies.
- Sanitize generated HTML or restrict iframe capabilities further.
- Remove API key fragments from logs.
- Add HTTPS, secure headers, and deployment-specific origin checks.
- Add tests for auth, project scoping, and LLM payload validation.
