# Learning Allied — Security Architecture (`SECURITY_ARCHITECTURE.md`)

**Platform:** Learning Allied (`https://www.learningallied.world/` & `https://study.learningallied.world/`)  
**Last Updated:** 2026-12-08

---

## 1. Security Design Principles
Learning Allied is engineered around Zero Trust, Defense in Depth, Least Privilege, and Server-Authoritative State:
- **Never trust the browser:** Client-side role flags, plan fields, quiz scores, or XP claims are never trusted by the server.
- **Fail closed:** Missing/invalid tokens, revoked sessions, or unavailable quota services deny access rather than failing open.
- **Server-authoritative state:** `entitlements/{uid}`, `usage/{uid}`, `mastery/{conceptId}`, `reviews/{conceptId}`, `arenaProgress/{subjectKey}`, `skillProgress/{pathId}`, `skillProjects/{projectId}`, and `security_events/{eventId}` are writable only via Firebase Admin SDK.

---

## 2. Edge & Transport Layer
- **Next.js Middleware (`middleware.ts`):**
  - Enforces strict host-based isolation between `www.learningallied.world` (Workspace) and `study.learningallied.world` (Study).
  - Explicitly rejects requests carrying `x-middleware-subrequest` (`403 Forbidden`) as defense-in-depth against middleware bypass (`GHSA-f82v-jwr5-mffw`).
- **Security Headers (`next.config.mjs` & `vercel.json`):**
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
  - `Content-Security-Policy` restricting `default-src 'self'`, `object-src 'none'`, `frame-ancestors 'self'`, `base-uri 'self'`, `form-action 'self'`, and explicit allowlists for Firebase Auth/Firestore, KaTeX, Pyodide CDN, and Vercel Analytics.
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(self), geolocation=(), payment=()`
  - `Cross-Origin-Opener-Policy: same-origin-allow-popups` (required for Google OAuth popup flow)
  - `Cache-Control: no-store` on `/admin` and API responses.

---

## 3. Identity, Authentication & Authorization
- **Authentication:** Firebase Authentication (Email/Password + Email Verification gate in `AuthGate.tsx`, Google OAuth).
- **Token Verification (`server/_admin.js`):**
  - `verifyIdToken(token)` uses `adminSdk().auth().verifyIdToken(token, true)` (`checkRevoked = true`) whenever a service account is configured, failing closed on revoked/disabled/expired tokens.
  - Public-key JWT fallback is permitted *only* when no service account is configured (e.g., local/CI without SA).
- **Admin Authorization (`requireAdmin`):**
  - Requires a verified ID token AND (`decoded.admin === true` custom claim OR `decoded.email_verified === true && isAdminEmail(decoded.email)`).
  - Firestore `users/{uid}` role/admin fields are never used for server authorization.
- **Cron Authorization (`requireCron`):**
  - Uses constant-time SHA-256 `crypto.timingSafeEqual` (`timingSafeEqualStr`) for `CRON_SECRET` verification, or Vercel-injected `x-vercel-cron: 1` when `VERCEL === "1"`.
- **Firebase App Check (`lib/firebase.ts` & `server/_admin.js`):**
  - Client initializes `ReCaptchaV3Provider` when `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` is set; server supports `verifyAppCheckToken(req)` when `FIREBASE_APP_CHECK_ENFORCED === "true"`.

---

## 4. API & AI Security
- **CORS (`server/_shared.js`):** Strict origin allowlist (`www.learningallied.world`, `learningallied.world`, `study.learningallied.world`; localhost gated to non-production). No wildcard `"*"` fallback; `Vary: Origin` always set.
- **Rate Limiting & Payload Caps:** Per-IP sliding-window rate limits + `readJsonBody` byte limits (`1 MB` default, `16 KB`–`768 KB` on specific routes).
- **AI Provider Security (`server/_ai.js`, `server/groq-proxy.js`, `server/voice-session.js`):**
  - `GEMINI_API_KEY` and `GROQ_API_KEY` remain strictly server-side; `sanitizeKey` redacts keys from all error logs.
  - Voice mode uses short-lived single-use ephemeral tokens (`ai.authTokens.create()`).
  - Prompt-injection fencing (`<user_project_instructions>`, `<workspace_code_untrusted>`, `<execution_output_untrusted>`) separates untrusted user/code data from immutable system rules.
  - Server-enforced daily quotas via atomic Firestore transactions (`checkAndIncrementChat`, `checkAndIncrementSkillMentor`, `checkAndIncrementAiAction`).
- **Skills Code Execution Sandboxes:**
  - HTML/CSS/JS runs inside `<iframe sandbox="allow-scripts">` (without `allow-same-origin`) with `default-src 'none'` CSP and `ev.source`/`ev.origin` validation on `postMessage`.
  - Python/SQL runs in an isolated Web Worker (`PyodideRunner`) with execution timeouts.
- **SSRF Guard (`server/_security.js`):** `isSafeExternalUrl` enforces `https://` and blocks loopback, private RFC1918, link-local (`169.254.0.0/16`), and obfuscated IPv4/IPv6 addresses.
