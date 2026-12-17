/**
 * Learning Allied — Personal Continuity Email Copywriting & Template System
 *
 * 7 purpose-built templates using Learning Allied's editorial email design system:
 *   A. plan_inactivity_reminder
 *   B. weekly_progress_digest
 *   C. milestone_completed_ack
 *   D. upcoming_deadline_reminder
 *   E. project_continuation_reminder
 *   F. plan_setup_welcome
 *   G. plan_resumption_confirmation
 *
 * Features:
 * - Honest, curiosity-driven subject lines & preview texts derived strictly from
 *   verified plan facts (zero fake urgency, zero guilt, zero hallucinated progress).
 * - Discreet privacy mode (when includeTitleInEmail === false).
 * - Deterministic A/B experimentation variants (subjectStyle, messageLength, ctaStyle).
 */

const crypto = require("crypto");
const { buildEmailLayout, escapeHtml } = require("./email");

const APP_ORIGIN = "https://www.learningallied.world";

const EMAIL_TEMPLATES = [
  "plan_inactivity_reminder",
  "weekly_progress_digest",
  "milestone_completed_ack",
  "upcoming_deadline_reminder",
  "project_continuation_reminder",
  "plan_setup_welcome",
  "plan_resumption_confirmation",
];

function assignEmailExperimentVariants({ uid = "anon", bucket = 0 } = {}) {
  const hash = crypto
    .createHash("sha256")
    .update(`${uid}:${bucket}`)
    .digest();
  return {
    subjectStyle: hash[0] % 2 === 0 ? "curiosity_progress" : "direct_action",
    messageLength: hash[1] % 2 === 0 ? "contextual" : "concise",
    ctaStyle: hash[2] % 2 === 0 ? "continue_plan" : "resume_next_action",
  };
}

function formatProgressSnippet(plan) {
  const total = Number(plan?.milestoneCount) || 0;
  const done = Number(plan?.completedMilestoneCount) || 0;
  const pct = Number(plan?.progressPct) || 0;
  if (total > 0) {
    return `${done} of ${total} milestone${total === 1 ? "" : "s"} completed (${pct}%)`;
  }
  return `${pct}% complete`;
}

function buildContextCard(rows) {
  const cleanRows = rows.filter((r) => r && r.value);
  if (cleanRows.length === 0) return "";
  const items = cleanRows
    .map(
      (r) => `
      <tr>
        <td style="padding:7px 0;vertical-align:top;width:130px;font-size:11.5px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;color:#71717a;">
          ${escapeHtml(r.label)}
        </td>
        <td style="padding:7px 0;vertical-align:top;font-size:13.5px;line-height:1.45;color:#18181b;" class="la-h1">
          ${r.strong ? `<strong>${escapeHtml(r.value)}</strong>` : escapeHtml(r.value)}
        </td>
      </tr>`
    )
    .join("");
  return `
    <div class="la-ctx" style="margin-top:18px;padding:14px 18px;background-color:#fafafa;border:1px solid #e4e4e7;border-radius:10px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        ${items}
      </table>
    </div>`;
}

function renderPlanDigestCard(plan, resumeHref) {
  const discreet = plan.reminderSettings?.includeTitleInEmail === false;
  const title = discreet ? "Your active plan" : plan.title;
  const progress = formatProgressSnippet(plan);
  const lastAct =
    plan.effectiveActivitySummary ||
    plan.lastActivitySummary ||
    (plan.lastCompletedMilestoneTitle ? `Completed "${plan.lastCompletedMilestoneTitle}"` : "Progress saved");

  return `
    <div class="la-ctx" style="margin-top:14px;padding:16px 18px;background-color:#fafafa;border:1px solid #e4e4e7;border-radius:10px;">
      <div class="la-h1" style="font-size:15px;font-weight:600;color:#09090b;margin-bottom:4px;">
        ${escapeHtml(title)}
      </div>
      <div class="la-eyebrow" style="font-size:12px;color:#71717a;margin-bottom:8px;">
        ${escapeHtml(progress)} &middot; ${escapeHtml(lastAct)}
      </div>
      ${
        plan.nextAction
          ? `<div class="la-copy" style="font-size:13.5px;color:#27272a;margin-bottom:10px;">
               <strong>Next action:</strong> ${escapeHtml(plan.nextAction)}
             </div>`
          : ""
      }
      <a href="${escapeHtml(resumeHref)}" class="la-link" style="font-size:13px;font-weight:600;color:#09090b;text-decoration:underline;">
        Open plan &rarr;
      </a>
    </div>`;
}

function renderContinuityEmail({
  templateType = "plan_inactivity_reminder",
  recipientName = "there",
  plan = null,
  plans = [],
  references = [],
  decisions = [],
  milestoneTitle = "",
  ctaHrefBuilder = null,
  unsubscribeUrl = `${APP_ORIGIN}/plan?manageReminders=1`,
  manageUrl = `${APP_ORIGIN}/plan?manageReminders=1`,
  variant = null,
}) {
  const activePlans = plans.length > 0 ? plans : plan ? [plan] : [];
  const primary = plan || activePlans[0] || {
    id: "preview",
    title: "Your Active Plan",
    desiredOutcome: "",
    nextAction: "Review your next step",
    milestoneCount: 0,
    completedMilestoneCount: 0,
    progressPct: 0,
    reminderSettings: { includeTitleInEmail: true },
  };

  const discreet = primary.reminderSettings?.includeTitleInEmail === false;
  const safeName = escapeHtml(recipientName || "there");
  const displayTitle = discreet ? "your active plan" : `"${primary.title}"`;
  const v = variant || assignEmailExperimentVariants({ uid: primary.uid || "default" });

  const linkFor = (p) =>
    typeof ctaHrefBuilder === "function"
      ? ctaHrefBuilder(p)
      : `${APP_ORIGIN}/plan/${encodeURIComponent(p.id)}?fromReminder=1`;

  const primaryHref = linkFor(primary);
  const ctaLabel =
    v.ctaStyle === "resume_next_action" && primary.nextAction
      ? "Resume your next action"
      : "Continue your plan";

  const remainingMilestones = Math.max(
    0,
    (Number(primary.milestoneCount) || 0) - (Number(primary.completedMilestoneCount) || 0)
  );
  const hasResearchRef = references.some((r) => r.sourceType === "research");
  const latestDecision = decisions[0] || null;
  const latestRef = references[0] || null;

  let eyebrow = "Personal Continuity";
  let subject = "A quick look at where you left things.";
  let preheader = "Your progress and next action are saved whenever you are ready.";
  let headline = "Pick up right where you left off";
  let bodyHtml = "";
  let contextCardHtml = "";
  let resolvedCtaLabel = ctaLabel;
  let resolvedCtaHref = primaryHref;

  if (templateType === "weekly_progress_digest" || (templateType === "plan_inactivity_reminder" && activePlans.length > 1)) {
    const isWeekly = templateType === "weekly_progress_digest";
    eyebrow = isWeekly ? "Weekly Continuity Digest" : "Continuity Snapshot";
    subject = isWeekly
      ? "Your weekly continuity snapshot from Learning Allied."
      : "A quick look at where your plans stand.";
    preheader = `${activePlans.length} active plan${activePlans.length === 1 ? "" : "s"} with saved progress and next actions.`;
    headline = isWeekly ? "Your week in review" : "Where your active plans stand";
    bodyHtml = `<p style="margin:0 0 10px;">Hi ${safeName},</p>
      <p style="margin:0;">Here is a consolidated view of your active plans so you can step straight back into whichever thread matters most today.</p>`;
    contextCardHtml = activePlans.slice(0, 4).map((p) => renderPlanDigestCard(p, linkFor(p))).join("");
    resolvedCtaLabel = "Open My Plans";
    resolvedCtaHref = `${APP_ORIGIN}/plan`;
  } else if (templateType === "milestone_completed_ack") {
    eyebrow = "Milestone Reached";
    const safeMs = milestoneTitle || primary.lastCompletedMilestoneTitle || "a milestone";
    subject = discreet
      ? "You completed a milestone on your plan."
      : `Milestone completed: ${safeMs}`;
    preheader = `${formatProgressSnippet(primary)} — your next step is saved.`;
    headline = "Meaningful progress recorded";
    bodyHtml = `<p style="margin:0 0 10px;">Hi ${safeName},</p>
      <p style="margin:0;">You completed <strong>${escapeHtml(safeMs)}</strong> on ${escapeHtml(displayTitle)}. Your continuity summary has been updated so your next session starts with full context.</p>`;
    contextCardHtml = buildContextCard([
      { label: "Progress", value: formatProgressSnippet(primary) },
      { label: "Next action", value: primary.nextAction || "Set your next milestone or action", strong: true },
    ]);
    resolvedCtaLabel = "View Updated Plan";
  } else if (templateType === "upcoming_deadline_reminder") {
    eyebrow = "Target Date Ahead";
    subject = discreet
      ? "An upcoming target date on your plan is approaching."
      : `Target date approaching for "${primary.title}"`;
    preheader = `Target date: ${primary.targetDate || "upcoming"}. Your next action is ready.`;
    headline = discreet ? "A target date is coming up" : `Preparing for ${primary.targetDate || "your target date"}`;
    bodyHtml = `<p style="margin:0 0 10px;">Hi ${safeName},</p>
      <p style="margin:0;">Your plan ${escapeHtml(displayTitle)} has an upcoming target date${primary.targetDate ? ` (${escapeHtml(primary.targetDate)})` : ""}. Here is where things currently stand:</p>`;
    contextCardHtml = buildContextCard([
      { label: "Target date", value: primary.targetDate || "Upcoming" },
      { label: "Progress", value: formatProgressSnippet(primary) },
      { label: "Next action", value: primary.nextAction || "Review remaining milestones", strong: true },
    ]);
    resolvedCtaLabel = "Continue Your Plan";
  } else if (templateType === "project_continuation_reminder") {
    eyebrow = "Connected Workspace";
    subject = hasResearchRef && !discreet
      ? "Your research has a useful next step."
      : "Your progress and important decisions are waiting.";
    preheader = "Return to your workspace and pick up right where you paused.";
    headline = discreet ? "Your connected work is ready" : `Resume "${primary.title}"`;
    bodyHtml = `<p style="margin:0 0 10px;">Hi ${safeName},</p>
      <p style="margin:0;">Your connected workspace notes, decisions, and progress are preserved in one place—no need to piece things back together from memory.</p>`;
    contextCardHtml = buildContextCard([
      { label: "Progress", value: formatProgressSnippet(primary) },
      latestDecision ? { label: "Key decision", value: latestDecision.title } : null,
      latestRef ? { label: "Linked item", value: `${latestRef.title} (${latestRef.sourceType})` } : null,
      { label: "Next action", value: primary.nextAction || "Review linked material", strong: true },
    ]);
  } else if (templateType === "plan_setup_welcome") {
    eyebrow = "Plan Created";
    subject = discreet
      ? "Your new Learning Allied plan is saved."
      : `Your plan "${primary.title}" is set up and saved`;
    preheader = "Your objective, milestones, and next action are ready whenever you return.";
    headline = "Your thread is saved";
    bodyHtml = `<p style="margin:0 0 10px;">Hi ${safeName},</p>
      <p style="margin:0;">Your plan ${escapeHtml(displayTitle)} is saved in Personal Continuity. Whether you return tomorrow or next month, your objective, decisions, and linked workspace items will be waiting.</p>`;
    contextCardHtml = buildContextCard([
      primary.desiredOutcome ? { label: "Outcome", value: primary.desiredOutcome } : null,
      { label: "Next action", value: primary.nextAction || "Open your plan to define step one", strong: true },
    ]);
    resolvedCtaLabel = "Open Your Plan";
  } else if (templateType === "plan_resumption_confirmation") {
    eyebrow = "Session Resumed";
    subject = discreet
      ? "You picked up where you left off."
      : `Resumed "${primary.title}"`;
    preheader = "Your continuity timeline and next action are up to date.";
    headline = "Back in motion";
    bodyHtml = `<p style="margin:0 0 10px;">Hi ${safeName},</p>
      <p style="margin:0;">You resumed ${escapeHtml(displayTitle)} with your saved context intact. Keep the next step small and clear.</p>`;
    contextCardHtml = buildContextCard([
      { label: "Progress", value: formatProgressSnippet(primary) },
      { label: "Next action", value: primary.nextAction || "Update your next action", strong: true },
    ]);
  } else {
    // A. plan_inactivity_reminder (default)
    eyebrow = "Personal Continuity";
    if (discreet) {
      subject = "A quick look at where you left things.";
      preheader = "Your next action is ready whenever you are.";
      headline = "Your plan is ready when you are";
    } else if (v.subjectStyle === "curiosity_progress") {
      if (remainingMilestones === 1 && primary.milestoneCount > 1) {
        subject = "There's one part of your plan left to finish.";
      } else if (hasResearchRef) {
        subject = "Your research has a useful next step.";
      } else if (latestDecision) {
        subject = "Your progress and key decisions are waiting.";
      } else {
        subject = `Remember "${primary.title}"?`;
      }
      preheader = "Your last progress update is saved. Here's where you can continue.";
      headline = primary.title;
    } else {
      subject = `Continue "${primary.title}" when you're ready`;
      preheader = primary.nextAction
        ? `Next action: ${primary.nextAction}`
        : "Pick up right where you left off.";
      headline = primary.title;
    }

    const doneCount = Number(primary.completedMilestoneCount) || 0;
    const totalCount = Number(primary.milestoneCount) || 0;
    const lastAct =
      primary.effectiveActivitySummary ||
      primary.lastActivitySummary ||
      (primary.lastCompletedMilestoneTitle
        ? `Completed "${primary.lastCompletedMilestoneTitle}"`
        : "Initial plan context saved");

    const contextSentence =
      v.messageLength === "concise"
        ? `Your saved context for ${escapeHtml(displayTitle)} is waiting whenever you want to continue.`
        : `${
            totalCount > 0
              ? `You've completed ${doneCount} of ${totalCount} milestones on ${escapeHtml(displayTitle)}. `
              : ""
          }${
            latestDecision && !discreet
              ? `Your decision (${escapeHtml(latestDecision.title)}) is saved, and your next step is ready.`
              : "Your latest progress and context are saved so you can pick up without starting over."
          }`;

    bodyHtml = `<p style="margin:0 0 10px;">Hi ${safeName},</p>
      <p style="margin:0;">${contextSentence}</p>`;

    contextCardHtml = buildContextCard([
      { label: "Progress", value: formatProgressSnippet(primary) },
      { label: "Last activity", value: discreet ? "Saved in your workspace" : lastAct },
      { label: "Next action", value: discreet ? "View inside Learning Allied" : primary.nextAction || "Set your next practical step", strong: true },
    ]);
  }

  const htmlContent = buildEmailLayout({
    eyebrow,
    title: headline,
    preheader,
    bodyHtml,
    contextCardHtml,
    ctaLabel: resolvedCtaLabel,
    ctaHref: resolvedCtaHref,
    secondaryLabel: "Pause reminders",
    secondaryHref: unsubscribeUrl,
    footerNote:
      "You received this email because you opted in to Personal Continuity reminders on Learning Allied.",
    unsubscribeUrl,
    manageUrl,
  });

  const textLines = [
    `Hi ${recipientName || "there"},`,
    "",
    subject,
    preheader,
    "",
    ...(discreet ? [] : [`Plan: ${primary.title}`, `Progress: ${formatProgressSnippet(primary)}`]),
    ...(primary.nextAction && !discreet ? [`Next action: ${primary.nextAction}`] : []),
    `Continue: ${resolvedCtaHref}`,
    "",
    `Manage preferences: ${manageUrl}`,
    `Unsubscribe: ${unsubscribeUrl}`,
  ];

  return {
    templateType,
    subject,
    preheader,
    htmlContent,
    textContent: textLines.join("\n"),
    variant: v,
  };
}

module.exports = {
  EMAIL_TEMPLATES,
  assignEmailExperimentVariants,
  formatProgressSnippet,
  renderContinuityEmail,
};
