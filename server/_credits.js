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
  const remainingUsd = tokensToDollars(remainingTokens);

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
    remainingCreditsUsd: remainingUsd,
    prepaidCreditsUsd: state.prepaidCreditsUsd,
    pctRemaining: totalMonthlyTokens > 0 ? Math.round((remainingTokens / totalMonthlyTokens) * 100) : 0,
  };
}

/**
 * Checks whether a user has enough monthly/bonus token credits and atomically records usage.
 */
async function checkAndRecordTokenUsage(uid, decoded, { tokens = 0 } = {}) {
  const cleanTokens = Math.max(0, Math.round(Number(tokens) || 0));
  const entitlement = await getVerifiedEntitlement(uid, decoded);
  const plan = entitlement.plan === "pro" ? "pro" : "free";
  const grant = getPlanCreditGrant(plan);
  const bonusTokens = Math.max(0, Number(entitlement.bonusChats) || 0) * 1_000;
  const month = currentMonthStr();

  const db = firestore();
  const usageRef = db.doc(`usage/${uid}`);

  let allowed = true;
  let remainingUsd = 0;

  await db.runTransaction(async (tx) => {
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
      const deductUsd = tokensToDollars(overflowTokens);
      prepaidCreditsUsd = Math.max(0, Number((prepaidCreditsUsd - deductUsd).toFixed(4)));
    }

    remainingUsd = tokensToDollars(Math.max(0, monthlyTotal - nextTokens)) + prepaidCreditsUsd;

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
  });

  if (!allowed) {
    return {
      allowed: false,
      status: 429,
      plan,
      remainingCreditsUsd: 0,
      error: `You've used all $${grant.monthlyCreditsUsd.toFixed(2)} of this month's credits. Upgrade to Pro for $${MONTHLY_CREDIT_PLANS.pro.monthlyCreditsUsd.toFixed(2)}/month!`,
    };
  }

  return {
    allowed: true,
    plan,
    remainingCreditsUsd: Number(remainingUsd.toFixed(4)),
  };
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
};
