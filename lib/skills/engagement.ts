"use client";

export interface SkillMomentumState {
  xp: number;
  dailyCompleted: number;
  dailyGoal: number;
  streakDays: number;
  comboCount: number;
  lastActiveDate: string | null;
  completedIds: string[];
  labIdsCompleted: string[];
}

export interface BuilderRankInfo {
  level: number;
  title: string;
  currentLevelXp: number;
  nextLevelXp: number;
  xpToNext: number;
  pctToNext: number;
}

const STORAGE_KEY = "la_skills_momentum_v1";
export const MOMENTUM_EVENT = "la-skills-momentum-updated";

const RANK_TITLES = [
  "Explorer",
  "Apprentice",
  "Maker",
  "Builder",
  "Craftsman",
  "Architect",
  "Virtuoso",
  "Master",
];

function todayStr(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function yesterdayStr(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(Date.now() - 86400e3));
  } catch {
    return new Date(Date.now() - 86400e3).toISOString().slice(0, 10);
  }
}

export function getDefaultMomentum(): SkillMomentumState {
  return {
    xp: 0,
    dailyCompleted: 0,
    dailyGoal: 3,
    streakDays: 0,
    comboCount: 0,
    lastActiveDate: null,
    completedIds: [],
    labIdsCompleted: [],
  };
}

export function loadLocalMomentum(): SkillMomentumState {
  if (typeof window === "undefined") return getDefaultMomentum();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultMomentum();
    const parsed = JSON.parse(raw) as Partial<SkillMomentumState>;
    const today = todayStr();
    const yest = yesterdayStr();
    const sameDay = parsed.lastActiveDate === today;
    const activeStreak =
      sameDay || parsed.lastActiveDate === yest ? Number(parsed.streakDays) || 0 : 0;

    return {
      xp: Math.max(0, Number(parsed.xp) || 0),
      dailyCompleted: sameDay ? Math.max(0, Number(parsed.dailyCompleted) || 0) : 0,
      dailyGoal: 3,
      streakDays: activeStreak,
      comboCount: sameDay ? Math.max(0, Number(parsed.comboCount) || 0) : 0,
      lastActiveDate: parsed.lastActiveDate || null,
      completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
      labIdsCompleted: Array.isArray(parsed.labIdsCompleted) ? parsed.labIdsCompleted : [],
    };
  } catch {
    return getDefaultMomentum();
  }
}

function saveLocalMomentum(state: SkillMomentumState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(MOMENTUM_EVENT, { detail: state }));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

/**
 * Records a completed lesson, coding quest, or interactive domain lab win.
 * Combines Goal Gradient + Variable Streak Feedback locally for zero-latency reinforcement.
 */
export function recordMomentumWin(opts: {
  id: string;
  kind: "lesson" | "quest" | "lab";
  xpReward?: number;
}): {
  state: SkillMomentumState;
  isFirstTime: boolean;
  xpAwarded: number;
  comboNow: number;
  leveledUp: boolean;
  newLevel: number;
} {
  const prev = loadLocalMomentum();
  const prevRank = computeBuilderRank(prev.xp);
  const today = todayStr();
  const yest = yesterdayStr();

  const already =
    opts.kind === "lab"
      ? prev.labIdsCompleted.includes(opts.id)
      : prev.completedIds.includes(opts.id);

  const baseXp = opts.xpReward ?? (opts.kind === "lesson" ? 25 : 15);
  const comboNow = prev.comboCount + 1;
  // Variable positive bonus on streaks >= 2 to reinforce sustained flow
  const bonusXp = !already && comboNow >= 2 ? Math.min(15, comboNow * 5) : 0;
  const xpAwarded = already ? 0 : baseXp + bonusXp;

  let streakDays = prev.streakDays;
  if (prev.lastActiveDate !== today) {
    streakDays = prev.lastActiveDate === yest ? prev.streakDays + 1 : 1;
  } else if (streakDays === 0) {
    streakDays = 1;
  }

  const next: SkillMomentumState = {
    xp: prev.xp + xpAwarded,
    dailyCompleted: prev.dailyCompleted + (already ? 0 : 1),
    dailyGoal: 3,
    streakDays,
    comboCount: comboNow,
    lastActiveDate: today,
    completedIds:
      opts.kind !== "lab" && !prev.completedIds.includes(opts.id)
        ? [...prev.completedIds, opts.id].slice(-500)
        : prev.completedIds,
    labIdsCompleted:
      opts.kind === "lab" && !prev.labIdsCompleted.includes(opts.id)
        ? [...prev.labIdsCompleted, opts.id].slice(-100)
        : prev.labIdsCompleted,
  };

  saveLocalMomentum(next);
  const nextRank = computeBuilderRank(next.xp);

  return {
    state: next,
    isFirstTime: !already,
    xpAwarded,
    comboNow,
    leveledUp: nextRank.level > prevRank.level,
    newLevel: nextRank.level,
  };
}

/**
 * Progressive level curve: 100 XP per level early for fast initial wins (Goal Gradient).
 */
export function computeBuilderRank(totalXp: number): BuilderRankInfo {
  const cleanXp = Math.max(0, Math.floor(totalXp));
  const step = 100;
  const level = Math.floor(cleanXp / step) + 1;
  const currentLevelXp = (level - 1) * step;
  const nextLevelXp = level * step;
  const xpIntoLevel = cleanXp - currentLevelXp;
  const xpToNext = nextLevelXp - cleanXp;
  const pctToNext = Math.min(100, Math.round((xpIntoLevel / step) * 100));
  const title = RANK_TITLES[Math.min(level - 1, RANK_TITLES.length - 1)];

  return {
    level,
    title,
    currentLevelXp,
    nextLevelXp,
    xpToNext,
    pctToNext,
  };
}
