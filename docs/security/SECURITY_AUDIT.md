# Learning Allied — Security Audit Report (`SECURITY_AUDIT.md`)

**Audit Date:** 2026-12-08  
**Scope:** Full-stack audit of Next.js 14 application, API routes (`app/api/**`, `server/**`), Firebase (`firestore.rules`, `storage.rules`), client auth/sandboxes, dependencies, and Vercel configuration.

---

## Executive Summary

Learning Allied already has several strong security foundations (server-authoritative `entitlements/{uid}` and `usage/{uid}`, server-scored Quiz and Arena sessions, sandboxed Skills code execution without `allow-same-origin`, and strict `firestore.rules` for core collections). However, the audit identified **critical dependency vulnerabilities**, **CORS and header gaps**, **token-revocation fallback edge cases**, **unmetered AI endpoints**, **gaps in Firestore rules for legacy/community collections**, and **lack of centralized security monitoring and CI security gates**.

---

## Verified Findings & Remediation Plan

| ID | Severity | Component | Finding | Remediation |
| :--- | :--- | :--- | :--- | :--- |
| **AUD-01** | **CRITICAL** | `package.json` (`next@14.2.15`, `websocket-driver`) | `npm audit --omit=dev` reports 24 vulnerabilities (2 critical, 6 high, 16 moderate), including `GHSA-f82v-jwr5-mffw` (Next.js Middleware Authorization Bypass), Server Actions DoS, request smuggling, and `websocket-driver` DoS. | Upgrade `next` & `eslint-config-next` to `14.2.35`, run `npm audit fix` for non-breaking fixes, and strip `x-middleware-subrequest` in `middleware.ts`. |
| **AUD-02** | **HIGH** | `server/_shared.js` | `applyCors` defaults `origin` to `"*"` when `Origin`/`Host` headers are absent and sets `Access-Control-Allow-Origin: *` without `Vary: Origin`. Allows `localhost` origins even in production. | Restrict `Access-Control-Allow-Origin` strictly to verified `Origin` headers in the allowlist; remove `"*"` fallback; add `Vary: Origin`; gate localhost origins to non-production. |
| **AUD-03** | **HIGH** | `next.config.mjs`, `vercel.json` | Missing `Content-Security-Policy` (CSP) and `Permissions-Policy` headers; `vercel.json` missing `Strict-Transport-Security`. | Add defense-in-depth `Content-Security-Policy` and `Permissions-Policy` headers in `next.config.mjs` and HSTS in `vercel.json`. |
| **AUD-04** | **HIGH** | `server/_admin.js` | `verifyIdToken` falls back to public-key JWT verification (which cannot check `checkRevoked`) on *any* non-revocation Admin SDK error, even when `FIREBASE_SERVICE_ACCOUNT` is configured. `requireCron` uses non-constant-time `!==` comparison. | Restrict public-key fallback strictly to when service account env vars are not configured; use `crypto.timingSafeEqual` in `requireCron`. |
| **AUD-05** | **HIGH** | `server/generate-plan.js`, `server/replan.js`, `server/study-session.js`, `server/tutor.js` | AI endpoints other than `groq-proxy`, `tutor` (`chat`), and `skills/mentor` lack user-level daily AI quota enforcement, relying only on per-IP in-memory rate limits. | Add Firestore-backed per-user daily AI generation quota (`checkAndIncrementAiAction`) for plan/session/lesson generation. |
| **AUD-06** | **HIGH** | `firestore.rules` | `stories/{doc}` `create` does not bind `uid == request.auth.uid`, and `update` allows any signed-in user to mutate any story's counters/fields. `quizAttempts/{attemptId}` allows client `update` after creation (score tampering). `chats/{chatId}` `update` lacks field validation. | Delegate to `firestore-rules-author` to enforce owner/field immutability on `stories`, `quizAttempts`, `chats`, and tighten validation. |
| **AUD-07** | **MEDIUM** | `server/add-contact.js` | Legacy unauthenticated handler with no rate limit, no validation, and raw Brevo error passthrough remains in `server/`. | Harden or retire `server/add-contact.js` to match `app/api/add-contact/route.ts` controls. |
| **AUD-08** | **MEDIUM** | `app/signup/page.tsx` | Client-side password minimum is 6 characters with no complexity/strength feedback. | Enforce minimum 8 characters + strength validation on signup UI (and document Firebase Auth password policy). |
| **AUD-09** | **MEDIUM** | `server/` (cross-cutting) | No centralized security event logging, alerting, or abuse telemetry for 401/403/429/admin/AI quota events. | Create `server/_security.js` for structured security event logging, PII/token redaction, SSRF URL validation, and Firestore `security_events` persistence. |
| **AUD-10** | **MEDIUM** | `lib/firebase.ts` | Firebase App Check is not initialized on the client or optionally verified on the server. | Add configurable Firebase App Check initialization (`NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY`) and optional server verification helper. |
| **AUD-11** | **MEDIUM** | CI/CD & Operations | No automated GitHub Actions security pipeline (secret scanning, `npm audit`, SAST, rules tests, security unit tests) and no documented Incident Response / Backup Verification procedures. | Create `.github/workflows/security-ci.yml`, `scripts/verify-backup-restore.js`, and complete security documentation suite. |

---

## Clean / Verified Controls Already in Place
- **No hardcoded secrets in Git history:** `git log` and `git grep` found zero `.env` files, private keys, or provider API keys in tracked files or commit history.
- **Admin Gate:** `requireAdmin` verifies Firebase ID tokens + `admin === true` custom claim or `email_verified === true && isAdminEmail(...)`; never trusts Firestore `users/{uid}.role` or `isAdmin`.
- **Entitlements:** `entitlements/{uid}` and `usage/{uid}` are read-only to clients in `firestore.rules` and written atomically via Admin SDK transactions.
- **Arena & Quiz:** Server-authoritative sessions strip answer keys from client payloads and compute scores server-side.
- **Code Execution Sandboxes:** Skills Web/JS runners use `<iframe sandbox="allow-scripts">` (without `allow-same-origin`), `srcdoc` CSP (`default-src 'none'`), and `ev.source`/`ev.origin` validation on `postMessage`. Python/SQL runs in an isolated Web Worker (`PyodideRunner`).
