"use client";

import React, { useState } from "react";
import Link from "next/link";
import curriculumData from "@/lib/learning/curriculum/global-curriculum.json";

type HeroLoopMode = "understand" | "practise" | "remember";
type RegionFilter = "ALL" | "India" | "North America" | "Europe" | "Asia-Pacific" | "Global & Africa";

const REGION_BY_CODE: Record<string, RegionFilter> = {
  IN: "India",
  PK: "Asia-Pacific",
  BD: "Asia-Pacific",
  US: "North America",
  CA: "North America",
  GB: "Europe",
  IE: "Europe",
  SG: "Asia-Pacific",
  MY: "Asia-Pacific",
  AU: "Asia-Pacific",
  NZ: "Asia-Pacific",
  AE: "Global & Africa",
  SA: "Global & Africa",
  ZA: "Global & Africa",
  NG: "Global & Africa",
  INTL: "Global & Africa",
};

const CURATED_TRACK_IDS = [
  "in_cbse",
  "in_jee_main",
  "in_neet",
  "in_maharashtra",
  "us_ap",
  "us_sat",
  "gb_gcse",
  "gb_alevel",
  "sg_secondary",
  "ca_ontario",
  "au_vce",
  "intl_ib",
  "intl_cambridge",
];

const CURATED_TRACKS = CURATED_TRACK_IDS.map((id) => {
  const track = curriculumData.tracks.find((t) => t.id === id);
  if (!track) return null;
  const country = curriculumData.countries.find((c) => c.code === track.countryCode);
  return {
    id: track.id,
    name: track.name,
    shortName: track.shortName || track.name,
    countryCode: track.countryCode,
    countryName: country?.name || (track.countryCode === "INTL" ? "International" : track.countryCode),
    flagEmoji: country?.flagEmoji || "🌐",
    region: REGION_BY_CODE[track.countryCode] || "Global & Africa",
    subjectCount: track.subjects?.length || 0,
    sampleSubjects: (track.subjects || []).slice(0, 4).map((s) => s.name),
    href: `/curriculum/${track.countryCode.toLowerCase()}/${track.id.toLowerCase()}`,
  };
}).filter((t): t is NonNullable<typeof t> => Boolean(t));

const REGIONS: RegionFilter[] = [
  "ALL",
  "India",
  "North America",
  "Europe",
  "Asia-Pacific",
  "Global & Africa",
];

export function StudyHeroInteractive() {
  const [mode, setMode] = useState<HeroLoopMode>("understand");
  const [tutorHintShown, setTutorHintShown] = useState(false);
  const [arenaChoice, setArenaChoice] = useState<string | null>(null);
  const [reviewInterval, setReviewInterval] = useState<1 | 3 | 7>(3);

  return (
    <div className="study-hero-card">
      <div className="study-hero-card-top">
        <div className="study-hero-mode-pills" role="tablist" aria-label="Study loop modes">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "understand"}
            className={`study-loop-pill ${mode === "understand" ? "is-active" : ""}`}
            onClick={() => setMode("understand")}
          >
            Understand
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "practise"}
            className={`study-loop-pill ${mode === "practise" ? "is-active" : ""}`}
            onClick={() => setMode("practise")}
          >
            Practise
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "remember"}
            className={`study-loop-pill ${mode === "remember" ? "is-active" : ""}`}
            onClick={() => setMode("remember")}
          >
            Remember
          </button>
        </div>
        <span className="study-hero-status">Interactive Preview</span>
      </div>

      {mode === "understand" && (
        <div className="study-hero-pane">
          <div className="study-pane-meta">AI Socratic Tutor · Kinematics</div>
          <div className="study-chat-bubble user">
            A projectile is launched at 45°. Why is vertical velocity zero at maximum height while
            acceleration is not zero?
          </div>
          <div className="study-chat-bubble tutor">
            <strong>Socratic Prompt:</strong> Before using equations — does gravity turn off at the
            top of the trajectory, or does it keep pulling downward at every instant?
          </div>
          {tutorHintShown ? (
            <div className="study-chat-bubble insight">
              <strong>Guided Insight:</strong> Gravity stays constant at <em>g</em> downward, which
              reverses vertical velocity through zero at the peak — velocity is zero for an instant,
              acceleration is still <em>-g</em>.
            </div>
          ) : null}
          <div className="study-pane-actions">
            <button
              type="button"
              className="ws-stage-action primary"
              onClick={() => setTutorHintShown((prev) => !prev)}
            >
              {tutorHintShown ? "Hide Concept Check" : "Reveal Next Guiding Step"}
            </button>
            <Link href="/tutor" className="ws-stage-action">
              Open AI Tutor →
            </Link>
          </div>
        </div>
      )}

      {mode === "practise" && (
        <div className="study-hero-pane">
          <div className="study-pane-meta">Concept Mastery Arena · Diagnostic Check</div>
          <p className="study-quiz-stem">
            A block rests on an inclined plane at angle θ. Which expression gives the normal reaction{" "}
            <em>N</em> perpendicular to the surface?
          </p>
          <div className="study-quiz-options">
            {[
              { id: "A", label: "N = mg", correct: false },
              { id: "B", label: "N = mg cos θ", correct: true },
              { id: "C", label: "N = mg sin θ", correct: false },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setArenaChoice(opt.id)}
                className={`study-quiz-opt ${
                  arenaChoice === opt.id ? (opt.correct ? "is-right" : "is-wrong") : ""
                }`}
              >
                <span>{opt.id}.</span>
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
          {arenaChoice && (
            <div className="study-chat-bubble insight">
              {arenaChoice === "B" ? (
                <>
                  <strong>Correct:</strong> Resolving weight perpendicular to the incline gives{" "}
                  <em>N = mg cos θ</em>.
                </>
              ) : (
                <>
                  <strong>Misconception caught:</strong>{" "}
                  {arenaChoice === "A"
                    ? "N = mg applies only on a flat horizontal surface."
                    : "mg sin θ pulls the block down along the slope, not perpendicular to it."}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {mode === "remember" && (
        <div className="study-hero-pane">
          <div className="study-pane-meta">Spaced Review Queue · Memory Consolidation</div>
          <p className="study-quiz-stem" style={{ marginBottom: 10 }}>
            Instead of re-reading entire chapters before exams, review active-recall prompts at timed
            retrieval intervals.
          </p>
          <div className="study-review-selector">
            {([1, 3, 7] as const).map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setReviewInterval(day)}
                className={`ws-stage-chip ${reviewInterval === day ? "is-active" : ""}`}
              >
                Day {day} Review
              </button>
            ))}
          </div>
          <div className="study-review-bars">
            <div>
              <div className="study-bar-head">
                <span>Scheduled Active Recall</span>
                <strong>{reviewInterval === 1 ? "Initial Encoding" : reviewInterval === 3 ? "Memory Stabilizing" : "Long-Term Retention"}</strong>
              </div>
              <div className="study-bar-track">
                <div
                  className="study-bar-fill mint"
                  style={{ width: reviewInterval === 1 ? "64%" : reviewInterval === 3 ? "82%" : "91%" }}
                />
              </div>
            </div>
            <div>
              <div className="study-bar-head">
                <span>Passive One-Time Reading</span>
                <strong>Rapid Decay</strong>
              </div>
              <div className="study-bar-track">
                <div
                  className="study-bar-fill muted"
                  style={{ width: reviewInterval === 1 ? "52%" : reviewInterval === 3 ? "34%" : "19%" }}
                />
              </div>
            </div>
          </div>
          <div className="study-pane-actions">
            <Link href="/review" className="ws-stage-action primary">
              Open Review Queue →
            </Link>
            <Link href="/planner" className="ws-stage-action">
              Open Study Planner
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export function StudyCurriculumExplorer() {
  const [region, setRegion] = useState<RegionFilter>("ALL");

  const visibleTracks =
    region === "ALL"
      ? CURATED_TRACKS.slice(0, 9)
      : CURATED_TRACKS.filter((t) => t.region === region);

  return (
    <div>
      <div className="study-region-pills" role="tablist" aria-label="Filter curricula by region">
        {REGIONS.map((r) => (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={region === r}
            className={`study-region-pill ${region === r ? "is-active" : ""}`}
            onClick={() => setRegion(r)}
          >
            {r === "ALL" ? "Featured Pathways" : r}
          </button>
        ))}
      </div>

      <div className="study-curr-grid">
        {visibleTracks.map((track) => (
          <Link key={track.id} href={track.href} className="study-curr-card">
            <div className="study-curr-top">
              <span className="study-curr-flag">{track.flagEmoji} {track.countryName}</span>
              <span className="study-curr-count">{track.subjectCount} subjects</span>
            </div>
            <h3 className="study-curr-title">{track.name}</h3>
            <div className="curr-chips">
              {track.sampleSubjects.map((sub) => (
                <span key={sub} className="curr-chip">
                  {sub}
                </span>
              ))}
            </div>
            <span className="curr-link-row">
              <span>Inspect syllabus →</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
