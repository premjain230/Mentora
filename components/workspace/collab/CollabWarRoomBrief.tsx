"use client";

import React, { useMemo, useState } from "react";
import type { CollabOverviewPayload, CollabSection } from "./types";

interface CollabWarRoomBriefProps {
  overview: CollabOverviewPayload;
  onNavigate: (section: CollabSection) => void;
}

export function CollabWarRoomBrief({ overview, onNavigate }: CollabWarRoomBriefProps) {
  const [copied, setCopied] = useState(false);
  const [copiedDelta, setCopiedDelta] = useState(false);
  const [copiedDecision, setCopiedDecision] = useState(false);
  const [copiedMentor, setCopiedMentor] = useState(false);
  const [focusSeconds, setFocusSeconds] = useState<number | null>(null);
  const [pulse, setPulse] = useState<"on_track" | "slow" | "blocked">(() => {
    if (typeof window === "undefined") return "on_track";
    try {
      const saved = window.localStorage.getItem(`la_pulse_${overview.workspace.id}`);
      if (saved === "slow" || saved === "blocked") return saved;
    } catch {}
    return "on_track";
  });

  React.useEffect(() => {
    if (focusSeconds === null || focusSeconds <= 0) return;
    const t = setInterval(() => {
      setFocusSeconds((s) => (s !== null && s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [focusSeconds]);

  const brief = useMemo(() => {
    const openTasks: Array<{ title: string; source: string; assignee: string; deadline?: string }> = [];
    let totalTasks = 0;
    let doneTasks = 0;

    for (const proj of overview.projects) {
      for (const task of proj.tasks || []) {
        totalTasks += 1;
        if (task.done) doneTasks += 1;
        else {
          openTasks.push({
            title: task.title,
            source: proj.title,
            assignee: task.assigneeName || "Unassigned",
            deadline: task.deadline || proj.deadline || undefined,
          });
        }
      }
    }

    const openMilestones: Array<{ title: string; plan: string }> = [];
    for (const plan of overview.plans) {
      for (const ms of plan.milestones || []) {
        totalTasks += 1;
        if (ms.done) doneTasks += 1;
        else {
          openMilestones.push({ title: ms.title, plan: plan.title });
        }
      }
    }

    const openQuestions = overview.research
      .filter((r) => !r.findings?.length || !r.summary)
      .map((r) => ({ id: r.id, question: r.query || r.title, title: r.title }));

    const completionPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

    return {
      openTasks: openTasks.slice(0, 6),
      openMilestones: openMilestones.slice(0, 4),
      openQuestions: openQuestions.slice(0, 4),
      totalTasks,
      doneTasks,
      completionPct,
    };
  }, [overview]);

  const buildDecisionDoc = () => {
    const lines: string[] = [
      `# ${overview.workspace.name} — War Room Decision Brief`,
      `Members: ${overview.members.map((m) => m.displayName).join(", ") || "—"}`,
      `Progress: ${brief.doneTasks}/${brief.totalTasks} items done (${brief.completionPct}%)`,
      "",
      "## Open Action Items",
    ];

    if (brief.openTasks.length === 0 && brief.openMilestones.length === 0) {
      lines.push("- No open tasks or milestones.");
    } else {
      for (const t of brief.openTasks) {
        lines.push(`- [ ] ${t.title} (${t.source}) — ${t.assignee}${t.deadline ? ` · due ${t.deadline}` : ""}`);
      }
      for (const ms of brief.openMilestones) {
        lines.push(`- [ ] Milestone: ${ms.title} (${ms.plan})`);
      }
    }

    lines.push("", "## Open Research Questions");
    if (brief.openQuestions.length === 0) {
      lines.push("- All active research threads have findings recorded.");
    } else {
      for (const q of brief.openQuestions) {
        lines.push(`- ? ${q.question}`);
      }
    }

    if (overview.library.length > 0) {
      lines.push("", "## Shared References");
      for (const item of overview.library.slice(0, 5)) {
        lines.push(`- ${item.title}${item.url ? ` (${item.url})` : ""}`);
      }
    }

    return lines.join("\n");
  };

  const handleCopyDecisionLog = async () => {
    const checkBack = new Date(Date.now() + 30 * 86400000).toLocaleDateString();
    const text = [
      `## Decision Journal — ${overview.workspace.name}`,
      `- What we chose: `,
      `- What we bet will happen: `,
      `- Check back on: ${checkBack}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDecision(true);
      setTimeout(() => setCopiedDecision(false), 2200);
    } catch {
      /* ignore clipboard failures */
    }
  };

  const handleToggleSilentFocus = async () => {
    if (focusSeconds !== null) {
      setFocusSeconds(null);
      return;
    }
    setFocusSeconds(25 * 60);
    try {
      await navigator.clipboard.writeText(
        `Silent co-working: working on "${overview.workspace.name}" for 25m — join quietly!`
      );
    } catch {
      /* ignore clipboard failures */
    }
  };

  const handleCopyMentorPacket = async () => {
    const packet = [
      `# Mentor Handoff Packet — ${overview.workspace.name}`,
      `Status pulse: ${pulse === "on_track" ? "On track" : pulse === "slow" ? "Slow" : "Blocked"}`,
      `Progress: ${brief.doneTasks}/${brief.totalTasks} items done (${brief.completionPct}%)`,
      "",
      "## What we tried / Completed",
      brief.doneTasks > 0 ? `- ${brief.doneTasks} completed task(s)/milestone(s) so far.` : "- Just getting started.",
      "",
      "## Where we're stuck / Open risks",
      brief.openQuestions.length
        ? brief.openQuestions.map((q) => `- ${q.question}`).join("\n")
        : "- No open research blockers logged.",
      "",
      "## The 1 question we need your help on",
      "- ",
    ].join("\n");
    try {
      await navigator.clipboard.writeText(packet);
      setCopiedMentor(true);
      setTimeout(() => setCopiedMentor(false), 2200);
    } catch {}
  };

  const handleCopyDoc = async () => {
    try {
      await navigator.clipboard.writeText(buildDecisionDoc());
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      /* ignore clipboard failures */
    }
  };

  const handleCopyDelta = async () => {
    const decisions = overview.plans
      .flatMap((p) => (p.milestones || []).filter((m) => m.done).map((m) => `- ✓ ${m.title} (${p.title})`))
      .slice(0, 6);
    const risks = brief.openQuestions.map((q) => `- ⚠ Unresolved: ${q.question}`);
    const owners = [
      ...brief.openTasks.map((t) => `- ${t.assignee}: ${t.title}${t.deadline ? ` (due ${t.deadline})` : ""}`),
      ...brief.openMilestones.map((m) => `- Team: ${m.title} (${m.plan})`),
    ];
    const text = [
      `## What Actually Changed — ${overview.workspace.name}`,
      "",
      "### Decisions / Completed",
      decisions.length ? decisions.join("\n") : "- No completed milestones recorded yet.",
      "",
      "### Disagreements / Risks",
      risks.length ? risks.join("\n") : "- No open risks flagged.",
      "",
      "### Who Owes What",
      owners.length ? owners.join("\n") : "- All items complete.",
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDelta(true);
      setTimeout(() => setCopiedDelta(false), 2200);
    } catch {
      /* ignore clipboard failures */
    }
  };

  return (
    <section
      className="ws-panel"
      aria-label="War Room Brief"
      style={{
        padding: 20,
        borderColor: "rgba(16,185,129,0.28)",
        background: "linear-gradient(135deg, rgba(16,185,129,0.06), rgba(59,130,246,0.04), transparent)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 14,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>War Room Brief</h2>
            <span className="ws-pill ws-pill-accent">{brief.completionPct}% complete</span>
          </div>
          <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-muted)" }}>
            Live snapshot of open questions, assigned action items, and a shareable decision doc.
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
            <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Weekly pulse:</span>
            {(
              [
                { id: "on_track", label: "On track" },
                { id: "slow", label: "Slow" },
                { id: "blocked", label: "Blocked" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`la-seg-btn ${pulse === opt.id ? "is-active" : ""}`}
                style={{ padding: "2px 8px", fontSize: 11 }}
                onClick={() => {
                  setPulse(opt.id);
                  try {
                    window.localStorage.setItem(`la_pulse_${overview.workspace.id}`, opt.id);
                  } catch {}
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="ws-btn ws-btn-sm" onClick={handleToggleSilentFocus}>
            {focusSeconds === null
              ? "25m Silent Focus"
              : focusSeconds === 0
                ? "✓ Focus Complete"
                : `⏱ ${Math.floor(focusSeconds / 60)}:${String(focusSeconds % 60).padStart(2, "0")}`}
          </button>
          <button type="button" className="ws-btn ws-btn-sm" onClick={handleCopyDecisionLog}>
            {copiedDecision ? "✓ Journal Template Copied" : "Log Decision"}
          </button>
          <button type="button" className="ws-btn ws-btn-sm" onClick={handleCopyMentorPacket}>
            {copiedMentor ? "✓ Packet Copied" : "Mentor Packet"}
          </button>
          <button type="button" className="ws-btn ws-btn-sm" onClick={handleCopyDelta}>
            {copiedDelta ? "✓ Delta Copied" : "What Changed"}
          </button>
          <button type="button" className="ws-btn ws-btn-sm" onClick={handleCopyDoc}>
            {copied ? "✓ Decision Doc Copied" : "Copy Decision Doc"}
          </button>
          <button
            type="button"
            className="ws-btn ws-btn-sm ws-btn-primary"
            onClick={() => onNavigate("chat")}
          >
            Facilitate in AI Chat →
          </button>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
          gap: 12,
        }}
      >
        <div
          style={{
            padding: 12,
            borderRadius: 12,
            background: "rgba(255,255,255,0.03)",
            border: "1px solid var(--border, rgba(255,255,255,0.08))",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--text-muted)", marginBottom: 8 }}>
            Open Action Items ({brief.openTasks.length + brief.openMilestones.length})
          </div>
          {brief.openTasks.length === 0 && brief.openMilestones.length === 0 ? (
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              All clear — add tasks in Projects or Planning.
            </div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 16, fontSize: 13, lineHeight: 1.6 }}>
              {brief.openTasks.map((t, i) => (
                <li key={`t-${i}`}>
                  <strong>{t.title}</strong>{" "}
                  <span style={{ color: "var(--text-muted)" }}>· {t.assignee}</span>
                </li>
              ))}
              {brief.openMilestones.map((ms, i) => (
                <li key={`m-${i}`}>
                  <strong>{ms.title}</strong>{" "}
                  <span style={{ color: "var(--text-muted)" }}>· {ms.plan}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div
          style={{
            padding: 12,
            borderRadius: 12,
            background: "rgba(255,255,255,0.03)",
            border: "1px solid var(--border, rgba(255,255,255,0.08))",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--text-muted)", marginBottom: 8 }}>
            Open Research Questions ({brief.openQuestions.length})
          </div>
          {brief.openQuestions.length === 0 ? (
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              No unanswered research threads right now.
            </div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 16, fontSize: 13, lineHeight: 1.6 }}>
              {brief.openQuestions.map((q) => (
                <li key={q.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate("research")}
                    style={{
                      background: "none",
                      border: "none",
                      color: "inherit",
                      padding: 0,
                      textAlign: "left",
                      cursor: "pointer",
                      textDecoration: "underline",
                      fontSize: 13,
                    }}
                  >
                    {q.question}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
