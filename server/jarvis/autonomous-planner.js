/**
 * JARVIS Autonomous Planning Engine
 *
 * Detects whether user input represents a:
 *   - project objective ("I want to launch my website before January 15")
 *   - task ("I need to submit the slide deck tomorrow")
 *   - commitment ("I promised Alex I'd send the report by Friday")
 *   - conversation ("What is spaced repetition?")
 *
 * Provides deterministic date extraction, conflict detection, realistic
 * milestone/task decomposition with dependencies & estimated durations, and
 * continuous deadline-change adaptation.
 */

const { clipInline } = require("../workspace/common");

const MONTH_MAP = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
  apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
  aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9,
  nov: 10, november: 10, dec: 11, december: 11,
};

function toDateStr(d) {
  return d.toISOString().slice(0, 10);
}

/**
 * Extracts a target ISO date (YYYY-MM-DD) from natural text when unambiguous.
 */
function extractTargetDate(text = "", nowDate = new Date()) {
  const s = String(text || "");

  // 1. Explicit ISO YYYY-MM-DD
  const isoMatch = s.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  // 2. Month Name + Day (e.g. "January 15", "Jan 15, 2027")
  const mdMatch = s.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/i
  );
  if (mdMatch) {
    const monthIdx = MONTH_MAP[mdMatch[1].toLowerCase()];
    const day = Number(mdMatch[2]);
    let year = mdMatch[3] ? Number(mdMatch[3]) : nowDate.getUTCFullYear();
    const candidate = new Date(Date.UTC(year, monthIdx, day));
    if (!mdMatch[3] && candidate.getTime() < nowDate.getTime() - 86400_000) {
      candidate.setUTCFullYear(year + 1);
    }
    if (Number.isFinite(candidate.getTime())) return toDateStr(candidate);
  }

  // 3. Relative keywords: today, tomorrow, in N days/weeks
  if (/\btoday\b/i.test(s)) return toDateStr(nowDate);
  if (/\btomorrow\b/i.test(s)) return toDateStr(new Date(nowDate.getTime() + 86400_000));
  const relMatch = s.match(/\bin\s+(\d{1,3})\s+(day|days|week|weeks)\b/i);
  if (relMatch) {
    const n = Number(relMatch[1]);
    const mult = /week/i.test(relMatch[2]) ? 7 : 1;
    return toDateStr(new Date(nowDate.getTime() + n * mult * 86400_000));
  }

  return null;
}

/**
 * Classifies whether a message is a project objective, single task, commitment, or conversation.
 */
function classifyWorkIntent(text = "", nowDate = new Date()) {
  const clean = String(text || "").trim();
  const lower = clean.toLowerCase();
  const targetDate = extractTargetDate(clean, nowDate);

  if (/\b(promised|committed|told\s+\w+\s+i'?d|owe\s+\w+|waiting\s+on|follow\s+up\s+with)\b/i.test(lower)) {
    return { kind: "commitment", targetDate, confidence: 0.9, needsClarification: !targetDate };
  }
  if (/\b(i want to (?:launch|build|create|ship|complete|prepare for)|launch my|build a|plan my)\b/i.test(lower)) {
    return { kind: "project", targetDate, confidence: 0.88, needsClarification: false };
  }
  if (/\b(deadline|due\s+(?:by|on)|need to\s+(?:finish|submit|send|fix|write)|remind me to|by\s+(?:tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2}))\b/i.test(lower)) {
    return { kind: "task", targetDate, confidence: 0.84, needsClarification: false };
  }
  return { kind: "conversation", targetDate, confidence: 0.8, needsClarification: false };
}

/**
 * Generates a realistic milestone & task breakdown with dependencies and durations.
 */
function buildStructuredPlanDraft({ objective, targetDate = null, nowDate = new Date() } = {}) {
  const cleanObj = clipInline(objective || "New Objective", 160);
  const startMs = nowDate.getTime();
  const endMs = targetDate ? Date.parse(`${targetDate}T12:00:00Z`) : startMs + 28 * 86400_000;
  const totalDays = Math.max(4, Math.round((endMs - startMs) / 86400_000));

  const stages = [
    { key: "scope", title: "Define scope & success criteria", pct: 0.15, estHours: 2, dependsOn: [] },
    { key: "design", title: "Plan structure, milestones & resources", pct: 0.3, estHours: 3, dependsOn: ["scope"] },
    { key: "build", title: "Execute core deliverables", pct: 0.72, estHours: 10, dependsOn: ["design"] },
    { key: "review", title: "Review, test & fix blockers", pct: 0.9, estHours: 4, dependsOn: ["build"] },
    { key: "launch", title: "Final delivery & post-launch check", pct: 1.0, estHours: 2, dependsOn: ["review"] },
  ];

  const milestones = stages.map((st, idx) => {
    const dueMs = startMs + Math.max(1, Math.round(totalDays * st.pct)) * 86400_000;
    return {
      id: `ms_${idx + 1}_${st.key}`,
      title: st.title,
      dueDate: toDateStr(new Date(dueMs)),
      estimatedHours: st.estHours,
      dependsOn: st.dependsOn.map((depKey) => {
        const depIdx = stages.findIndex((x) => x.key === depKey);
        return `ms_${depIdx + 1}_${depKey}`;
      }),
      status: "pending",
    };
  });

  const totalEstimatedHours = stages.reduce((sum, s) => sum + s.estHours, 0);
  const dailyHoursRequired = Number((totalEstimatedHours / totalDays).toFixed(2));
  const workloadWarning =
    dailyHoursRequired > 4
      ? `Tight timeline: requires ~${dailyHoursRequired} hrs/day over ${totalDays} days. Consider narrowing scope or moving the deadline.`
      : null;

  return {
    title: cleanObj,
    targetDate: targetDate || toDateStr(new Date(endMs)),
    totalDays,
    totalEstimatedHours,
    dailyHoursRequired,
    workloadWarning,
    milestones,
    essentialQuestions: targetDate
      ? []
      : ["What target date would you like to aim for?"],
  };
}

/**
 * Detects date/time conflicts between commitments, deadlines, and optional calendar events.
 */
function detectScheduleConflicts({ deadlines = [], commitments = [], calendarEvents = [] } = {}) {
  const conflicts = [];
  const byDate = new Map();

  const register = (item) => {
    if (!item.date) return;
    const key = String(item.date).slice(0, 10);
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(item);
  };

  for (const d of deadlines) {
    register({ kind: "deadline", title: d.title || d.planTitle, date: d.dueDate || d.targetDate });
  }
  for (const c of commitments) {
    if (c.status === "completed") continue;
    register({ kind: "commitment", title: c.title, date: c.dueAt });
  }
  for (const ev of calendarEvents) {
    register({ kind: "calendar", title: ev.summary || ev.title, date: ev.start });
  }

  for (const [date, items] of byDate.entries()) {
    if (items.length < 2) continue;
    const hasDeadlineOrCommitment = items.some((i) => i.kind === "deadline" || i.kind === "commitment");
    if (hasDeadlineOrCommitment) {
      conflicts.push({
        date,
        items,
        reason: `${items.length} items overlap on ${date}: ${items.map((i) => i.title).join(", ")}`,
      });
    }
  }

  return conflicts;
}

/**
 * Recalculates incomplete milestone due dates proportionally when a target deadline changes.
 */
function adaptMilestonesToNewDeadline(milestones = [], newTargetDate, nowDate = new Date()) {
  const startMs = nowDate.getTime();
  const endMs = Date.parse(`${newTargetDate}T12:00:00Z`);
  if (!Number.isFinite(endMs)) return milestones;
  const totalDays = Math.max(1, Math.round((endMs - startMs) / 86400_000));

  const pending = milestones.filter((m) => m.status !== "completed");
  if (!pending.length) return milestones;

  let pIdx = 0;
  return milestones.map((m) => {
    if (m.status === "completed") return m;
    pIdx += 1;
    const offsetDays = Math.max(1, Math.round((totalDays * pIdx) / pending.length));
    return {
      ...m,
      dueDate: toDateStr(new Date(startMs + offsetDays * 86400_000)),
    };
  });
}

module.exports = {
  extractTargetDate,
  classifyWorkIntent,
  buildStructuredPlanDraft,
  detectScheduleConflicts,
  adaptMilestonesToNewDeadline,
};
