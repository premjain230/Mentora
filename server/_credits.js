/**
 * Learning Allied — Monthly Token-Based Credits Engine (+ $3.00 New Signup Bonus)
 *
 * Counts tokens (not raw chat turns) and presents usage as clear dollar credits:
 *   Display conversion: $0.01 per 1,000 tokens ($1.00 = 100,000 tokens)
 *   - Free Plan: $3.00 monthly credits (300,000 tokens/month), resets 1st of month (UTC)
 *   - Pro Plan:  $30.00 monthly credits (3,000,000 tokens/month), resets 1st of month (UTC)
 *   - New Signup Bonus: +$3.00 one-time bonus credits (300,000 tokens)
 *
 * Reuses existing getVerifiedEntitlement() and usage/{uid} Firestore document.
 */

const { firestore, getVerifiedEntitlement } = require("./_admin");

const TOKENS_PER_DOLLAR = 100_000; // $1.00 = 100,000 tokens ($0.01 = 1,000 tokens)
const NEW_SIGNUP_BONUS_USD = 3.00;
const NEW_SIGNUP_BONUS_TOKENS = 300_000;

const MONTHLY_CREDIT_PLANS = Object.freeze({
  free: {
    plan: "free",
    monthlyCreditsUsd: 3.00,
    monthlyTokenLimit: 300_000,
    label: "Free Plan",
  },
  pro: {
    plan: "pro",
    monthlyCreditsUsd: 30.00,
    monthlyTokenLimit: 3_000_000,
    label: "Pro Member",
  },
});

function currentMonthStr() {
  return new Date().toISOString().slice(0, 7); // YYYY-MM (UTC)
}

function tokensToDollars(tokens) {
  const n = Math.max(0, Number(tokens) || 0);
  return Number((n / TOKENS_PER_DOLLAR).toFixed(4));
}

function dollarsToTokens(usd) {
  const n = Math.max(0, Number(usd) || 0);
  return Math.round(n * TOKENS_PER_DOLLAR);
}

function getPlanCreditGrant(plan) {
  return plan === "pro" ? MONTHLY_CREDIT_PLANS.pro : MONTHLY_CREDIT_PLANS.free;
}

/**
 * Returns the user's current monthly credits, one-time $3.00 signup bonus,
 * prepaid balance, tokens used, and grant toast flags.
 */
async function getOrGrantDailyCredits(uid, decoded) {
  // Automatically recover any abandoned expired reservations (never touches active ones).
  await releaseExpiredReservations(uid).catch(() => {});

  const entitlement = await getVerifiedEntitlement(uid, decoded);
  const plan = entitlement.plan === "pro" ? "pro" : "free";
  const grant = getPlanCreditGrant(plan);
  const bonusTokensFromEntitlement = Math.max(0, Number(entitlement.bonusChats) || 0) * 1_000;
  const month = currentMonthStr();

  const db = firestore();
  const usageRef = db.doc(`usage/${uid}`);

  let state = {
    tokensUsed: 0,
    prepaidCreditsUsd: 0,
    promoBonusTokens: 0,
    signupBonusGranted: false,
    signupBonusTokens: 0,
    signupBonusJustGranted: false,
    grantedThisMonth: false,
  };

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(usageRef);
    const data = snap.exists ? snap.data() || {} : {};
    const isNewMonth = data.creditMonth !== month;
    const isNewGrant = data.lastCreditGrantMonth !== month;
    const alreadyGotSignupBonus = data.signupBonusGranted === true;

    const tokensUsed = isNewMonth ? 0 : Math.max(0, Number(data.monthlyTokensUsed) || 0);
    const reservedTokens = isNewMonth ? 0 : Math.max(0, Number(data.reservedTokens) || 0);
    let prepaidCreditsUsd = Math.max(0, Number(data.prepaidCreditsUsd) || 0);
    const promoBonusTokens = isNewMonth ? 0 : Math.max(0, Number(data.promoBonusTokens) || 0);

    let signupBonusJustGranted = false;
    if (!alreadyGotSignupBonus) {
      prepaidCreditsUsd = Number((prepaidCreditsUsd + NEW_SIGNUP_BONUS_USD).toFixed(4));
      signupBonusJustGranted = true;
    }

    state = {
      tokensUsed,
      reservedTokens,
      prepaidCreditsUsd,
      promoBonusTokens,
      signupBonusGranted: true,
      signupBonusTokens: alreadyGotSignupBonus ? Number(data.signupBonusTokens) || 0 : NEW_SIGNUP_BONUS_TOKENS,
      signupBonusJustGranted,
      grantedThisMonth: isNewGrant,
    };

    tx.set(
      usageRef,
      {
        creditMonth: month,
        monthlyTokensUsed: tokensUsed,
        prepaidCreditsUsd,
        promoBonusTokens,
        lastCreditGrantMonth: month,
        signupBonusGranted: true,
        signupBonusTokens: state.signupBonusTokens,
      },
      { merge: true }
    );
  });

  const totalMonthlyTokens = grant.monthlyTokenLimit + bonusTokensFromEntitlement + state.promoBonusTokens;
  const totalMonthlyUsd = tokensToDollars(totalMonthlyTokens);
  const usedUsd = tokensToDollars(Math.min(state.tokensUsed, totalMonthlyTokens));
  const reservedTokens = Math.max(0, Number(state.reservedTokens) || 0);
  const remainingTokens = Math.max(0, totalMonthlyTokens - state.tokensUsed - reservedTokens);
  const monthlyRemainingUsd = tokensToDollars(remainingTokens);
  const totalRemainingUsd = Number((monthlyRemainingUsd + state.prepaidCreditsUsd).toFixed(4));
  const nextMonthDate = new Date();
  nextMonthDate.setUTCMonth(nextMonthDate.getUTCMonth() + 1, 1);
  nextMonthDate.setUTCHours(0, 0, 0, 0);
  const storageLimitBytes = plan === "pro" ? 50 * 1024 * 1024 : 10 * 1024 * 1024;

  return {
    plan,
    planLabel: grant.label,
    period: "monthly",
    date: month,
    resetAt: nextMonthDate.toISOString(),
    grantedToday: state.grantedThisMonth || state.signupBonusJustGranted,
    signupBonusJustGranted: state.signupBonusJustGranted,
    signupBonusUsd: NEW_SIGNUP_BONUS_USD,
    tokensPerDollar: TOKENS_PER_DOLLAR,
    dailyCreditsUsd: totalMonthlyUsd,
    monthlyCreditsUsd: totalMonthlyUsd,
    dailyTokenLimit: totalMonthlyTokens,
    monthlyTokenLimit: totalMonthlyTokens,
    tokensUsed: state.tokensUsed,
    creditsUsedUsd: usedUsd,
    remainingTokens,
    monthlyRemainingUsd,
    prepaidCreditsUsd: state.prepaidCreditsUsd,
    remainingCreditsUsd: totalRemainingUsd,
    totalRemainingUsd,
    storageLimitBytes,
    storageLimitMb: Math.round(storageLimitBytes / (1024 * 1024)),
    pctRemaining: totalMonthlyTokens > 0 ? Math.round((remainingTokens / totalMonthlyTokens) * 100) : 0,
  };
}

/**
 * Checks whether a user has enough monthly/bonus token credits and atomically records usage.
 * Supports idempotency via `requestId` so duplicate retries never double-deduct credits.
 */
async function checkAndRecordTokenUsage(uid, decoded, { tokens = 0, requestId = null, source = "ai" } = {}) {
  const cleanTokens = Math.max(0, Math.round(Number(tokens) || 0));
  const safeReqId = requestId && /^[a-zA-Z0-9_-]{4,80}$/.test(String(requestId)) ? String(requestId) : null;
  const entitlement = await getVerifiedEntitlement(uid, decoded);
  const plan = entitlement.plan === "pro" ? "pro" : "free";
  const grant = getPlanCreditGrant(plan);
  const bonusTokens = Math.max(0, Number(entitlement.bonusChats) || 0) * 1_000;
  const month = currentMonthStr();

  const db = firestore();
  const usageRef = db.doc(`usage/${uid}`);
  const ledgerRef = safeReqId ? db.doc(`usage/${uid}/ledger/${safeReqId}`) : null;

  let allowed = true;
  let duplicate = false;
  let remainingUsd = 0;
  let deductedPrepaidUsd = 0;

  await db.runTransaction(async (tx) => {
    if (ledgerRef) {
      const ledgerSnap = await tx.get(ledgerRef);
      if (ledgerSnap.exists) {
        const existing = ledgerSnap.data() || {};
        duplicate = true;
        allowed = existing.status !== "denied";
        remainingUsd = Number(existing.remainingCreditsUsd) || 0;
        return;
      }
    }

    const snap = await tx.get(usageRef);
    const data = snap.exists ? snap.data() || {} : {};
    const isNewMonth = data.creditMonth !== month;

    const currentTokens = isNewMonth ? 0 : Math.max(0, Number(data.monthlyTokensUsed) || 0);
    const promoBonusTokens = isNewMonth ? 0 : Math.max(0, Number(data.promoBonusTokens) || 0);
    let prepaidCreditsUsd = Math.max(0, Number(data.prepaidCreditsUsd) || 0);

    if (data.signupBonusGranted !== true) {
      prepaidCreditsUsd = Number((prepaidCreditsUsd + NEW_SIGNUP_BONUS_USD).toFixed(4));
    }

    const monthlyTotal = grant.monthlyTokenLimit + bonusTokens + promoBonusTokens;
    const prepaidTokens = dollarsToTokens(prepaidCreditsUsd);

    if (currentTokens >= monthlyTotal && prepaidTokens <= 0) {
      allowed = false;
      remainingUsd = 0;
      return;
    }

    const nextTokens = currentTokens + cleanTokens;
    if (nextTokens > monthlyTotal && prepaidTokens > 0) {
      const overflowTokens = nextTokens - Math.max(currentTokens, monthlyTotal);
      deductedPrepaidUsd = Math.min(prepaidCreditsUsd, tokensToDollars(overflowTokens));
      prepaidCreditsUsd = Math.max(0, Number((prepaidCreditsUsd - deductedPrepaidUsd).toFixed(4)));
    }

    remainingUsd = Number((tokensToDollars(Math.max(0, monthlyTotal - nextTokens)) + prepaidCreditsUsd).toFixed(4));

    tx.set(
      usageRef,
      {
        creditMonth: month,
        monthlyTokensUsed: nextTokens,
        prepaidCreditsUsd,
        promoBonusTokens,
        lastCreditGrantMonth: month,
        signupBonusGranted: true,
      },
      { merge: true }
    );

    if (ledgerRef) {
      tx.set(ledgerRef, {
        requestId: safeReqId,
        type: "debit",
        status: "recorded",
        source: String(source || "ai").slice(0, 40),
        month,
        tokens: cleanTokens,
        usdDelta: -tokensToDollars(cleanTokens),
        deductedPrepaidUsd,
        remainingCreditsUsd: remainingUsd,
        createdAt: new Date().toISOString(),
      });
    }
  });

  if (!allowed) {
    return {
      allowed: false,
      duplicate,
      status: 429,
      plan,
      remainingCreditsUsd: 0,
      error: `You've used all $${grant.monthlyCreditsUsd.toFixed(2)} of this month's credits. Upgrade to Pro for $${MONTHLY_CREDIT_PLANS.pro.monthlyCreditsUsd.toFixed(2)}/month!`,
    };
  }

  return {
    allowed: true,
    duplicate,
    plan,
    remainingCreditsUsd: remainingUsd,
  };
}

/**
 * Refunds a previously recorded token deduction when an AI request fails.
 * Safe and idempotent: refunding the same requestId twice is a no-op.
 */
async function refundTokenUsage(uid, requestId, reason = "request_failed") {
  const safeReqId = requestId && /^[a-zA-Z0-9_-]{4,80}$/.test(String(requestId)) ? String(requestId) : null;
  if (!uid || !safeReqId) return { refunded: false, reason: "missing_id" };

  const db = firestore();
  const usageRef = db.doc(`usage/${uid}`);
  const ledgerRef = db.doc(`usage/${uid}/ledger/${safeReqId}`);

  let refunded = false;
  await db.runTransaction(async (tx) => {
    const ledgerSnap = await tx.get(ledgerRef);
    if (!ledgerSnap.exists) return;
    const entry = ledgerSnap.data() || {};
    if (entry.status !== "recorded" || entry.type !== "debit") return;

    const usageSnap = await tx.get(usageRef);
    const data = usageSnap.exists ? usageSnap.data() || {} : {};
    const tokensToRestore = Math.max(0, Number(entry.tokens) || 0);
    const prepaidToRestore = Math.max(0, Number(entry.deductedPrepaidUsd) || 0);

    const sameMonth = data.creditMonth === entry.month;
    const nextTokens = sameMonth ? Math.max(0, (Number(data.monthlyTokensUsed) || 0) - tokensToRestore) : Number(data.monthlyTokensUsed) || 0;
    const nextPrepaid = Number(((Number(data.prepaidCreditsUsd) || 0) + prepaidToRestore).toFixed(4));

    tx.set(
      usageRef,
      {
        monthlyTokensUsed: nextTokens,
        prepaidCreditsUsd: nextPrepaid,
      },
      { merge: true }
    );
    tx.update(ledgerRef, {
      status: "refunded",
      refundReason: String(reason || "request_failed").slice(0, 80),
      refundedAt: new Date().toISOString(),
    });
    refunded = true;
  });

  return { refunded };
}

/**
 * Returns real server-recorded usage ledger entries for the Usage page.
 */
async function getUsageHistory(uid, limit = 25) {
  if (!uid) return [];
  const db = firestore();
  const snap = await db
    .collection(`usage/${uid}/ledger`)
    .orderBy("createdAt", "desc")
    .limit(Math.max(1, Math.min(50, Number(limit) || 25)))
    .get()
    .catch(() => ({ docs: [] }));
  return (snap.docs || []).map((d) => ({ id: d.id, ...d.data() }));
}

function estimateTokensFromText(text) {
  const s = typeof text === "string" ? text : JSON.stringify(text || "");
  if (!s) return 0;
  return Math.max(1, Math.ceil(s.length / 4));
}

function estimateTokensFromMessages(messages, outputText = "") {
  const inputChars = Array.isArray(messages)
    ? messages.reduce((sum, m) => sum + String(m?.content || "").length, 0)
    : String(messages || "").length;
  const outputChars = String(outputText || "").length;
  return Math.max(1, Math.ceil((inputChars + outputChars) / 4));
}

/**
 * Fast read-only check before calling upstream AI providers so users with
 * zero balance fail immediately with 429 without incurring provider cost.
 */
async function checkCreditBalance(uid, decoded) {
  const credits = await getOrGrantDailyCredits(uid, decoded);
  if (credits.totalRemainingUsd <= 0) {
    return {
      allowed: false,
      status: 429,
      plan: credits.plan,
      remainingCreditsUsd: 0,
      error: `You've used all $${credits.monthlyCreditsUsd.toFixed(2)} of this month's credits. Upgrade to Pro for $${MONTHLY_CREDIT_PLANS.pro.monthlyCreditsUsd.toFixed(2)}/month!`,
    };
  }
  return {
    allowed: true,
    plan: credits.plan,
    remainingCreditsUsd: credits.totalRemainingUsd,
  };
}

const DEFAULT_RESERVATION_TTL_MS = 10 * 60 * 1000; // 10 min (safely exceeds serverless max duration)

/**
 * Atomically reserves credits BEFORE an expensive AI call runs.
 * Prevents concurrent requests from spending the same remaining balance.
 * Stores `expiresAtMs` so abandoned reservations from crashed instances can be
 * recovered safely without ever releasing an active request.
 */
async function reserveCredits(
  uid,
  decoded,
  { estimatedTokens = 1000, requestId, source = "ai", ttlMs = DEFAULT_RESERVATION_TTL_MS } = {}
) {
  const safeReqId = requestId && /^[a-zA-Z0-9_-]{4,80}$/.test(String(requestId)) ? String(requestId) : null;
  if (!uid || !safeReqId) {
    return { allowed: false, status: 400, error: "Valid requestId is required for credit reservation." };
  }
  const reserveAmt = Math.max(1, Math.round(Number(estimatedTokens) || 1000));
  const entitlement = await getVerifiedEntitlement(uid, decoded);
  const plan = entitlement.plan === "pro" ? "pro" : "free";
  const grant = getPlanCreditGrant(plan);
  const bonusTokens = Math.max(0, Number(entitlement.bonusChats) || 0) * 1_000;
  const month = currentMonthStr();

  const db = firestore();
  const usageRef = db.doc(`usage/${uid}`);
  const ledgerRef = db.doc(`usage/${uid}/ledger/${safeReqId}`);

  let result = { allowed: true, duplicate: false, reservedTokens: reserveAmt, plan, remainingCreditsUsd: 0 };

  await db.runTransaction(async (tx) => {
    const ledgerSnap = await tx.get(ledgerRef);
    if (ledgerSnap.exists) {
      const existing = ledgerSnap.data() || {};
      result = {
        allowed: existing.status !== "denied",
        duplicate: true,
        reservedTokens: Number(existing.reservedTokens) || 0,
        status: existing.status === "denied" ? 429 : 200,
        plan,
        remainingCreditsUsd: Number(existing.remainingCreditsUsd) || 0,
      };
      return;
    }

    const snap = await tx.get(usageRef);
    const data = snap.exists ? snap.data() || {} : {};
    const isNewMonth = data.creditMonth !== month;

    const currentTokens = isNewMonth ? 0 : Math.max(0, Number(data.monthlyTokensUsed) || 0);
    const currentReserved = isNewMonth ? 0 : Math.max(0, Number(data.reservedTokens) || 0);
    const promoBonusTokens = isNewMonth ? 0 : Math.max(0, Number(data.promoBonusTokens) || 0);
    let prepaidCreditsUsd = Math.max(0, Number(data.prepaidCreditsUsd) || 0);

    if (data.signupBonusGranted !== true) {
      prepaidCreditsUsd = Number((prepaidCreditsUsd + NEW_SIGNUP_BONUS_USD).toFixed(4));
    }

    const monthlyTotal = grant.monthlyTokenLimit + bonusTokens + promoBonusTokens;
    const prepaidTokens = dollarsToTokens(prepaidCreditsUsd);
    const totalAvailableTokens = Math.max(0, monthlyTotal - currentTokens - currentReserved) + prepaidTokens;

    if (totalAvailableTokens <= 0) {
      result = {
        allowed: false,
        duplicate: false,
        status: 429,
        plan,
        reservedTokens: 0,
        remainingCreditsUsd: 0,
        error: `You've used all $${grant.monthlyCreditsUsd.toFixed(2)} of this month's credits. Upgrade to Pro for $${MONTHLY_CREDIT_PLANS.pro.monthlyCreditsUsd.toFixed(2)}/month!`,
      };
      return;
    }

    const effectiveReserve = Math.min(reserveAmt, totalAvailableTokens);
    const nextReserved = currentReserved + effectiveReserve;
    const remainingAfterReserveUsd = tokensToDollars(Math.max(0, totalAvailableTokens - effectiveReserve));
    const nowMs = Date.now();
    const safeTtlMs = Math.max(60_000, Math.min(60 * 60 * 1000, Number(ttlMs) || DEFAULT_RESERVATION_TTL_MS));

    tx.set(
      usageRef,
      {
        creditMonth: month,
        monthlyTokensUsed: currentTokens,
        reservedTokens: nextReserved,
        prepaidCreditsUsd,
        promoBonusTokens,
        lastCreditGrantMonth: month,
        signupBonusGranted: true,
      },
      { merge: true }
    );

    tx.set(ledgerRef, {
      requestId: safeReqId,
      type: "reservation",
      status: "reserved",
      source: String(source || "ai").slice(0, 40),
      month,
      reservedTokens: effectiveReserve,
      tokens: 0,
      usdDelta: 0,
      remainingCreditsUsd: remainingAfterReserveUsd,
      createdAt: new Date(nowMs).toISOString(),
      createdAtMs: nowMs,
      expiresAtMs: nowMs + safeTtlMs,
    });

    result = {
      allowed: true,
      duplicate: false,
      reservedTokens: effectiveReserve,
      plan,
      remainingCreditsUsd: remainingAfterReserveUsd,
    };
  });

  return result;
}

/**
 * Atomically settles a prior reservation with exact (or estimated) token usage.
 * Idempotent: settling the same requestId twice is a no-op.
 */
async function settleCredits(
  uid,
  decoded,
  {
    requestId,
    actualTokens = 0,
    inputTokens = null,
    outputTokens = null,
    model = null,
    provider = null,
    usageSource = "estimated",
    requestStatus = "succeeded",
    source = "ai",
  } = {}
) {
  const safeReqId = requestId && /^[a-zA-Z0-9_-]{4,80}$/.test(String(requestId)) ? String(requestId) : null;
  if (!uid || !safeReqId) return { settled: false, reason: "missing_id" };
  const cleanInput = inputTokens != null && Number.isFinite(Number(inputTokens)) ? Math.max(0, Math.round(Number(inputTokens))) : null;
  const cleanOutput = outputTokens != null && Number.isFinite(Number(outputTokens)) ? Math.max(0, Math.round(Number(outputTokens))) : null;
  const derivedTotal = cleanInput != null && cleanOutput != null ? cleanInput + cleanOutput : 0;
  const cleanTokens = Math.max(0, Math.round(Number(actualTokens) || derivedTotal));
  const safeUsageSource = usageSource === "actual" || usageSource === "provider" ? "actual" : "estimated";

  const entitlement = await getVerifiedEntitlement(uid, decoded);
  const plan = entitlement.plan === "pro" ? "pro" : "free";
  const grant = getPlanCreditGrant(plan);
  const bonusTokens = Math.max(0, Number(entitlement.bonusChats) || 0) * 1_000;

  const db = firestore();
  const usageRef = db.doc(`usage/${uid}`);
  const ledgerRef = db.doc(`usage/${uid}/ledger/${safeReqId}`);

  let settled = false;
  let remainingUsd = 0;

  await db.runTransaction(async (tx) => {
    const ledgerSnap = await tx.get(ledgerRef);
    if (!ledgerSnap.exists) return;
    const entry = ledgerSnap.data() || {};
    if (entry.status !== "reserved") {
      remainingUsd = Number(entry.remainingCreditsUsd) || 0;
      return;
    }

    const usageSnap = await tx.get(usageRef);
    const data = usageSnap.exists ? usageSnap.data() || {} : {};
    const sameMonth = data.creditMonth === entry.month;
    const currentTokens = sameMonth ? Math.max(0, Number(data.monthlyTokensUsed) || 0) : 0;
    const currentReserved = sameMonth ? Math.max(0, Number(data.reservedTokens) || 0) : 0;
    const promoBonusTokens = sameMonth ? Math.max(0, Number(data.promoBonusTokens) || 0) : 0;
    let prepaidCreditsUsd = Math.max(0, Number(data.prepaidCreditsUsd) || 0);

    const reservedAmt = Math.max(0, Number(entry.reservedTokens) || 0);
    const nextReserved = Math.max(0, currentReserved - reservedAmt);
    const monthlyTotal = grant.monthlyTokenLimit + bonusTokens + promoBonusTokens;

    let deductedPrepaidUsd = 0;
    const nextTokens = currentTokens + cleanTokens;
    if (nextTokens > monthlyTotal && prepaidCreditsUsd > 0) {
      const overflowTokens = nextTokens - Math.max(currentTokens, monthlyTotal);
      deductedPrepaidUsd = Math.min(prepaidCreditsUsd, tokensToDollars(overflowTokens));
      prepaidCreditsUsd = Math.max(0, Number((prepaidCreditsUsd - deductedPrepaidUsd).toFixed(4)));
    }

    remainingUsd = Number((tokensToDollars(Math.max(0, monthlyTotal - nextTokens)) + prepaidCreditsUsd).toFixed(4));

    tx.set(
      usageRef,
      {
        monthlyTokensUsed: nextTokens,
        reservedTokens: nextReserved,
        prepaidCreditsUsd,
      },
      { merge: true }
    );

    tx.update(ledgerRef, {
      type: "debit",
      status: "recorded",
      requestStatus: String(requestStatus || "succeeded").slice(0, 24),
      source: String(source || entry.source || "ai").slice(0, 40),
      model: model ? String(model).slice(0, 80) : null,
      provider: provider ? String(provider).slice(0, 40) : null,
      usageSource: safeUsageSource,
      inputTokens: cleanInput,
      outputTokens: cleanOutput,
      totalTokens: cleanTokens,
      tokens: cleanTokens,
      usdDelta: -tokensToDollars(cleanTokens),
      deductedPrepaidUsd,
      remainingCreditsUsd: remainingUsd,
      settledAt: new Date().toISOString(),
    });
    settled = true;
  });

  return { settled, remainingCreditsUsd: remainingUsd };
}

/**
 * Releases an unsettled credit reservation (or refunds if already settled).
 * Idempotent: safe to call from catch/finally blocks.
 */
async function releaseCreditReservation(uid, requestId, reason = "request_failed") {
  const safeReqId = requestId && /^[a-zA-Z0-9_-]{4,80}$/.test(String(requestId)) ? String(requestId) : null;
  if (!uid || !safeReqId) return { released: false, reason: "missing_id" };

  const db = firestore();
  const usageRef = db.doc(`usage/${uid}`);
  const ledgerRef = db.doc(`usage/${uid}/ledger/${safeReqId}`);

  let outcome = { released: false };
  await db.runTransaction(async (tx) => {
    const ledgerSnap = await tx.get(ledgerRef);
    if (!ledgerSnap.exists) return;
    const entry = ledgerSnap.data() || {};
    if (entry.status === "reserved") {
      const usageSnap = await tx.get(usageRef);
      const data = usageSnap.exists ? usageSnap.data() || {} : {};
      const sameMonth = data.creditMonth === entry.month;
      const currentReserved = sameMonth ? Math.max(0, Number(data.reservedTokens) || 0) : 0;
      const reservedAmt = Math.max(0, Number(entry.reservedTokens) || 0);
      tx.set(usageRef, { reservedTokens: Math.max(0, currentReserved - reservedAmt) }, { merge: true });
      tx.update(ledgerRef, {
        status: "released",
        releaseReason: String(reason || "request_failed").slice(0, 80),
        releasedAt: new Date().toISOString(),
      });
      outcome = { released: true, type: "reservation_released" };
    } else if (entry.status === "recorded" && entry.type === "debit") {
      const usageSnap = await tx.get(usageRef);
      const data = usageSnap.exists ? usageSnap.data() || {} : {};
      const sameMonth = data.creditMonth === entry.month;
      const tokensToRestore = Math.max(0, Number(entry.tokens) || 0);
      const prepaidToRestore = Math.max(0, Number(entry.deductedPrepaidUsd) || 0);
      const nextTokens = sameMonth ? Math.max(0, (Number(data.monthlyTokensUsed) || 0) - tokensToRestore) : Number(data.monthlyTokensUsed) || 0;
      const nextPrepaid = Number(((Number(data.prepaidCreditsUsd) || 0) + prepaidToRestore).toFixed(4));
      tx.set(usageRef, { monthlyTokensUsed: nextTokens, prepaidCreditsUsd: nextPrepaid }, { merge: true });
      tx.update(ledgerRef, {
        status: "refunded",
        refundReason: String(reason || "request_failed").slice(0, 80),
        refundedAt: new Date().toISOString(),
      });
      outcome = { released: true, type: "debit_refunded" };
    }
  });

  return outcome;
}

/**
 * Safely recovers abandoned reservations whose `expiresAtMs` has passed.
 * NEVER releases a reservation that has not expired (protects active requests).
 */
async function releaseExpiredReservations(uid, nowMs = Date.now(), limit = 25) {
  if (!uid) return { releasedCount: 0, releasedTokens: 0 };
  const db = firestore();
  const snap = await db
    .collection(`usage/${uid}/ledger`)
    .orderBy("createdAt", "desc")
    .limit(Math.max(1, Math.min(100, Number(limit) || 25)))
    .get()
    .catch(() => ({ docs: [] }));

  let releasedCount = 0;
  let releasedTokens = 0;
  for (const d of snap.docs || []) {
    const entry = d.data() || {};
    if (
      entry.status === "reserved" &&
      typeof entry.expiresAtMs === "number" &&
      entry.expiresAtMs < nowMs
    ) {
      const out = await releaseCreditReservation(uid, entry.requestId || d.id, "reservation_expired");
      if (out.released && out.type === "reservation_released") {
        releasedCount += 1;
        releasedTokens += Math.max(0, Number(entry.reservedTokens) || 0);
      }
    }
  }
  return { releasedCount, releasedTokens };
}

module.exports = {
  TOKENS_PER_DOLLAR,
  NEW_SIGNUP_BONUS_USD,
  NEW_SIGNUP_BONUS_TOKENS,
  DEFAULT_RESERVATION_TTL_MS,
  MONTHLY_CREDIT_PLANS,
  DAILY_CREDIT_PLANS: MONTHLY_CREDIT_PLANS,
  tokensToDollars,
  dollarsToTokens,
  estimateTokensFromText,
  estimateTokensFromMessages,
  getPlanCreditGrant,
  getOrGrantDailyCredits,
  checkCreditBalance,
  checkAndRecordTokenUsage,
  reserveCredits,
  settleCredits,
  releaseCreditReservation,
  releaseExpiredReservations,
  refundTokenUsage,
  getUsageHistory,
};
