/**
 * JARVIS Adaptive Recovery Engine
 *
 * Helps users recover constructively when plans go off track:
 *   - Preserves completed progress
 *   - Identifies unfinished & overdue milestones/tasks
 *   - Detects scheduling overload
 *   - Proposes a realistic revised sequence & priority adjustments
 *   - NEVER modifies deadlines/commitments without explicit user approval
 */

const plansAdapter = require("./adapters/plans");
const planningAdapter = require("./adapters/planning");

async function buildRecoveryPlan(uid, { planId = null } = {}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [plansRes, planningRes] = await Promise.all([
    plansAdapter.listPlans(uid, { limit: 25 }).catch(() => ({ plans: [] })),
    planningAdapter.listPlanningProjects(uid, { limit: 15 }).catch(() => ({ projects: [] })),
  ]);

  const targetPlans = (plansRes.plans || []).filter((p) => {
    if (planId && p.id !== planId) return false;
    return p.status === "active" || p.status === "upcoming";
  });

  const recoveryProposals = [];

  for (const p of targetPlans) {
    const milestones = p.milestones || [];
    const completed = milestones.filter((m) => m.status === "completed");
    const unfinished = milestones.filter((m) => m.status !== "completed");
    const overdue = unfinished.filter((m) => m.dueDate && m.dueDate < todayIso);
    const planOverdue = Boolean(p.targetDate && p.targetDate < todayIso && p.progressPct < 100);

    if (overdue.length === 0 && !planOverdue && unfinished.length <= 4) continue;

    // Suggest spreading remaining work constructively
    const prioritized = unfinished.slice(0, 3).map((m, idx) => {
      const suggestedDate = new Date(Date.now() + (idx + 2) * 2 * 86400_000).toISOString().slice(0, 10);
      return {
        milestoneId: m.id,
        title: m.title,
        previousDueDate: m.dueDate || null,
        suggestedDueDate: suggestedDate,
        priority: idx === 0 ? "focus_now" : "next_up",
      };
    });

    recoveryProposals.push({
      planId: p.id,
      planTitle: p.title,
      href: p.href,
      completedCount: completed.length,
      completedTitles: completed.map((m) => m.title),
      unfinishedCount: unfinished.length,
      overdueCount: overdue.length,
      summary: `You've already completed ${completed.length} of ${milestones.length} milestones in "${p.title}". Let's focus on ${prioritized.length} key remaining step${prioritized.length === 1 ? "" : "s"} without overloading this week.`,
      proposedSchedule: prioritized,
      requiresApproval: true,
    });
  }

  for (const pp of planningRes.projects || []) {
    if (planId && pp.id !== planId) continue;
    if (pp.status !== "active") continue;
    const isOverdue = Boolean(pp.targetDate && pp.targetDate < todayIso && pp.progressPct < 100);
    if (!isOverdue) continue;
    recoveryProposals.push({
      planId: pp.id,
      planTitle: pp.name,
      href: pp.href,
      completedCount: pp.completedTaskCount || 0,
      completedTitles: [],
      unfinishedCount: Math.max(0, (pp.taskCount || 0) - (pp.completedTaskCount || 0)),
      overdueCount: 1,
      summary: `"${pp.name}" passed its ${pp.targetDate} target with ${pp.progressPct}% completed. Consider shifting the target date by 7 days and focusing on the top 2 tasks.`,
      proposedSchedule: [],
      requiresApproval: true,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    needsRecovery: recoveryProposals.length > 0,
    proposals: recoveryProposals,
    message:
      recoveryProposals.length > 0
        ? "Here is a realistic recovery plan that preserves your completed progress. Nothing will be changed unless you approve."
        : "Your active plans are on track—no overdue items need recovery right now.",
  };
}

module.exports = {
  buildRecoveryPlan,
};
