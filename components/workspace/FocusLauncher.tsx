"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import type {
  PlanningProject,
  ResearchProject,
  SkillStudioRecord,
  WorkspaceChat,
} from "@/lib/workspace/types";

type DurationOption = 10 | 25 | 60;
type EnergyOption = "quick" | "deep" | "practice";

interface FocusRecommendation {
  id: string;
  badge: string;
  title: string;
  reason: string;
  duration: string;
  ctaLabel: string;
  href: string;
}

interface FocusLauncherProps {
  recentPlans: PlanningProject[];
  recentResearch: ResearchProject[];
  recentChats: WorkspaceChat[];
  recentStudios?: SkillStudioRecord[];
  streak?: {
    currentStreak: number;
    todayCompleted: boolean;
  };
  crucibleStats?: {
    highestScore: number | null;
    completedCount: number;
  };
}

export function FocusLauncher({
  recentPlans,
  recentResearch,
  recentChats,
  recentStudios = [],
  streak,
  crucibleStats,
}: FocusLauncherProps) {
  const [duration, setDuration] = useState<DurationOption>(25);
  const [energy, setEnergy] = useState<EnergyOption>("quick");
  const [altIndex, setAltIndex] = useState(0);
  const [teachOpen, setTeachOpen] = useState(false);
  const [teachTopic, setTeachTopic] = useState("");
  const [teachExplanation, setTeachExplanation] = useState("");
  const [scenarioOpen, setScenarioOpen] = useState(false);
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [confidence, setConfidence] = useState<20 | 50 | 80 | 100>(50);
  const [winBanner, setWinBanner] = useState<string | null>(null);
  const [bigDayOpen, setBigDayOpen] = useState(false);
  const [bigDayName, setBigDayName] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return window.localStorage.getItem("la_big_day_name") || "";
    } catch {
      return "";
    }
  });
  const [bigDayDate, setBigDayDate] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return window.localStorage.getItem("la_big_day_date") || "";
    } catch {
      return "";
    }
  });

  const daysUntilBigDay = useMemo(() => {
    if (!bigDayDate) return null;
    const target = new Date(`${bigDayDate}T23:59:59`).getTime();
    if (Number.isNaN(target)) return null;
    return Math.ceil((target - Date.now()) / 86400000);
  }, [bigDayDate]);

  const stalledPlan = useMemo(
    () => recentPlans.find((p) => p.progressPct < 25) || null,
    [recentPlans]
  );

  const decayingStudio = useMemo(() => {
    const fourteenDaysMs = 14 * 86400000;
    return (
      recentStudios.find((s) => {
        if (s.masteryPct >= 85) return false;
        if (!s.updatedAt) return true;
        return Date.now() - new Date(s.updatedAt).getTime() >= fourteenDaysMs;
      }) || null
    );
  }, [recentStudios]);

  const SCENARIO_CARDS = [
    {
      tag: "Backend · SQL",
      prompt: "A user-feed query suddenly takes 4.2s on 2M rows after a feature launch. What is the first thing you check and how do you fix it without downtime?",
    },
    {
      tag: "Frontend · React",
      prompt: "Typing inside a single search input lags the entire dashboard page. How do you isolate the cause and fix it cleanly?",
    },
    {
      tag: "System Design",
      prompt: "Your webhook handler occasionally gets called twice by a payment provider, double-charging credits. How do you make it 100% safe?",
    },
    {
      tag: "Product · Strategy",
      prompt: "Signups doubled this week, but 7-day retention dropped from 40% to 18%. What 3 questions do you investigate before building anything new?",
    },
  ];

  const memoryLink = useMemo(() => {
    const stopWords = new Set(["the", "and", "for", "with", "that", "this", "from", "your", "into", "about", "what", "how", "why", "plan", "chat", "new", "study", "build", "project", "learning", "guide", "help"]);
    const extractWords = (text: string) =>
      Array.from(
        new Set(
          String(text || "")
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, " ")
            .split(/\s+/)
            .filter((w) => w.length >= 4 && !stopWords.has(w))
        )
      );

    for (const chat of recentChats.slice(0, 6)) {
      const cWords = extractWords(chat.title);
      for (const plan of recentPlans.slice(0, 6)) {
        const match = cWords.find((w) => extractWords(plan.name).includes(w));
        if (match) {
          return {
            keyword: match,
            leftLabel: `Chat: ${chat.title}`,
            rightLabel: `Plan: ${plan.name}`,
            href: `/planning/${plan.id}`,
          };
        }
      }
      for (const res of recentResearch.slice(0, 6)) {
        const match = cWords.find((w) => extractWords(res.name).includes(w));
        if (match) {
          return {
            keyword: match,
            leftLabel: `Chat: ${chat.title}`,
            rightLabel: `Research: ${res.name}`,
            href: `/research/${res.id}`,
          };
        }
      }
    }
    return null;
  }, [recentChats, recentPlans, recentResearch]);

  const recommendations = useMemo<FocusRecommendation[]>(() => {
    const items: FocusRecommendation[] = [];
    const unfinishedPlan = recentPlans
      .slice()
      .sort((a, b) => a.progressPct - b.progressPct)[0];
    const activeStudio = recentStudios
      .slice()
      .sort((a, b) => a.masteryPct - b.masteryPct)[0];
    const activeResearch = recentResearch[0];
    const recentChat = recentChats[0];

    // Highest priority: protect streak if today isn't completed yet
    if (streak && !streak.todayCompleted) {
      if (duration === 10 || energy === "quick") {
        items.push({
          id: "protect-streak-chat",
          badge: streak.currentStreak > 0 ? `Keep ${streak.currentStreak}d Streak` : "Daily Win",
          title: unfinishedPlan
            ? `Finish 1 tiny step in "${unfinishedPlan.name}"`
            : "Run a 5-minute concept drill in AI Chat",
          reason:
            streak.currentStreak > 0
              ? "Complete one qualifying action today so your streak stays alive."
              : "Start your learning streak today with one fast, zero-friction win.",
          duration: "10 min",
          ctaLabel: "Launch 10m Win →",
          href: unfinishedPlan
            ? `/planning/${unfinishedPlan.id}`
            : `/chat?prompt=${encodeURIComponent(
                "Give me one 5-minute high-leverage concept check to build momentum today."
              )}`,
        });
      }
    }

    // Practice & Speak energy or high-leverage Crucible drill
    if (energy === "practice" || duration === 10 || !crucibleStats?.completedCount) {
      items.push({
        id: "crucible-sprint",
        badge: "High Leverage · Speak",
        title:
          crucibleStats?.highestScore && crucibleStats.highestScore < 85
            ? "Beat your best Live Practice score"
            : "Rehearse a 10-minute Live Interview or Pitch",
        reason:
          "Active speaking under pressure builds confidence 3× faster than passive reading.",
        duration: duration === 10 ? "10 min" : "15–20 min",
        ctaLabel: "Start Live Practice →",
        href: "/crucible?category=job_interview",
      });
    }

    // Deep Focus on unfinished Plan
    if (unfinishedPlan && (energy === "deep" || duration >= 25)) {
      items.push({
        id: `plan-${unfinishedPlan.id}`,
        badge: `${unfinishedPlan.progressPct}% Complete`,
        title: `Push "${unfinishedPlan.name}" forward`,
        reason: "Your lowest-completion active plan gives the biggest momentum boost right now.",
        duration: `${duration} min`,
        ctaLabel: "Open Plan →",
        href: `/planning/${unfinishedPlan.id}`,
      });
    }

    // Deep Focus on Skill Studio
    if (activeStudio && (energy === "deep" || duration >= 25)) {
      items.push({
        id: `studio-${activeStudio.id}`,
        badge: `Skill Studio · ${activeStudio.masteryPct}%`,
        title: `Practice ${activeStudio.skillName}`,
        reason: "Hands-on repetition turns theory into verified Proof-of-Work.",
        duration: `${duration} min`,
        ctaLabel: "Resume Studio →",
        href: activeStudio.chatId ? `/chat?id=${activeStudio.chatId}` : "/skills/studio",
      });
    }

    // Deep Research synthesis
    if (activeResearch && (energy === "deep" || duration === 60)) {
      items.push({
        id: `research-${activeResearch.id}`,
        badge: "Deep Research",
        title: `Synthesize "${activeResearch.name}"`,
        reason: "Turn your saved sources into a clear decision note or Mental Model.",
        duration: `${duration} min`,
        ctaLabel: "Open Research →",
        href: `/research/${activeResearch.id}`,
      });
    }

    // Mental Model quick visual check
    if (energy === "quick" || energy === "deep") {
      items.push({
        id: "mental-model-build",
        badge: "Visual Clarity",
        title: "Turn a complex topic into a Mental Model",
        reason: "Mapping cause-and-effect prevents rereading and surfaces blind spots fast.",
        duration: `${Math.min(duration, 25)} min`,
        ctaLabel: "Open Mental Model →",
        href: "/mental-model",
      });
    }

    // Continue most recent chat
    if (recentChat) {
      items.push({
        id: `chat-${recentChat.id}`,
        badge: "Resume Context",
        title: `Pick up "${recentChat.title}"`,
        reason: "Zero cold-start cost — your context and thread history are already loaded.",
        duration: `${duration} min`,
        ctaLabel: "Resume Chat →",
        href: `/chat?id=${recentChat.id}`,
      });
    }

    // Always provide a universal fallback
    if (items.length === 0) {
      items.push({
        id: "universal-start",
        badge: "Fresh Start",
        title: "Build a focused 25-minute roadmap in AI Chat",
        reason: "Tell AI your goal and get one concrete next step without decision fatigue.",
        duration: `${duration} min`,
        ctaLabel: "Start Now →",
        href: `/chat?prompt=${encodeURIComponent(
          `I have ${duration} minutes right now. Help me pick and finish one concrete high-leverage task.`
        )}`,
      });
    }

    return items;
  }, [recentPlans, recentResearch, recentChats, recentStudios, streak, crucibleStats, duration, energy]);

  const current = recommendations[altIndex % recommendations.length];

  return (
    <section
      className="ws-panel la-bento-card"
      aria-label="What should I do right now focus launcher"
      style={{
        marginBottom: 16,
        background:
          "linear-gradient(135deg, rgba(59,130,246,0.09), rgba(16,185,129,0.05), transparent)",
        borderColor: "rgba(59,130,246,0.28)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 12,
        }}
      >
        <div>
          <h2 className="la-card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span>⚡ What should I do right now?</span>
          </h2>
          <p className="la-card-caption">
            Pick your time &amp; energy — we’ll launch the single highest-leverage next step.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <div className="la-seg-group" role="group" aria-label="Available time">
            {([10, 25, 60] as DurationOption[]).map((mins) => (
              <button
                key={mins}
                type="button"
                className={`la-seg-btn ${duration === mins ? "is-active" : ""}`}
                onClick={() => {
                  setDuration(mins);
                  setAltIndex(0);
                }}
              >
                {mins}m
              </button>
            ))}
          </div>

          <div className="la-seg-group" role="group" aria-label="Current energy">
            {(
              [
                { id: "quick", label: "Quick Win" },
                { id: "deep", label: "Deep" },
                { id: "practice", label: "Speak" },
              ] as { id: EnergyOption; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`la-seg-btn ${energy === opt.id ? "is-active" : ""}`}
                onClick={() => {
                  setEnergy(opt.id);
                  setAltIndex(0);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
          padding: "14px 16px",
          borderRadius: 14,
          background: "var(--bg-elevated, rgba(255,255,255,0.04))",
          border: "1px solid var(--border, rgba(255,255,255,0.09))",
        }}
      >
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
            <span className="ws-pill ws-pill-accent">{current.badge}</span>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>~{current.duration}</span>
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 3 }}>
            {energy === "quick" ? `Shrunk for quick energy: ${current.title}` : current.title}
          </div>
          <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{current.reason}</div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {recommendations.length > 1 ? (
            <button
              type="button"
              className="ws-btn ws-btn-sm ws-btn-ghost"
              onClick={() => setAltIndex((i) => i + 1)}
            >
              Shuffle
            </button>
          ) : null}
          <Link
            href={current.href}
            className="ws-btn ws-btn-primary ws-btn-sm"
            onClick={() => setWinBanner("Momentum logged — you just beat most people who never start!")}
          >
            {current.ctaLabel}
          </Link>
        </div>
      </div>

      {winBanner ? (
        <div
          style={{
            marginTop: 8,
            padding: "8px 12px",
            borderRadius: 10,
            fontSize: 12.5,
            fontWeight: 600,
            color: "#34d399",
            background: "rgba(16,185,129,0.12)",
            border: "1px solid rgba(16,185,129,0.3)",
          }}
        >
          ✓ {winBanner}
        </div>
      ) : null}

      {stalledPlan ? (
        <div
          style={{
            marginTop: 8,
            padding: "8px 12px",
            borderRadius: 10,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
            fontSize: 12.5,
            background: "rgba(245,158,11,0.08)",
            border: "1px solid rgba(245,158,11,0.28)",
          }}
        >
          <span>
            <strong>Quit or Pivot?</strong> &ldquo;{stalledPlan.name}&rdquo; is at {stalledPlan.progressPct}% — reality-check the timeline or shrink it.
          </span>
          <Link
            href={`/chat?prompt=${encodeURIComponent(
              `Help me reality-check my plan "${stalledPlan.name}" (${stalledPlan.progressPct}% done). Should I kill it, shrink it to 2 core tasks, or double down? Give me a blunt, honest recommendation.`
            )}`}
            style={{ color: "#fbbf24", fontWeight: 700, textDecoration: "none" }}
          >
            Audit Plan →
          </Link>
        </div>
      ) : null}

      {decayingStudio ? (
        <div
          style={{
            marginTop: 8,
            padding: "8px 12px",
            borderRadius: 10,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
            fontSize: 12.5,
            background: "rgba(59,130,246,0.08)",
            border: "1px solid rgba(59,130,246,0.25)",
          }}
        >
          <span>
            <strong>Skill Decay Check:</strong> You haven&apos;t refreshed <strong>{decayingStudio.skillName}</strong> ({decayingStudio.masteryPct}%) recently.
          </span>
          <Link
            href={`/chat?prompt=${encodeURIComponent(
              `Give me a fast 3-minute active-recall refresher quiz on "${decayingStudio.skillName}" so I don't forget it.`
            )}`}
            style={{ color: "#60a5fa", fontWeight: 700, textDecoration: "none" }}
          >
            3m Refresher →
          </Link>
        </div>
      ) : null}

      {/* Bottom strip: Memory Radar (auto-linker) + 60s Teach-It-Back (Feynman Check) */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          marginTop: 10,
          fontSize: 12.5,
          color: "var(--text-secondary)",
        }}
      >
        <div>
          {memoryLink ? (
            <Link
              href={memoryLink.href}
              style={{ color: "inherit", textDecoration: "none" }}
            >
              <span className="ws-pill" style={{ marginRight: 6 }}>Memory Radar</span>
              <span>
                <strong>{memoryLink.leftLabel}</strong> connects to{" "}
                <strong>{memoryLink.rightLabel}</strong> ({memoryLink.keyword}) →
              </span>
            </Link>
          ) : (
            <span>
              <span className="ws-pill" style={{ marginRight: 6 }}>Memory Radar</span>
              Cross-workspace links appear automatically as you build plans, chats &amp; research.
            </span>
          )}
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className="ws-btn ws-btn-sm ws-btn-ghost"
            onClick={() => setBigDayOpen((v) => !v)}
          >
            {bigDayName && daysUntilBigDay !== null && daysUntilBigDay >= 0
              ? `📅 ${bigDayName}: ${daysUntilBigDay}d`
              : "Set Big Day"}
          </button>
          <button
            type="button"
            className="ws-btn ws-btn-sm ws-btn-ghost"
            onClick={() => setScenarioOpen((v) => !v)}
          >
            {scenarioOpen ? "Hide Scenario Card" : "Scenario Flashcard"}
          </button>
          <button
            type="button"
            className="ws-btn ws-btn-sm ws-btn-ghost"
            onClick={() => setTeachOpen((v) => !v)}
          >
            {teachOpen ? "Hide Teach-It-Back" : "60s Teach-It-Back Check"}
          </button>
        </div>
      </div>

      {scenarioOpen ? (
        <div
          style={{
            marginTop: 10,
            padding: 12,
            borderRadius: 12,
            background: "var(--bg-elevated, rgba(255,255,255,0.04))",
            border: "1px solid var(--border, rgba(255,255,255,0.09))",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className="ws-pill ws-pill-accent">{SCENARIO_CARDS[scenarioIdx % SCENARIO_CARDS.length].tag}</span>
            <button
              type="button"
              className="ws-btn ws-btn-sm ws-btn-ghost"
              onClick={() => setScenarioIdx((i) => i + 1)}
            >
              Next Card
            </button>
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.5 }}>
            {SCENARIO_CARDS[scenarioIdx % SCENARIO_CARDS.length].prompt}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap", fontSize: 11.5 }}>
              <span style={{ color: "var(--text-muted)", marginRight: 2 }}>Confidence:</span>
              {([20, 50, 80, 100] as const).map((pct) => (
                <button
                  key={pct}
                  type="button"
                  className={`la-seg-btn ${confidence === pct ? "is-active" : ""}`}
                  style={{ padding: "2px 7px", fontSize: 11 }}
                  onClick={() => setConfidence(pct)}
                >
                  {pct}%
                </button>
              ))}
            </div>
            <Link
              href={`/chat?prompt=${encodeURIComponent(
                `Let's practice this real-world scenario flashcard. Before answering, note my pre-answer confidence is ${confidence}%. Wait for my response, then grade my reasoning, edge cases, and tell me if I was overconfident, underconfident, or well-calibrated.\n\nScenario: ${SCENARIO_CARDS[scenarioIdx % SCENARIO_CARDS.length].prompt}`
              )}`}
              className="ws-btn ws-btn-primary ws-btn-sm"
            >
              Test My Answer in Chat →
            </Link>
          </div>
        </div>
      ) : null}

      {bigDayOpen || (daysUntilBigDay !== null && daysUntilBigDay >= 0 && daysUntilBigDay <= 3) ? (
        <div
          style={{
            marginTop: 10,
            padding: 12,
            borderRadius: 12,
            background: "rgba(59,130,246,0.08)",
            border: "1px solid rgba(59,130,246,0.28)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 13 }}>
              {daysUntilBigDay !== null && daysUntilBigDay >= 0 && daysUntilBigDay <= 3
                ? `Readiness Taper: ${bigDayName || "Your Big Day"} is in ${daysUntilBigDay} day${daysUntilBigDay === 1 ? "" : "s"}`
                : "Silent Readiness Check — Set Your Big Day"}
            </strong>
            {bigDayDate ? (
              <button
                type="button"
                className="ws-btn ws-btn-sm ws-btn-ghost"
                onClick={() => {
                  setBigDayName("");
                  setBigDayDate("");
                  try {
                    window.localStorage.removeItem("la_big_day_name");
                    window.localStorage.removeItem("la_big_day_date");
                  } catch {}
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
          {bigDayOpen ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                type="text"
                className="ws-input"
                style={{ flex: "1 1 180px" }}
                placeholder="Event (e.g. Backend Interview, Final Exam, Investor Pitch)"
                value={bigDayName}
                onChange={(e) => {
                  setBigDayName(e.target.value);
                  try {
                    window.localStorage.setItem("la_big_day_name", e.target.value);
                  } catch {}
                }}
              />
              <input
                type="date"
                className="ws-input"
                style={{ flex: "0 0 160px" }}
                value={bigDayDate}
                onChange={(e) => {
                  setBigDayDate(e.target.value);
                  try {
                    window.localStorage.setItem("la_big_day_date", e.target.value);
                  } catch {}
                }}
              />
            </div>
          ) : null}
          {daysUntilBigDay !== null && daysUntilBigDay >= 0 && daysUntilBigDay <= 3 ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link href="/crucible" className="ws-btn ws-btn-sm ws-btn-primary">
                1. Mock Round
              </Link>
              <Link
                href={`/chat?prompt=${encodeURIComponent(
                  `My big day "${bigDayName || "upcoming event"}" is in ${daysUntilBigDay} days. Give me ONE calm, high-yield weak-spot review drill and 3 reassuring reminders so I don't over-cram.`
                )}`}
                className="ws-btn ws-btn-sm"
              >
                2. Weak-Spot Review
              </Link>
              <Link href="/profile" className="ws-btn ws-btn-sm">
                3. Confidence Recap
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}

      {teachOpen ? (
        <div
          style={{
            marginTop: 10,
            padding: 12,
            borderRadius: 12,
            background: "var(--bg-elevated, rgba(255,255,255,0.04))",
            border: "1px solid var(--border, rgba(255,255,255,0.09))",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>
            Feynman Check: explain a concept in plain words — AI will grade clarity, logic gaps, and ask 1 follow-up.
          </div>
          <input
            type="text"
            className="ws-input"
            placeholder="Topic (e.g. Database Indexing, CAP Theorem, Recursion)"
            value={teachTopic}
            onChange={(e) => setTeachTopic(e.target.value)}
          />
          <textarea
            className="ws-input"
            rows={2}
            placeholder="Explain it here in 2–4 sentences as if teaching a friend..."
            value={teachExplanation}
            onChange={(e) => setTeachExplanation(e.target.value)}
          />
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Link
              href={`/chat?prompt=${encodeURIComponent(
                `Grade my Feynman "Teach It Back" explanation on "${teachTopic.trim() || "this topic"}". Point out logic gaps, hand-waving, or missing edge cases, give a clarity score /10, and ask me 1 sharp follow-up question.\n\nMy explanation:\n${teachExplanation.trim() || "(I am ready — ask me to explain it step by step.)"}`
              )}`}
              className="ws-btn ws-btn-primary ws-btn-sm"
            >
              Grade My Explanation →
            </Link>
          </div>
        </div>
      ) : null}
    </section>
  );
}
