# Learning Allied — Threat Model (`THREAT_MODEL.md`)

**Platform:** Learning Allied (`https://www.learningallied.world/` & `https://study.learningallied.world/`)  
**Baseline Standards:** OWASP ASVS 5.0 (Level 2), OWASP Top 10:2025, OWASP API Security Top 10, NIST SSDF, Firebase Security Checklist  
**Last Updated:** 2026-12-08

---

## 1. System Architecture & Assets

### 1.1 High-Value Assets
| Asset | Description | Impact if Compromised |
| :--- | :--- | :--- |
| **Provider API Keys** | `GEMINI_API_KEY`, `GROQ_API_KEY`, `GOOGLE_SEARCH_API_KEY`, `BREVO_API_KEY` | Financial exhaustion, quota theft, third-party account abuse |
| **Firebase Service Account** | `FIREBASE_SERVICE_ACCOUNT` (Admin SDK) | Full bypass of Firestore/Storage rules, arbitrary user/entitlement/admin manipulation |
| **Cron & Admin Secrets** | `CRON_SECRET`, `ADMIN_EMAILS` | Unauthorized admin operations, scheduled job abuse |
| **User Accounts & PII** | `users/{uid}` (email, displayName, academic profile, preferences) | Privacy breach (DPDP/GDPR), account takeover |
| **Entitlements & Billing** | `entitlements/{uid}`, `usage/{uid}`, custom claims (`pro`, `admin`) | Revenue loss, free-tier quota bypass |
| **User Workspace & Study Data** | `workspaceChats`, `researchProjects`, `planningProjects`, `libraryResources`, `skillProjects`, `arenaProgress`, `mastery` | Cross-user data theft (IDOR), integrity tampering (forged XP/scores) |
| **AI Prompts & System Integrity** | System prompts in `server/_ai.js`, `server/workspace/ai-service.js`, `server/skills/mentor.js` | Prompt injection, secret exfiltration, toxic/unsafe outputs |

### 1.2 Architecture & Trust Boundaries
1. **Browser / Mobile Client (Untrusted):** Next.js 14 App Router + React 18 + Flutter mobile client + Pyodide/Web/JS code sandboxes (`<iframe sandbox="allow-scripts">`, Web Worker). Never trusted for roles, entitlements, quotas, or scores.
2. **Edge / CDN / Next.js Middleware (`middleware.ts`, `vercel.json`, `next.config.mjs`):** Host-based product routing (`learningallied.world` vs `study.learningallied.world`), security headers, redirects, rewrites.
3. **Serverless API Layer (`app/api/**` -> `server/**` via `lib/nodeHandlerAdapter.ts`):** Verifies Firebase ID tokens (`verifyIdToken`), enforces rate limits, validates schemas, enforces entitlements/quotas, calls AI providers and Admin SDK.
4. **Data & Auth Plane (Firebase Auth, Cloud Firestore, Firebase Storage):** Client SDK access governed by `firestore.rules` and `storage.rules`; Admin SDK bypasses rules and requires explicit server-side authorization.
5. **External Integrations:** Google Gemini (`@google/genai`), Groq API, Google Programmable Search / DuckDuckGo / Wikipedia / Crossref, Brevo Contacts API, IndexNow.

---

## 2. Threat Actors

| Actor | Capability | Primary Motivation |
| :--- | :--- | :--- |
| **Unauthenticated Internet Attacker / Bot** | Automated scanners, credential stuffing, API fuzzing | DoS, AI quota/key exhaustion, scraping, vulnerability exploitation |
| **Malicious Authenticated Student / User** | Valid Firebase ID token, DevTools, custom HTTP requests | Pro-tier bypass, quota reset, forging Arena/Quiz/Skills XP, IDOR against other users |
| **Prompt Injection / Content Attacker** | Crafted user prompts, malicious library docs, untrusted web search snippets | Extracting system prompts/secrets, hijacking AI tool/mentor behavior |
| **Supply Chain / Dependency Attacker** | Compromised npm packages, malicious PRs, leaked `.env` or Git secrets | RCE, credential theft, persistent backdoors |

---

## 3. STRIDE Threat Analysis

### S — Spoofing
- **T1:** Forged `x-middleware-subrequest` header exploiting Next.js `14.2.15` (`GHSA-f82v-jwr5-mffw`) to bypass middleware routing/checks. -> *Mitigation:* Upgrade `next` to `14.2.35+` and strip `x-middleware-subrequest` in `middleware.ts`.
- **T2:** Revoked or disabled user token accepted if `verifyIdToken` falls back to public-key JWT verification when Admin SDK fails transiently. -> *Mitigation:* Only allow public-key fallback when service account env vars are absent; never fall back when Admin SDK is configured.
- **T3:** Timing side-channel on `CRON_SECRET` comparison. -> *Mitigation:* Constant-time `crypto.timingSafeEqual`.

### T — Tampering
- **T4:** Direct Firestore writes from browser DevTools to `users/{uid}`, `entitlements/{uid}`, `usage/{uid}`, `quizAttempts`, `stories`. -> *Mitigation:* Default-deny `firestore.rules`, immutable privileged fields, server-authoritative writes for entitlements/usage/mastery/arena/skills.
- **T5:** Client-side score/XP tampering in Quiz, Arena, or Skills. -> *Mitigation:* Server-side session & answer-key storage (`server/_quiz.js`, `server/_arena.js`, `server/skills/progress.js`).

### R — Repudiation
- **T6:** Lack of centralized security audit trail for auth failures (401), permission denials (403), rate-limit triggers (429), and admin actions. -> *Mitigation:* `server/_security.js` structured security event logging + Firestore `security_events` / `entitlementAudit`.

### I — Information Disclosure
- **T7:** Permissive CORS fallback (`Access-Control-Allow-Origin: *` when `Origin` absent or `*` in `server/_shared.js`) and missing `Vary: Origin`. -> *Mitigation:* Strict origin allowlist without wildcard fallback; always set `Vary: Origin`.
- **T8:** Stack traces or internal error details leaked in `preview` or `500` responses, or API keys leaked in upstream AI error logs. -> *Mitigation:* Safe error envelopes (`sendError`), `sanitizeKey` on all upstream errors.
- **T9:** Cross-user data leakage via Firestore or API IDOR. -> *Mitigation:* `isOwner(userId)` in `firestore.rules`, `userRoot(decoded.uid)` scoping in all server handlers.

### D — Denial of Service & Resource Exhaustion
- **T10:** Unmetered AI endpoints (`generate-plan`, `replan`, `study-session`, `tutor` lesson/evaluate) allowing authenticated users to drain Gemini/Groq API budgets. -> *Mitigation:* Per-user daily/burst AI quotas backed by Firestore transactions + per-IP/user rate limits.
- **T11:** Oversized JSON payloads or unbounded arrays/messages. -> *Mitigation:* `readJsonBody` byte caps, message length/count caps.
- **T12:** Critical DoS CVEs in `next@14.2.15` and `websocket-driver <=0.8.2`. -> *Mitigation:* Dependency upgrades.

### E — Elevation of Privilege
- **T13:** Client setting `role: "admin"`, `isAdmin: true`, or `plan: "pro"` in `users/{uid}` or `stories/{doc}`. -> *Mitigation:* Blocked in `firestore.rules`; server `isAdminClaims` / `requireAdmin` ignores Firestore `users/{uid}` role fields and relies solely on verified custom claims + `ADMIN_EMAILS`.
- **T14:** Sandbox escape from user-authored HTML/JS/Python in Skills IDE. -> *Mitigation:* `<iframe sandbox="allow-scripts">` (no `allow-same-origin`), strict CSP inside `srcdoc`, `ev.source` + `ev.origin` checks on `postMessage`, isolated Pyodide Web Worker with execution timeout.
