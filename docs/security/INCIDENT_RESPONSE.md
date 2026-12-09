# Learning Allied — Incident Response Plan (`INCIDENT_RESPONSE.md`)

**Platform:** Learning Allied  
**Last Updated:** 2026-12-08

---

## 1. Severity Classification
| Level | Description | Response SLA | Examples |
| :--- | :--- | :--- | :--- |
| **SEV-1 (Critical)** | Active exploitation, data breach, or leaked production credentials | Immediate (< 15 min) | Leaked `FIREBASE_SERVICE_ACCOUNT`, `GEMINI_API_KEY`, admin account compromise, mass data exfiltration |
| **SEV-2 (High)** | Privilege escalation, auth bypass, or sustained abuse | < 1 hour | Broken access control, quota bypass, DDoS/bot surge |
| **SEV-3 (Medium)** | Non-exploited vulnerability or localized anomaly | < 24 hours | Repeated 401/403 probes from single IP, dependency CVE |
| **SEV-4 (Low)** | Informational or minor policy violation | Next sprint | Minor header/config hardening |

---

## 2. Incident Response Lifecycle

### Phase 1: Detection & Triage
1. Monitor Vercel Logs for `[SECURITY_EVENT]` entries (`severity: "high"` or `"critical"`), `401`/`403`/`429` spikes, and Firestore `security_events` / `entitlementAudit`.
2. Preserve logs and timestamps before taking destructive action.

### Phase 2: Containment
- **Compromised User Account:**
  1. Disable user in Firebase Auth Console or via Admin SDK (`admin.auth().updateUser(uid, { disabled: true })`).
  2. Revoke all active refresh tokens (`admin.auth().revokeRefreshTokens(uid)`). Because `verifyIdToken` uses `checkRevoked=true`, all existing ID tokens are rejected immediately.
- **Compromised Entitlement / Pro Abuse:**
  1. Call `POST /api/admin/entitlements` with `action: "revoke"` and a descriptive `reason`. This tombstones the entitlement, strips Pro custom claims, and revokes refresh tokens.
- **API / Bot Abuse:**
  1. Enable Vercel Attack Challenge Mode in Vercel Dashboard -> Firewall.
  2. Tighten rate limits or block offending IP ranges in Vercel WAF.
- **Bad Deployment:**
  1. Immediately roll back to the previous known-good deployment in Vercel Dashboard (`Deployments -> Promote to Production`).

### Phase 3: Credential Rotation
1. **`FIREBASE_SERVICE_ACCOUNT`:** Generate a new private key in GCP IAM -> Service Accounts, update Vercel Environment Variables, and **delete** the compromised key in GCP IAM.
2. **`GEMINI_API_KEY` / `GROQ_API_KEY` / `BREVO_API_KEY` / `GOOGLE_SEARCH_API_KEY`:** Generate a new key in the respective provider console, update Vercel Environment Variables, redeploy, and revoke the old key.
3. **`CRON_SECRET`:** Generate a new 32+ byte random hex secret (`openssl rand -hex 32`), update Vercel Environment Variables, and redeploy.

### Phase 4: Recovery & Post-Incident Review
1. Restore any corrupted Firestore data from scheduled GCP Firestore exports (`gcloud firestore import`) after verifying snapshot integrity (`scripts/verify-backup-restore.js`).
2. Document root cause, timeline, affected users, and preventive controls in a post-mortem within 48 hours.
