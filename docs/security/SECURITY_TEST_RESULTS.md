# Learning Allied — Security Test Results (`SECURITY_TEST_RESULTS.md`)

**Test Execution Date:** 2026-12-09  
**Environment:** Local Windows workspace (`v22.18.0` Node.js, Next.js `14.2.35`), non-destructive local/mocked verification (no production mutations).

---

## 1. Automated Test Suites Executed

| Suite / Command | Scope | Result | Notes |
| :--- | :--- | :--- | :--- |
| `node test_security_nightfall.js` | Timing-safe compare, SSRF blocking, log redaction, strict CORS, rate limiting, `requireCron`, `requireAdmin`, `x-middleware-subrequest` block, CSP/HSTS/Permissions-Policy, `add-contact` validation, backup checksums | **11 passed, 0 failed** | Exit code 0 |
| `node test_quiz_security.js` | Quiz bank key-stripping, auth enforcement, sequential answer validation, cross-user session isolation, server-side scoring, idempotency | **11 passed, 0 failed** | Exit code 0 (mocked Firestore & auth) |
| `npm test` (`test_regression.js` + `test_feedback_system.js`) | Entitlements, admin grant/revoke & token revocation, Arena server-scored sessions, XSS sanitization, attachment validation, DPDP privacy | **145 passed, 0 failed** (128 + 17) | Exit code 0 |
| `node test_gemini_integration.js` | Gemini primary + Groq fallback, streaming failover, error sanitization, curriculum isolation | **26 passed, 0 failed** | Exit code 0 (mocked upstream AI providers) |
| `node scripts/verify-backup-restore.js` | Backup manifest completeness, SHA-256 tamper detection, restoration round-trip | **Passed** | Exit code 0 |
| `npx tsc --noEmit` | Full TypeScript type check | **Passed** | Exit code 0 |
| `npm run lint` | ESLint (`next lint`) | **Passed** (`No ESLint warnings or errors`) | Exit code 0 |
| `npm run build` | Next.js `14.2.35` production build (618 static pages + API routes + middleware) | **Passed** | Exit code 0 |
| `node --check test_rules_emulator.js` | Syntax validation of Firestore rules emulator test suite | **Passed** | Exit code 0 |
| `npm run test:rules` | Firestore Emulator Suite (`firestore.rules` + `test_rules_emulator.js`) | **Not run locally (Blocked by JDK 8)** | `firebase-tools` requires JDK 21+; configured in `.github/workflows/security-ci.yml` with Temurin JDK 21 |

---

## 2. Control Verification Status

### 1. Implemented and Verified
- **Next.js Middleware Bypass Defense:** `next` upgraded to `14.2.35` + `middleware.ts` rejects `x-middleware-subrequest` with `403`.
- **Security Headers & CSP:** `Content-Security-Policy`, `Strict-Transport-Security`, `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy` configured in `next.config.mjs` and `vercel.json`.
- **CORS Hardening:** Wildcard `"*"` fallback removed in `server/_shared.js`; `Vary: Origin`, `Cache-Control: no-store`, and `X-Content-Type-Options: nosniff` enforced.
- **Auth & Cron Hardening:** `server/_admin.js` fails closed when service account is configured (no revocation bypass via public-key fallback); `requireCron` uses constant-time `timingSafeEqualStr`.
- **Security Telemetry & SSRF Guard:** `server/_security.js` redacts secrets/tokens/JWTs and blocks private/loopback/link-local SSRF targets.
- **Signup Password Policy:** `app/signup/page.tsx` enforces >= 8 characters with letter + number requirement.
- **CI Security Pipeline & Backup Verification:** `.github/workflows/security-ci.yml` and `scripts/verify-backup-restore.js` created and verified.

### 2. Implemented but Not Fully Verified
- **`firestore.rules` Hardening:** Delegated to `firestore-rules-author` and updated (`stories` UID binding & counter-only updates, `quizAttempts` immutable updates, `chats` title length bound, `findings` length bounds, `security_events` deny-all). Syntax-checked `test_rules_emulator.js`, but live Firestore emulator execution requires JDK 21+ (local host has Java 1.8).
- **Per-User AI Action Quotas (`checkAndIncrementAiAction`):** Added to `server/_admin.js` and wired into `server/generate-plan.js`, `server/replan.js`, and `server/study-session.js`; requires live Firestore integration test to verify transaction behavior end-to-end.
- **Firebase App Check (`lib/firebase.ts` & `verifyAppCheckToken`):** Implemented and gated behind `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` / `FIREBASE_APP_CHECK_ENFORCED=true`.

### 3. Requires External Configuration or Future Migration
- **Remaining `npm audit` Advisories:** Upgrading `next` to `14.2.35` and running `npm audit fix` resolved `websocket-driver`, `fast-xml-parser`, and `14.2.15` CVEs, but `next@14.2.x` still has advisories fixed only in Next.js 15/16 (breaking upgrade requiring React 19 / async `params` migration), and `firebase` / `firebase-admin` transitive advisories (`undici`, `@grpc/grpc-js`, `uuid`) require major SDK upgrades.
- **External Platform Controls:** Vercel WAF/Firewall rules, Vercel Deployment Protection, Google Cloud Firestore automated daily GCS exports & PITR, Firebase App Check reCAPTCHA site key provisioning, and Firebase Auth password policy in Firebase Console.
