"use client";

import React, { useState } from "react";
import Link from "next/link";

type WorkspaceTab = "research" | "planning" | "chat" | "library";

interface TabDef {
  id: WorkspaceTab;
  num: string;
  label: string;
  title: string;
  summary: string;
  points: string[];
  ctaLabel: string;
  ctaHref: string;
}

const TABS: TabDef[] = [
  {
    id: "research",
    num: "01",
    label: "Research",
    title: "Project-based investigations with citation accountability.",
    summary:
      "Every Research project tracks an objective, overview, custom project instructions, verified external & academic sources, structured notes, and generated reports in one persistent workspace.",
    points: [
      "Custom project instructions scoped cleanly to each project",
      "Crossref & verified source lookup with strict citation checks",
      "Retrieval-backed synthesis across sources, pinned notes, and files",
    ],
    ctaLabel: "Research in Chat",
    ctaHref: "/chat?mode=research",
  },
  {
    id: "planning",
    num: "02",
    label: "Planning",
    title: "Structured plans with human-approved AI updates.",
    summary:
      "Create Roadmaps, Goal Plans, Schedules, Project Plans, Strategies, or Task Plans with phases, milestones, and tasks. When AI proposes revisions, you review the diff and choose what to apply.",
    points: [
      "Six structured plan templates tailored by domain",
      "Inline milestone & task status tracking with progress rollups",
      "Approve or discard AI-proposed plan edits — never silent overwrites",
    ],
    ctaLabel: "Open Planning",
    ctaHref: "/planning",
  },
  {
    id: "chat",
    num: "03",
    label: "Chat",
    title: "Independent AI conversations that promote into projects.",
    summary:
      "Use General Chat for analysis, brainstorming, writing, or attached file review — then convert any promising conversation directly into a structured Research or Planning project.",
    points: [
      "Streaming multi-provider resilience (Gemini with automatic fallback)",
      "Attach files directly from your Knowledge Library",
      "One-click promotion to Research Project or Plan",
    ],
    ctaLabel: "Open Chat",
    ctaHref: "/chat",
  },
  {
    id: "library",
    num: "04",
    label: "Library",
    title: "One central vault linked across all your work.",
    summary:
      "Upload PDFs, Word documents, spreadsheets, Markdown files, notes, and generated reports once — then link them into multiple Research or Planning projects without duplicating storage.",
    points: [
      "Scoped user ownership and verified MIME/size validation",
      "Reference linking across projects without duplicating files",
      "Searchable across uploaded documents, notes, and reports",
    ],
    ctaLabel: "Open Library",
    ctaHref: "/library",
  },
];

const INITIAL_PROPOSED_CHANGES = [
  { id: "c1", action: "Add milestone", target: "Phase 2 · Pilot Validation & Instrumentation", approved: false },
  { id: "c2", action: "Split task", target: "Separate regulatory checklist from technical QA", approved: false },
];

export function WorkspaceShowcase() {
  const [active, setActive] = useState<WorkspaceTab>("research");
  const [selectedPlanType, setSelectedPlanType] = useState<"Roadmap" | "Strategy" | "Schedule">("Roadmap");
  const [proposalState, setProposalState] = useState<"pending" | "approved" | "discarded">("pending");
  const [selectedSource, setSelectedSource] = useState<number>(0);

  const tab = TABS.find((t) => t.id === active) || TABS[0];

  return (
    <section id="workspace" className="land-section" aria-labelledby="ws-showcase-heading">
      <div className="landing-wrap">
        <div className="land-section-head">
          <div className="land-eyebrow">Workspace Architecture</div>
          <h2 id="ws-showcase-heading" className="land-heading">
            Four connected environments built for real work.
          </h2>
          <p className="land-lede">
            Explore how Research, Planning, General Chat, and your Knowledge Library fit together
            inside Learning Allied.
          </p>
        </div>

        <div className="ws-landing-tabs" role="tablist" aria-label="Workspace modes">
          {TABS.map((item) => {
            const isSel = item.id === active;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isSel}
                className={`ws-landing-tab ${isSel ? "is-active" : ""}`}
                onClick={() => setActive(item.id)}
              >
                <span className="ws-landing-tab-num">{item.num}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="ws-showcase-frame">
          <div className="ws-showcase-copy">
            <span className="ws-showcase-badge">{tab.num} · {tab.label} Workspace</span>
            <h3 className="ws-showcase-title">{tab.title}</h3>
            <p className="ws-showcase-desc">{tab.summary}</p>
            <ul className="ws-showcase-list">
              {tab.points.map((pt) => (
                <li key={pt}>
                  <span aria-hidden="true">✓</span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
            <div style={{ marginTop: 22 }}>
              <Link href={tab.ctaHref} className="land-btn land-btn-primary">
                <span>{tab.ctaLabel} →</span>
              </Link>
            </div>
          </div>

          <div className="ws-showcase-stage" aria-live="polite">
            {active === "research" && (
              <div className="ws-stage-card">
                <div className="ws-stage-head">
                  <div>
                    <div className="ws-stage-meta">Research Project · Active</div>
                    <div className="ws-stage-name">Urban Heat Island Mitigation Policies</div>
                  </div>
                  <span className="ws-stage-tag">2 Verified Sources</span>
                </div>

                <div className="ws-stage-section">
                  <div className="ws-stage-label">Project Instructions</div>
                  <div className="ws-stage-box">
                    Compare peer-reviewed albedo &amp; urban canopy interventions; cite retrieved
                    sources only and separate pilot outcomes from projected estimates.
                  </div>
                </div>

                <div className="ws-stage-section">
                  <div className="ws-stage-label">Retrieved Sources (Click to inspect grounding)</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {[
                      {
                        cite: "[1]",
                        title: "Cool Roofs & Urban Canopy Temperature Reduction — Journal of Urban Climate",
                        doi: "DOI 10.1016/j.uclim.2024.101842",
                        finding: "Surface reflectance gains reduced peak afternoon roof temperatures across monitored municipal blocks.",
                      },
                      {
                        cite: "[2]",
                        title: "Permeable Pavements & Street-Level Evapotranspiration Review",
                        doi: "DOI 10.1088/1748-9326/ad19f2",
                        finding: "Combining tree canopy cover with high-albedo corridors outperformed isolated pavement treatments.",
                      },
                    ].map((src, idx) => (
                      <button
                        key={src.cite}
                        type="button"
                        onClick={() => setSelectedSource(idx)}
                        className={`ws-stage-source ${selectedSource === idx ? "is-selected" : ""}`}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                          <strong>{src.cite} {src.title}</strong>
                          <span className="ws-stage-verified">Verified</span>
                        </div>
                        <div className="ws-stage-doi">{src.doi}</div>
                        {selectedSource === idx && (
                          <div className="ws-stage-excerpt">{src.finding}</div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {active === "planning" && (
              <div className="ws-stage-card">
                <div className="ws-stage-head">
                  <div>
                    <div className="ws-stage-meta">Planning Workspace</div>
                    <div className="ws-stage-name">Q3 Product &amp; Operations Launch</div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {(["Roadmap", "Strategy", "Schedule"] as const).map((pt) => (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => setSelectedPlanType(pt)}
                        className={`ws-stage-chip ${selectedPlanType === pt ? "is-active" : ""}`}
                      >
                        {pt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ws-stage-section">
                  <div className="ws-stage-label">{selectedPlanType} Milestones</div>
                  <div className="ws-stage-box">
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <strong>Phase 1 · Scope &amp; Architecture Sign-off</strong>
                      <span style={{ color: "var(--land-mint)", fontWeight: 600 }}>Completed</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>Phase 2 · Pilot Release &amp; Stakeholder Review</span>
                      <span style={{ color: "var(--land-accent)", fontWeight: 600 }}>In progress</span>
                    </div>
                  </div>
                </div>

                <div className="ws-stage-section">
                  <div className="ws-stage-label">
                    AI Plan Assistant Proposal ·{" "}
                    {proposalState === "pending"
                      ? "Awaiting Approval"
                      : proposalState === "approved"
                      ? "Applied to Plan"
                      : "Discarded"}
                  </div>
                  <div className="ws-stage-box">
                    {INITIAL_PROPOSED_CHANGES.map((ch) => (
                      <div key={ch.id} style={{ fontSize: 12.5, marginBottom: 6 }}>
                        <strong>{ch.action}:</strong> {ch.target}
                      </div>
                    ))}
                    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                      <button
                        type="button"
                        className="ws-stage-action primary"
                        onClick={() => setProposalState("approved")}
                      >
                        {proposalState === "approved" ? "Approved ✓" : "Approve Changes"}
                      </button>
                      <button
                        type="button"
                        className="ws-stage-action"
                        onClick={() => setProposalState("discarded")}
                      >
                        {proposalState === "discarded" ? "Discarded" : "Discard"}
                      </button>
                      {proposalState !== "pending" && (
                        <button
                          type="button"
                          className="ws-stage-action"
                          onClick={() => setProposalState("pending")}
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {active === "chat" && (
              <div className="ws-stage-card">
                <div className="ws-stage-head">
                  <div>
                    <div className="ws-stage-meta">General Chat Thread</div>
                    <div className="ws-stage-name">Evaluating B2B Pricing Experiments</div>
                  </div>
                  <span className="ws-stage-tag">Convertible</span>
                </div>
                <div className="ws-stage-chat">
                  <div className="ws-stage-msg user">
                    Compare usage-based vs tiered seat pricing for an early-stage B2B workflow product,
                    and outline risks to watch during our first cohort.
                  </div>
                  <div className="ws-stage-msg assistant">
                    <strong>Structured Breakdown:</strong> Tiered seat pricing offers predictable buyer
                    budgeting early on, while hybrid usage caps protect heavy-compute margins. Key
                    risks to measure include activation drop-off and overage hesitation...
                  </div>
                </div>
                <div className="ws-stage-convert-row">
                  <span>Ready to turn this thread into structured work?</span>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Link href="/research?new=1" className="ws-stage-action primary">
                      Convert to Research
                    </Link>
                    <Link href="/planning?new=1" className="ws-stage-action">
                      Convert to Plan
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {active === "library" && (
              <div className="ws-stage-card">
                <div className="ws-stage-head">
                  <div>
                    <div className="ws-stage-meta">Knowledge Library</div>
                    <div className="ws-stage-name">Central Assets &amp; Linked References</div>
                  </div>
                  <span className="ws-stage-tag">Zero Duplication</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {[
                    { name: "Q3_Market_Interviews.pdf", type: "PDF · 2.4 MB", linked: "Linked to 2 Projects" },
                    { name: "Supply_Chain_Cost_Model.csv", type: "CSV · 420 KB", linked: "Linked to Operations Plan" },
                    { name: "Architecture_Tradeoffs_Note.md", type: "Research Note", linked: "Pinned in Systems Research" },
                  ].map((item) => (
                    <div key={item.name} className="ws-stage-box" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                      <div>
                        <strong style={{ display: "block", fontSize: 13 }}>{item.name}</strong>
                        <span style={{ fontSize: 11.5, color: "var(--land-muted)" }}>{item.type}</span>
                      </div>
                      <span className="ws-stage-tag">{item.linked}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
