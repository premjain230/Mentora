/**
 * JARVIS Evidence-Based Recommendation Engine
 *
 * Generates concise, actionable recommendations grounded strictly in verified
 * user dashboard, plan, milestone, deadline, and skills data.
 * Never fabricates missing records and never silently creates tasks.
 */

const dashboardAdapter = require("./adapters/dashboard");
const plansAdapter = require("./adapters/plans");
const skillsAdapter = require("./adapters/skills");

async function generateRecommendations(uid, { timeZone } = {}) {
  const [dashboard, deadlinesRes, nextSkillRes] = await Promise.all([
    dashboardAdapter.getDashboardSummary(uid, { timeZone }).catch(() => null),
    plansAdapter.getUpcomingDeadlines(uid, { daysAhead: 14 }).catch(() => ({ deadlines: [] })),
    skillsAdapter.recommendNextSkillLesson(uid).catch(() => ({ recommendation: null })),
  ]);

  const recommendations = [];
  const plans = dashboard?.plansSummary?.plans || [];
  const activePlans = plans.filter((p) => p.status === "active");
  const upcomingPlans = plans.filter((p) => p.status === "upcoming");
  const deadlines = deadlinesRes?.deadlines || [];

  // 1. Overdue or upcoming deadline
  if (deadlines.length > 0) {
    const first = deadlines[0];
    recommendations.push({
      id: `rec_deadline_${first.planId}`,
      priority: first.overdue ? "high" : "medium",
      module: "plans",
      title: first.milestoneTitle
        ? `Upcoming milestone in "${first.planTitle}"`
        : `Target date approaching for "${first.planTitle}"`,
      reason: first.overdue
        ? `"${first.milestoneTitle || first.planTitle}" passed its ${first.dueDate} date.`
        : `"${first.milestoneTitle || first.planTitle}" is due on ${first.dueDate}.`,
      evidence: {
        planId: first.planId,
        dueDate: first.dueDate,
        overdue: Boolean(first.overdue),
      },
      href: first.href,
      suggestedPrompt: `Open details for my plan "${first.planTitle}" and help me complete the next step.`,
    });
  }

  // 2. Active plan with incomplete milestones or pending next action
  const planWithUnfinished = activePlans.find((p) => p.incompleteMilestones > 0 || (p.nextAction && !p.nextActionCompleted));
  if (planWithUnfinished) {
    const detail = planWithUnfinished.nextAction && !planWithUnfinished.nextActionCompleted
      ? `Next action set: "${planWithUnfinished.nextAction}".`
      : `You have ${planWithUnfinished.incompleteMilestones} unfinished milestone${planWithUnfinished.incompleteMilestones === 1 ? "" : "s"} in "${planWithUnfinished.title}".`;
    recommendations.push({
      id: `rec_plan_${planWithUnfinished.id}`,
      priority: "high",
      module: "plans",
      title: `Continue "${planWithUnfinished.title}"`,
      reason: detail,
      evidence: {
        planId: planWithUnfinished.id,
        progressPct: planWithUnfinished.progressPct,
        incompleteMilestones: planWithUnfinished.incompleteMilestones,
      },
      href: planWithUnfinished.href,
      suggestedPrompt: `Show me the unfinished milestones in "${planWithUnfinished.title}".`,
    });
  } else if (plans.length === 0) {
    recommendations.push({
      id: "rec_no_plans",
      priority: "medium",
      module: "plans",
      title: "Create your first plan",
      reason: "You haven't created a plan yet. Would you like help creating one?",
      evidence: { totalPlans: 0 },
      href: "/plan",
      suggestedPrompt: "Help me create a new learning plan.",
    });
  } else if (activePlans.length === 0 && upcomingPlans.length > 0) {
    const up = upcomingPlans[0];
    recommendations.push({
      id: `rec_upcoming_${up.id}`,
      priority: "medium",
      module: "plans",
      title: `Start upcoming plan "${up.title}"`,
      reason: `You have ${upcomingPlans.length} upcoming plan${upcomingPlans.length === 1 ? "" : "s"} queued and no active plan yet.`,
      evidence: { planId: up.id },
      href: up.href,
      suggestedPrompt: `Activate my plan "${up.title}".`,
    });
  }

  // 3. Skills progression
  const skillRec = nextSkillRes?.recommendation;
  if (skillRec) {
    recommendations.push({
      id: `rec_skill_${skillRec.pathId}`,
      priority: "medium",
      module: "skills",
      title:
        skillRec.type === "continue_path"
          ? `Continue ${skillRec.title}`
          : `Start ${skillRec.title}`,
      reason: skillRec.reason,
      evidence: {
        pathId: skillRec.pathId,
        nextLessonId: skillRec.nextLessonId,
      },
      href: skillRec.href,
      suggestedPrompt: `Tell me what I'll learn next in ${skillRec.title}.`,
    });
  }

  // 4. Streak reminder (only when grounded in real streak state)
  if (dashboard?.streak && !dashboard.streak.todayCompleted && dashboard.streak.currentStreak > 0) {
    recommendations.push({
      id: "rec_streak",
      priority: "low",
      module: "dashboard",
      title: `Keep your ${dashboard.streak.currentStreak}-day streak going`,
      reason: "Completing a skill lesson or practice session today extends your active streak.",
      evidence: {
        currentStreak: dashboard.streak.currentStreak,
        todayCompleted: false,
      },
      href: "/skills",
      suggestedPrompt: "What quick lesson can I do today to keep my streak?",
    });
  }

  return {
    recommendations: recommendations.slice(0, 4),
    evidenceSummary: {
      activePlansCount: activePlans.length,
      upcomingPlansCount: upcomingPlans.length,
      incompleteMilestonesCount: dashboard?.plansSummary?.incompleteMilestonesCount || 0,
      completedLessonsCount: dashboard?.skillsSummary?.completedLessonsCount || 0,
      currentStreak: dashboard?.streak?.currentStreak || 0,
    },
  };
}

module.exports = {
  generateRecommendations,
};
