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
    let prepaidCreditsUsd = Math.max(0, Number(data.prepaidCreditsUsd) || 0);
    const promoBonusTokens = isNewMonth ? 0 : Math.max(0, Number(data.promoBonusTokens) || 0);

    let signupBonusJustGranted = false;
    if (!alreadyGotSignupBonus) {
      prepaidCreditsUsd = Number((prepaidCreditsUsd + NEW_SIGNUP_BONUS_USD).toFixed(4));
      signupBonusJustGranted = true;
    }

    state = {
      tokensUsed,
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
  const remainingTokens = Math.max(0, totalMonthlyTokens - state.tokensUsed);
  const monthlyRemainingUsd = tokensToDollars(remainingTokens);
  const totalRemainingUsd = Number((monthlyRemainingUsd + state.prepaidCreditsUsd).toFixed(4));

  return {
    plan,
    planLabel: grant.label,
    period: "monthly",
    date: month,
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

module.exports = {
  TOKENS_PER_DOLLAR,
  NEW_SIGNUP_BONUS_USD,
  NEW_SIGNUP_BONUS_TOKENS,
  MONTHLY_CREDIT_PLANS,
  DAILY_CREDIT_PLANS: MONTHLY_CREDIT_PLANS,
  tokensToDollars,
  dollarsToTokens,
  getPlanCreditGrant,
  getOrGrantDailyCredits,
  checkAndRecordTokenUsage,
  refundTokenUsage,
  getUsageHistory,
};
