/**
 * Learning Allied — Server-Authoritative Voice Session Settlement
 *
 * Security invariants:
 *   1. Authenticated via Firebase ID token (Bearer).
 *   2. Reservation ownership enforced by path `usage/{decoded.uid}/ledger/{reservationId}`.
 *      A user can NEVER settle or release another user's reservation.
 *   3. NEVER trusts client-submitted token counts. Actual tokens are computed
 *      strictly on the server from elapsed wall-clock time since `createdAtMs`
 *      (clamped to the reservation window and capped at `reservedTokens`).
 *   4. Completely idempotent: duplicate end requests return the existing state.
 *   5. Failed sessions release the full reservation (0 tokens charged).
 */

const { applyCors, rateLimit, readJsonBody, sendError } = require("./_shared");
const { verifyIdToken, firestore } = require("./_admin");
const { settleCredits, releaseCreditReservation } = require("./_credits");

// Voice billing estimation notes:
//   - Gemini Live connects browser -> Google directly via ephemeral token, so exact
//     provider audio token telemetry is NOT returned to this server on disconnect.
//   - Google's published Gemini Live audio rate is ~25-32 audio tokens/sec when active;
//     we use a conservative 15 tokens/sec (900 tokens/min) across elapsed wall-clock
//     session time (capped at 30 min & reservedTokens) to avoid overcharging idle time.
//   - `failed` before setup or expired reservations release 100% (0 tokens charged).
const VOICE_TOKENS_PER_SECOND = 15;
const MAX_VOICE_SESSION_MS = 30 * 60 * 1000; // 30 minutes max billable window
const VOICE_SETTLE_RATE_LIMIT = { name: "voice-session-settle", limit: 30 };

async function handler(req, res) {
  if (!applyCors(req, res, ["POST", "OPTIONS"])) return;
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  }
  if (!rateLimit(req, res, VOICE_SETTLE_RATE_LIMIT)) return;

  let decoded;
  try {
    const authHeader = req.headers?.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) return res.status(401).json({ error: "Missing authorization token." });
    decoded = await verifyIdToken(token);
  } catch {
    return res.status(401).json({ error: "Invalid or expired authentication token." });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return res.status(400).json({ error: "Invalid JSON body." });
  }

  const reservationId = String(body?.reservationId || "").trim();
  if (!/^voice_[a-zA-Z0-9_-]{4,70}$/.test(reservationId)) {
    return res.status(400).json({ error: "Valid voice reservationId is required." });
  }

  const reason = ["completed", "interrupted", "failed"].includes(body?.reason)
    ? body.reason
    : "completed";

  try {
    const db = firestore();
    const ledgerSnap = await db.doc(`usage/${decoded.uid}/ledger/${reservationId}`).get();
    if (!ledgerSnap.exists) {
      return res.status(404).json({ error: "Voice reservation not found for this account." });
    }

    const entry = ledgerSnap.data() || {};
    if (entry.source !== "voice-session") {
      return res.status(403).json({ error: "Reservation does not belong to a voice session." });
    }

    // Idempotent return for duplicate / already-settled / already-released calls
    if (entry.status !== "reserved") {
      return res.status(200).json({
        ok: true,
        alreadySettled: true,
        status: entry.status,
        settledTokens: Number(entry.tokens) || 0,
        remainingCreditsUsd: Number(entry.remainingCreditsUsd) || 0,
      });
    }

    const nowMs = Date.now();
    // Expired reservation -> release cleanly instead of blindly charging full reserve
    if (typeof entry.expiresAtMs === "number" && entry.expiresAtMs < nowMs) {
      await releaseCreditReservation(decoded.uid, reservationId, "voice_reservation_expired");
      return res.status(200).json({
        ok: true,
        alreadySettled: false,
        status: "released",
        settledTokens: 0,
        reason: "reservation_expired",
      });
    }

    // Failed before meaningful session usage -> release full reservation
    if (reason === "failed") {
      await releaseCreditReservation(decoded.uid, reservationId, "voice_session_failed");
      return res.status(200).json({
        ok: true,
        alreadySettled: false,
        status: "released",
        settledTokens: 0,
        reason: "voice_session_failed",
      });
    }

    // Server-authoritative elapsed usage calculation — IGNORE any client-supplied token count!
    const createdAtMs = typeof entry.createdAtMs === "number" ? entry.createdAtMs : nowMs;
    const elapsedMs = Math.max(0, Math.min(MAX_VOICE_SESSION_MS, nowMs - createdAtMs));
    const serverEstimatedTokens = Math.max(
      1,
      Math.min(
        Math.max(0, Number(entry.reservedTokens) || 10_000),
        Math.round((elapsedMs / 1000) * VOICE_TOKENS_PER_SECOND)
      )
    );

    const settled = await settleCredits(decoded.uid, decoded, {
      requestId: reservationId,
      actualTokens: serverEstimatedTokens,
      source: "voice-session",
    });

    return res.status(200).json({
      ok: true,
      alreadySettled: !settled.settled,
      status: "recorded",
      settledTokens: serverEstimatedTokens,
      remainingCreditsUsd: settled.remainingCreditsUsd,
      reason,
    });
  } catch (err) {
    return sendError(req, res, err, "Could not settle voice session.");
  }
}

module.exports = handler;
module.exports.VOICE_TOKENS_PER_SECOND = VOICE_TOKENS_PER_SECOND;
module.exports.MAX_VOICE_SESSION_MS = MAX_VOICE_SESSION_MS;
