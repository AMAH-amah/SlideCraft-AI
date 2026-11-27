# SlideCraft AI

An AI-powered platform that turns a natural-language conversation into a fully designed, exportable slide presentation. SlideCraft AI walks the user through a five-stage pipeline — chat, brief extraction, strategic planning, AI-driven slide generation with an automated review/fix loop, and export to PDF or PowerPoint — while enforcing a security-hardened, multi-user account system.

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Setup](#setup)
- [Environment Variables](#environment-variables)
- [Running the App](#running-the-app)
- [Available AI Models](#available-ai-models)
- [Security Features](#security-features)
- [Known Limitations](#known-limitations)
- [License](#license)

## Features

- **Conversational intake** — describe your presentation needs in a natural chat interface.
- **Automated brief extraction** — the AI distills the conversation into a structured client brief (topic, audience, goal, tone, key points).
- **Strategic planning** — the AI produces a full slide-by-slide plan with a bold, non-generic aesthetic direction, color palette, and font pairing.
- **Slide generation with review & fix** — each slide is generated as sandboxed HTML/Tailwind, automatically reviewed for quality and sandbox-safety issues, and auto-repaired when problems are found.
- **Live preview & code editor** — inspect every slide in a live sandboxed iframe or edit its raw code directly via an embedded Monaco editor.
- **Export** — download the finished deck as a PDF or a PowerPoint (PPTX) file.
- **Full account system** — registration, email verification (OTP), login, and self-service password reset.
- **Per-user project storage** — each account has its own isolated set of saved presentations.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React + TypeScript, Vite, Tailwind CSS, Zustand, Framer Motion |
| Backend | Node.js, Express |
| Authentication | JSON Web Tokens (jsonwebtoken), bcryptjs |
| Data storage | Flat JSON file store (per-user projects and accounts) |
| AI provider | OpenRouter API (free-tier models only) |
| Email | Resend transactional email API |
| Export | jsPDF, html2canvas, pptxgenjs |
| Code editor | Monaco Editor |

## Project Structure

```
.
├── server/
│   ├── index.js              # Express entry point, AI proxy endpoints
│   ├── fileStore.js          # Atomic JSON read/write helpers
│   ├── mailer.js             # Resend email integration
│   ├── middleware/
│   │   └── auth.js           # JWT issuance and verification
│   ├── routes/
│   │   ├── auth.js           # Register, login, verify, reset password
│   │   └── projects.js       # Per-user project CRUD
│   └── data/                 # Runtime JSON data store (users, projects)
├── src/
│   ├── pages/                # One page per workflow step
│   ├── components/           # Shared UI components
│   ├── store/                # Zustand stores (app, auth, theme)
│   ├── services/             # API client modules (Axios)
│   └── utils/                # Helpers (e.g. JSON extraction from LLM output)
├── .env                      # Local secrets (never committed — see below)
└── package.json
```

## Prerequisites

- Node.js 18 or later
- npm
- An [OpenRouter](https://openrouter.ai) account and API key
- A [Resend](https://resend.com) account and API key (for email verification and password reset)

## Setup

1. **Clone the repository and install dependencies:**
   ```bash
   git clone <repository-url>
   cd <project-folder>
   npm install
   ```

2. **Create a `.env` file** in the project root (see [Environment Variables](#environment-variables) below).

3. **Generate a strong JWT secret:**
   ```bash
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```
   Copy the output into `JWT_SECRET` in your `.env` file. The server will refuse to start without a secret of at least 32 characters — there is no insecure default.

## Environment Variables

Create a `.env` file in the project root with the following variables:

```env
# Required — server will not start without these
OPENROUTER_API_KEY=your_openrouter_api_key
JWT_SECRET=your_generated_64_byte_hex_string
RESEND_API_KEY=your_resend_api_key

# Optional
PORT=3001
```

| Variable | Required | Description |
|---|---|---|
| `OPENROUTER_API_KEY` | Yes | Credential used server-side to call the OpenRouter LLM API. Never exposed to the client. |
| `JWT_SECRET` | Yes | Signs and verifies authentication tokens. Must be at least 32 characters — generate it, don't type it. |
| `RESEND_API_KEY` | Yes | Sends verification and password-reset emails via Resend. |
| `PORT` | No | Port the backend listens on. Defaults to `3001`. |

> ⚠️ **Never commit `.env` to version control.** It is already excluded via `.gitignore`. If it was ever committed in the past, rotate every credential above immediately, since values already pushed to a remote repository must be treated as compromised.

> ℹ️ On Resend's free tier, verification emails can only be delivered to the email address you signed up with, until a sending domain is verified. This is sufficient for local development and demonstration.

## Running the App

```bash
npm run dev
```

This starts both the backend (`nodemon server/index.js`) and the frontend (`vite`) concurrently.

- Frontend: [http://localhost:5173](http://localhost:5173)
- Backend health check: [http://localhost:3001/api/health](http://localhost:3001/api/health)

On first run, register an account with your Resend-verified email address, enter the six-digit code sent to your inbox, and you're ready to create your first presentation.

## Available AI Models

Only free-tier OpenRouter models are permitted, enforced by a server-side allowlist (any other model name is rejected with HTTP 403 before it reaches OpenRouter):

- `nvidia/nemotron-3-ultra-550b-a55b:free`
- `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`
- `nvidia/nemotron-3-super-120b-a12b:free`
- `nvidia/llama-nemotron-embed-vl-1b-v2:free`
- `nvidia/nemotron-3-nano-30b-a3b:free`
- `google/gemma-4-26b-a4b-it:free`
- `google/gemma-4-31b-it:free`
- `openai/gpt-oss-20b:free`

The model used for each pipeline stage (brief extraction, planning, slide coding, review, fixing) can be chosen independently from a dropdown in **Settings**.

## Security Features

This project treats security as a core requirement, not an afterthought. Implemented protections include:

- No hard-coded or default JWT signing secret — the server refuses to start without one.
- Authentication (JWT) required on every AI-facing and project-facing endpoint.
- Server-side allowlist restricting which AI models can be invoked, preventing unauthorized cost exposure.
- Per-user request quota on AI endpoints, independent of the global per-IP rate limit.
- UUID validation on all project IDs to prevent path traversal.
- Dedicated rate limiting on login and registration to resist brute-force attacks.
- Password policy (length, uppercase, lowercase, digit, special character) enforced both client- and server-side.
- Mandatory email ownership verification via a one-time code (OTP) before first login.
- Self-service password reset, reusing the same OTP infrastructure.
- Generic, non-distinguishing API responses on registration to prevent user enumeration.
- Concurrency-safe (mutex-protected) reads/writes to the shared user data file to prevent race conditions.
- One-time codes are hashed (SHA-256) before storage — never kept in plaintext.

See the full project report for a detailed writeup of each vulnerability identified and its remediation.

## Known Limitations

- Data is stored in flat JSON files rather than a relational database — suitable for demonstration, not production scale.
- Exported PowerPoint slides are embedded as images, not editable native shapes/text.
- CORS is currently unrestricted and no HTTP security headers (e.g., Helmet.js) are configured yet.
- No token revocation/refresh mechanism — a JWT remains valid for its full lifetime even after logout.
- Only free-tier AI models are supported by design; see the project report for the additional controls recommended before introducing a paid model.

