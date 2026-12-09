# Learning Allied — Security Operations (`SECURITY_OPERATIONS.md`)

**Platform:** Learning Allied  
**Last Updated:** 2026-12-08

---

## 1. Security Monitoring
- **Structured Telemetry (`server/_security.js`):**
  - Emits `[SECURITY_EVENT]` JSON logs for `rate_limit_exceeded`, `revoked_or_disabled_token`, `admin_unauthenticated`, `admin_forbidden`, `cron_unauthorized`, `ai_quota_exhausted`, `app_check_missing`, and `app_check_invalid`.
  - Redacts `Bearer` tokens, JWTs, API keys, passwords, and cookies via `sanitizeLogMeta`.
  - High/critical events are persisted to Firestore `security_events` (client read/write denied in `firestore.rules`).
- **Audit Trails:**
  - `entitlementAudit` records all admin Pro grants and revocations with `before`/`after` states, `actorUid`, `targetUid`, and `reason`.

---

## 2. Backup & Recovery Operations
- **Firestore Backups:**
  - Configure daily automated Cloud Firestore exports to a dedicated, restricted GCS bucket (`gs://<project>-firestore-backups`) with 30-day retention and bucket-level IAM restricted to Backup Admin / Project Owner.
  - Enable Firestore Point-in-Time Recovery (PITR) in Google Cloud Console for granular recovery.
- **Verification:**
  - Run `node scripts/verify-backup-restore.js` in CI and periodically test restoring a production export into a staging/demo project.

---

## 3. Supply Chain & Dependency Management
- **Lockfile Integrity:** Always use `npm ci` in CI/CD; commit `package-lock.json` on all dependency updates.
- **Automated Scanning:** `.github/workflows/security-ci.yml` runs weekly and on every push/PR:
  - Secret & `.env` tracking check
  - `npm audit --omit=dev --audit-level=high`
  - `npx tsc --noEmit` & `npm run lint`
  - Security & regression test suites + Firestore rules emulator tests
  - Production `next build`

---

## 4. Infrastructure & Edge Hardening Checklist (Vercel & Firebase)
- [ ] **Vercel Firewall / WAF:** Enable Vercel Attack Challenge Mode & Managed Rulesets (Pro/Enterprise) or IP rate-limiting rules on `/api/*`.
- [ ] **Vercel Deployment Protection:** Restrict preview deployments to Vercel Team members.
- [ ] **Environment Variables:** Store all secrets (`FIREBASE_SERVICE_ACCOUNT`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `CRON_SECRET`, `BREVO_API_KEY`) encrypted in Vercel Environment Variables; never use `NEXT_PUBLIC_*` for secrets.
- [ ] **Firebase App Check:** Register reCAPTCHA v3 / Enterprise site key in Firebase Console, set `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY`, and after validating traffic, set `FIREBASE_APP_CHECK_ENFORCED=true`.
- [ ] **Firebase Auth:** Enable Email Enumeration Protection and strong password policy (8+ chars, alphanumeric) in Firebase Auth Console.
