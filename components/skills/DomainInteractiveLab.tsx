"use client";

import React, { useEffect, useState } from "react";
import type { SkillCategorySlug } from "@/lib/skills/types";
import { loadLocalMomentum, recordMomentumWin } from "@/lib/skills/engagement";

export function DomainInteractiveLab({
  categorySlug,
  categoryName,
}: {
  categorySlug: SkillCategorySlug;
  categoryName: string;
}) {
  const [labDone, setLabDone] = useState(false);
  const [celebrationMsg, setCelebrationMsg] = useState("");

  // 1. UI/UX state
  const [uxRadius, setUxRadius] = useState(4);
  const [uxPad, setUxPad] = useState(12);
  const [uxHighContrast, setUxHighContrast] = useState(false);

  // 2. Graphic design SVG state
  const [gdShape, setGdShape] = useState<"circle" | "hex" | "square">("circle");
  const [gdColor, setGdColor] = useState("#3b82f6");
  const [gdText, setGdText] = useState("LA");
  const [gdGradient, setGdGradient] = useState(true);

  // 3. Video timeline state
  const [vidTime, setVidTime] = useState(1.0);
  const [vidPlaying, setVidPlaying] = useState(false);
  const [vidLowerThird, setVidLowerThird] = useState(true);

  // 4. Marketing & SEO state
  const [seoTitle, setSeoTitle] = useState("Learn Practical AI & Tech Skills");
  const [funnelVisitors, setFunnelVisitors] = useState(2000);
  const [signupRate, setSignupRate] = useState(18);
  const [paidRate, setPaidRate] = useState(12);

  // 5. Business & Entrepreneurship state
  const [bizPrice, setBizPrice] = useState(24);
  const [bizChurn, setBizChurn] = useState(5);
  const [bizCac, setBizCac] = useState(80);
  const [bizCash, setBizCash] = useState(150000);

  // 6. No-code flow state
  const [flowPayload, setFlowPayload] = useState<"enterprise" | "broken" | "starter">("enterprise");
  const [flowGuardrail, setFlowGuardrail] = useState(true);
  const [flowTriggered, setFlowTriggered] = useState(false);

  // 7. AI productivity state
  const [aiConstraints, setAiConstraints] = useState({
    role: true,
    constraints: false,
    jsonSchema: false,
  });
  const [flaggedNumber, setFlaggedNumber] = useState(false);

  // 8. Data science state
  const [dsCleanNulls, setDsCleanNulls] = useState(false);
  const [dsThreshold, setDsThreshold] = useState(2000);

  // 9. AI & ML state
  const [mlQuery, setMlQuery] = useState<"python" | "design">("python");
  const [mlTopK, setMlTopK] = useState(2);

  // 10. Cybersecurity state
  const [secEscaping, setSecEscaping] = useState(false);
  const [secAllowlist, setSecAllowlist] = useState(false);

  const labId = `lab:${categorySlug}`;

  useEffect(() => {
    const m = loadLocalMomentum();
    setLabDone(m.labIdsCompleted.includes(labId));
  }, [labId]);

  useEffect(() => {
    if (!vidPlaying || categorySlug !== "video-editing") return;
    const id = setInterval(() => {
      setVidTime((prev) => (prev >= 5.8 ? 0 : Number((prev + 0.2).toFixed(1))));
    }, 200);
    return () => clearInterval(id);
  }, [vidPlaying, categorySlug]);

  if (categorySlug === "programming") return null;

  const claimLabWin = (detail: string) => {
    const win = recordMomentumWin({
      id: labId,
      kind: "lab",
      xpReward: 20,
    });
    setLabDone(true);
    setCelebrationMsg(
      win.xpAwarded > 0
        ? `Goal Cleared (+${win.xpAwarded} XP${win.comboNow > 1 ? ` · ${win.comboNow}x Combo 🔥` : ""}): ${detail}`
        : `Verified ✓ ${detail}`
    );
  };

  const renderDownloadSvg = () => {
    const svg = document.querySelector("#la-gd-svg-preview");
    if (!svg) return;
    const blob = new Blob([svg.outerHTML], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(gdText || "brand").toLowerCase()}-mark.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section id="domain-lab" aria-label={`${categoryName} interactive workbench`}>
      <div className="ws-section-head">
        <div>
          <h2 className="ws-section-title">Interactive {categoryName} Lab</h2>
        </div>
        <span className={`ws-pill ${labDone ? "ws-pill-ok" : "ws-pill-accent"}`}>
          {labDone ? "✓ Lab Goal Cleared" : "Interactive Playground · +20 XP"}
        </span>
      </div>

      {celebrationMsg && (
        <div className="skills-victory-banner" style={{ marginBottom: 12 }} role="status">
          <strong style={{ fontSize: 13.5, color: "var(--text-primary)" }}>{celebrationMsg}</strong>
          <span className="ws-pill ws-pill-ok">Momentum Updated</span>
        </div>
      )}

      {/* 1. UI/UX Design Studio */}
      {categorySlug === "ui-ux-design" && (
        <div className="skills-lab-shell">
          <div className="skills-lab-controls">
            <strong style={{ fontSize: 14 }}>Design Token &amp; WCAG Contrast Controls</strong>
            <label style={{ fontSize: 12.5 }}>
              Border Radius: <strong>{uxRadius}px</strong>
              <input type="range" min={0} max={24} value={uxRadius} onChange={(e) => setUxRadius(Number(e.target.value))} style={{ width: "100%" }} />
            </label>
            <label style={{ fontSize: 12.5 }}>
              Card Padding: <strong>{uxPad}px</strong>
              <input type="range" min={8} max={32} value={uxPad} onChange={(e) => setUxPad(Number(e.target.value))} style={{ width: "100%" }} />
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={uxHighContrast} onChange={(e) => setUxHighContrast(e.target.checked)} />
              Enable High-Contrast CTA (#ffffff on #1d4ed8 · 6.7:1 AA)
            </label>
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              onClick={() => {
                if (uxRadius >= 12 && uxPad >= 20 && uxHighContrast) {
                  claimLabWin("Balanced tokens & WCAG AA contrast applied.");
                } else {
                  setCelebrationMsg("Tip: Set Radius >= 12px, Padding >= 20px, and enable High-Contrast CTA.");
                }
              }}
            >
              Verify UI Accessibility Check ▶
            </button>
          </div>
          <div className="skills-lab-stage">
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
              <span>Live UI Component Preview</span>
              <span className={`ws-pill ${uxHighContrast ? "ws-pill-ok" : ""}`}>
                Contrast: {uxHighContrast ? "6.7:1 (AA PASS)" : "2.1:1 (LOW)"}
              </span>
            </div>
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-strong)", borderRadius: `${uxRadius}px`, padding: `${uxPad}px`, transition: "all 0.15s ease" }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", marginBottom: 4 }}>PRO COMPONENT</div>
              <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6, color: "var(--text-primary)" }}>Accessible Design Card</div>
              <p style={{ fontSize: 12.5, color: "var(--text-secondary)", margin: "0 0 12px" }}>Tactile spacing and focus states make digital products effortless.</p>
              <button
                type="button"
                style={{
                  padding: "9px 16px",
                  borderRadius: `${Math.min(12, uxRadius)}px`,
                  border: 0,
                  background: "#1d4ed8",
                  color: uxHighContrast ? "#ffffff" : "#475569",
                  fontWeight: 700,
                }}
              >
                Continue Action
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Graphic Design Studio */}
      {categorySlug === "graphic-design" && (
        <div className="skills-lab-shell">
          <div className="skills-lab-controls">
            <strong style={{ fontSize: 14 }}>SVG Vector Mark Studio</strong>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(["circle", "hex", "square"] as const).map((shape) => (
                <button
                  key={shape}
                  type="button"
                  className={`ws-btn ws-btn-sm ${gdShape === shape ? "ws-btn-accent" : ""}`}
                  onClick={() => setGdShape(shape)}
                >
                  {shape.toUpperCase()}
                </button>
              ))}
            </div>
            <label style={{ fontSize: 12.5 }}>
              Monogram (1-3 chars):
              <input type="text" maxLength={3} className="ws-input" value={gdText} onChange={(e) => setGdText(e.target.value.toUpperCase())} />
            </label>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {["#3b82f6", "#10b981", "#f43f5e", "#f59e0b"].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Color ${hex}`}
                  onClick={() => setGdColor(hex)}
                  style={{ width: 26, height: 26, borderRadius: "50%", background: hex, border: gdColor === hex ? "2px solid #fff" : "1px solid transparent", cursor: "pointer" }}
                />
              ))}
              <label style={{ fontSize: 12.5, display: "flex", alignItems: "center", gap: 6 }}>
                <input type="checkbox" checked={gdGradient} onChange={(e) => setGdGradient(e.target.checked)} />
                Depth gradient
              </label>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" onClick={() => claimLabWin("Custom SVG brand emblem composed.")}>
                Save Design Check ▶
              </button>
              <button type="button" className="ws-btn ws-btn-sm" onClick={renderDownloadSvg}>
                Export SVG ↓
              </button>
            </div>
          </div>
          <div className="skills-lab-stage" style={{ alignItems: "center", justifyContent: "center" }}>
            <svg id="la-gd-svg-preview" width="180" height="180" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <linearGradient id="laGdGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor={gdColor} />
                  <stop offset="100%" stopColor={gdGradient ? "#0f172a" : gdColor} />
                </linearGradient>
              </defs>
              <rect width="120" height="120" rx="24" fill="#111827" />
              {gdShape === "circle" && <circle cx="60" cy="60" r="40" fill="url(#laGdGrad)" />}
              {gdShape === "square" && <rect x="20" y="20" width="80" height="80" rx="18" fill="url(#laGdGrad)" />}
              {gdShape === "hex" && <polygon points="60,16 98,38 98,82 60,104 22,82 22,38" fill="url(#laGdGrad)" />}
              <text x="60" y="68" textAnchor="middle" fill="#ffffff" fontSize="24" fontWeight="800" fontFamily="system-ui, sans-serif">
                {gdText || "LA"}
              </text>
            </svg>
          </div>
        </div>
      )}

      {/* 3. Video Editing Studio */}
      {categorySlug === "video-editing" && (
        <div className="skills-lab-shell">
          <div className="skills-lab-controls">
            <strong style={{ fontSize: 14 }}>Storyboard &amp; Subtitle Timeline Scrubber</strong>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" onClick={() => setVidPlaying((p) => !p)}>
                {vidPlaying ? "Pause ❚❚" : "Play Timeline ▶"}
              </button>
              <span className="ws-pill">{vidTime.toFixed(1)}s / 6.0s</span>
            </div>
            <label style={{ fontSize: 12.5 }}>
              Scrub Playhead:
              <input type="range" min={0} max={5.9} step={0.1} value={vidTime} onChange={(e) => setVidTime(Number(e.target.value))} style={{ width: "100%" }} />
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={vidLowerThird} onChange={(e) => setVidLowerThird(e.target.checked)} />
              Show Animated Speaker Lower-Third Overlay
            </label>
            <button type="button" className="ws-btn ws-btn-sm" onClick={() => claimLabWin("Synced 3-beat storyboard & subtitle timing tested.")}>
              Complete Timeline Exercise ▶
            </button>
          </div>
          <div className="skills-lab-stage">
            <div style={{ position: "relative", minHeight: 150, padding: 18, borderRadius: 10, background: "linear-gradient(135deg, #1e1b4b, #0f172a)", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div style={{ fontSize: 12, color: "#93c5fd" }}>
                Scene: {vidTime < 2 ? "01 · Hook (0-2s)" : vidTime < 4 ? "02 · Product Proof (2-4s)" : "03 · Clear CTA (4-6s)"}
              </div>
              <div style={{ fontSize: 17, fontWeight: 700, textAlign: "center", padding: "12px 0" }}>
                {vidTime < 2 ? "“Master real-world skills visually.”" : vidTime < 4 ? "“Practice interactively in your browser.”" : "“Track your streak daily on Learning Allied.”"}
              </div>
              {vidLowerThird && (
                <div style={{ alignSelf: "flex-start", padding: "6px 12px", borderLeft: "3px solid #3b82f6", background: "rgba(15,23,42,0.85)", fontSize: 12 }}>
                  <strong>Maya Lin</strong> · Visual Storyteller
                </div>
              )}
            </div>
            <div className="skills-sprint-dots">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className={`skills-sprint-seg ${Math.floor(vidTime / 2) === idx ? "filled" : ""}`} />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. Digital Marketing & SEO */}
      {categorySlug === "digital-marketing" && (
        <div className="skills-lab-shell">
          <div className="skills-lab-controls">
            <strong style={{ fontSize: 14 }}>SERP Title &amp; Growth Funnel Simulator</strong>
            <label style={{ fontSize: 12.5 }}>
              SEO Title ({seoTitle.length}/60 chars):
              <input type="text" className="ws-input" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} />
            </label>
            <label style={{ fontSize: 12.5 }}>
              Monthly Visitors: <strong>{funnelVisitors.toLocaleString()}</strong>
              <input type="range" min={500} max={10000} step={250} value={funnelVisitors} onChange={(e) => setFunnelVisitors(Number(e.target.value))} style={{ width: "100%" }} />
            </label>
            <label style={{ fontSize: 12.5 }}>
              Signup Rate: <strong>{signupRate}%</strong> · Paid Conv: <strong>{paidRate}%</strong>
              <input type="range" min={2} max={40} value={signupRate} onChange={(e) => setSignupRate(Number(e.target.value))} style={{ width: "100%" }} />
            </label>
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              onClick={() => {
                if (seoTitle.length >= 30 && seoTitle.length <= 60) {
                  claimLabWin("Optimal SERP snippet & funnel forecast verified.");
                } else {
                  setCelebrationMsg("Tip: Keep SEO title between 30 and 60 characters for clean SERP display.");
                }
              }}
            >
              Audit SEO &amp; Funnel ▶
            </button>
          </div>
          <div className="skills-lab-stage">
            <div style={{ background: "#ffffff", color: "#111827", padding: 14, borderRadius: 8 }}>
              <div style={{ color: "#1a0dab", fontSize: 16, fontWeight: 600 }}>{seoTitle || "Untitled Page"}</div>
              <div style={{ color: "#006621", fontSize: 12 }}>https://www.learningallied.world/skills</div>
              <div style={{ fontSize: 12, color: "#475569", marginTop: 4 }}>
                {seoTitle.length >= 30 && seoTitle.length <= 60 ? "✓ Ideal 30-60 character SERP length" : "Adjust title between 30 and 60 chars"}
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span>Signups: <strong>{Math.round(funnelVisitors * (signupRate / 100))}</strong></span>
              <span>Projected Paid: <strong style={{ color: "#34d399" }}>{Math.round(funnelVisitors * (signupRate / 100) * (paidRate / 100))}</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* 5. Business & Entrepreneurship */}
      {categorySlug === "business-entrepreneurship" && (
        <div className="skills-lab-shell">
          <div className="skills-lab-controls">
            <strong style={{ fontSize: 14 }}>SaaS Unit Economics &amp; Runway Controls</strong>
            <label style={{ fontSize: 12.5 }}>
              Monthly Price: <strong>${bizPrice}/mo</strong>
              <input type="range" min={9} max={99} value={bizPrice} onChange={(e) => setBizPrice(Number(e.target.value))} style={{ width: "100%" }} />
            </label>
            <label style={{ fontSize: 12.5 }}>
              Monthly Churn: <strong>{bizChurn}%</strong>
              <input type="range" min={2} max={15} value={bizChurn} onChange={(e) => setBizChurn(Number(e.target.value))} style={{ width: "100%" }} />
            </label>
            <label style={{ fontSize: 12.5 }}>
              Customer Acquisition Cost (CAC): <strong>${bizCac}</strong>
              <input type="range" min={20} max={240} step={10} value={bizCac} onChange={(e) => setBizCac(Number(e.target.value))} style={{ width: "100%" }} />
            </label>
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              onClick={() => {
                const ltv = (bizPrice * 0.8) / (bizChurn / 100);
                if (ltv / bizCac >= 3.0) {
                  claimLabWin(`Healthy ${(ltv / bizCac).toFixed(1)}x LTV:CAC unit economics achieved.`);
                } else {
                  setCelebrationMsg("Adjust Price/Churn/CAC so LTV:CAC reaches >= 3.0x.");
                }
              }}
            >
              Verify Healthy Unit Economics ▶
            </button>
          </div>
          <div className="skills-lab-stage">
            {(() => {
              const ltv = (bizPrice * 0.8) / (bizChurn / 100);
              const ratio = ltv / bizCac;
              const runway = bizCash / 12000;
              return (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>Estimated LTV (80% GM)</span>
                    <strong style={{ fontSize: 18 }}>${ltv.toFixed(0)}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>LTV : CAC Ratio</span>
                    <span className={`ws-pill ${ratio >= 3 ? "ws-pill-ok" : ""}`}>
                      {ratio.toFixed(1)}x {ratio >= 3 ? "(Healthy >= 3x)" : "(Needs Improvement)"}
                    </span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>Cash Runway (@ $12k net burn)</span>
                    <strong>{runway.toFixed(1)} months</strong>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* 6. No-Code & Automation */}
      {categorySlug === "no-code-automation" && (
        <div className="skills-lab-shell">
          <div className="skills-lab-controls">
            <strong style={{ fontSize: 14 }}>Visual Trigger &amp; Router Simulation</strong>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(["enterprise", "starter", "broken"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className={`ws-btn ws-btn-sm ${flowPayload === kind ? "ws-btn-accent" : ""}`}
                  onClick={() => {
                    setFlowPayload(kind);
                    setFlowTriggered(false);
                  }}
                >
                  {kind === "enterprise" ? "75 Seats Webhook" : kind === "starter" ? "2 Seats Webhook" : "Missing Email Payload"}
                </button>
              ))}
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={flowGuardrail} onChange={(e) => setFlowGuardrail(e.target.checked)} />
              Enable Dead-Letter Email Validation Guardrail
            </label>
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              onClick={() => {
                setFlowTriggered(true);
                if (flowGuardrail) {
                  claimLabWin("Workflow nodes routed safely with guardrail active.");
                }
              }}
            >
              Trigger Live Flow ▶
            </button>
          </div>
          <div className="skills-lab-stage">
            <div style={{ fontSize: 12, color: "#94a3b8" }}>Node Execution Trace</div>
            <div className="skills-node-flow">
              <div className={`skills-flow-node ${flowTriggered ? "active" : ""}`}>1. Webhook</div>
              <span>→</span>
              <div className={`skills-flow-node ${flowTriggered ? (flowPayload === "broken" ? "warn" : "active") : ""}`}>
                2. Email Check
              </div>
              <span>→</span>
              <div className={`skills-flow-node ${flowTriggered ? (flowPayload === "broken" && !flowGuardrail ? "warn" : "active") : ""}`}>
                3. {flowPayload === "enterprise" ? "Enterprise Queue" : flowPayload === "starter" ? "Self-Serve" : flowGuardrail ? "Dead-Letter Safe" : "Crash!"}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. AI Productivity & Prompt Engineering */}
      {categorySlug === "ai-productivity" && (
        <div className="skills-lab-shell">
          <div className="skills-lab-controls">
            <strong style={{ fontSize: 14 }}>Prompt Structure &amp; Fact Verification</strong>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={aiConstraints.role} onChange={(e) => setAiConstraints((s) => ({ ...s, role: e.target.checked }))} />
              Include Clear Role Persona
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={aiConstraints.constraints} onChange={(e) => setAiConstraints((s) => ({ ...s, constraints: e.target.checked }))} />
              Add Grounding Constraint (“Only cite provided facts”)
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={aiConstraints.jsonSchema} onChange={(e) => setAiConstraints((s) => ({ ...s, jsonSchema: e.target.checked }))} />
              Enforce JSON Output Schema
            </label>
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              onClick={() => {
                if (aiConstraints.role && aiConstraints.constraints && aiConstraints.jsonSchema && flaggedNumber) {
                  claimLabWin("Structured prompt + hallucination audit completed.");
                } else {
                  setCelebrationMsg("Check all 3 prompt toggles and click the invented '99%' claim on the right!");
                }
              }}
            >
              Verify Prompt &amp; Audit ▶
            </button>
          </div>
          <div className="skills-lab-stage">
            <pre style={{ margin: 0, fontSize: 12, whiteSpace: "pre-wrap", color: "var(--text-primary)" }}>
              {`${aiConstraints.role ? "ROLE: Senior Research Analyst\n" : ""}${aiConstraints.constraints ? "CONSTRAINTS: Cite source facts only.\n" : ""}${aiConstraints.jsonSchema ? "FORMAT: Strict JSON { summary, citations[] }" : "FORMAT: Freeform text"}`}
            </pre>
            <div style={{ paddingTop: 8, borderTop: "1px solid var(--border)", fontSize: 12.5 }}>
              Source fact: <strong>“11 skill categories live.”</strong>{" "}
              <button
                type="button"
                className={`ws-btn ws-btn-sm ${flaggedNumber ? "ws-btn-accent" : ""}`}
                onClick={() => setFlaggedNumber(true)}
              >
                {flaggedNumber ? "✓ Flagged Unverified '99%'" : "Click to audit invented '99% discount'"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. Data Science */}
      {categorySlug === "data-science" && (
        <div className="skills-lab-shell">
          <div className="skills-lab-controls">
            <strong style={{ fontSize: 14 }}>Dataset Cleaning &amp; Outlier Explorer</strong>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={dsCleanNulls} onChange={(e) => setDsCleanNulls(e.target.checked)} />
              Filter Null / &lsquo;N/A&rsquo; Corrupted Rows
            </label>
            <label style={{ fontSize: 12.5 }}>
              Outlier Cap Threshold: <strong>${dsThreshold}</strong>
              <input type="range" min={300} max={2500} step={100} value={dsThreshold} onChange={(e) => setDsThreshold(Number(e.target.value))} style={{ width: "100%" }} />
            </label>
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              onClick={() => {
                if (dsCleanNulls && dsThreshold <= 500) {
                  claimLabWin("Corrupted rows filtered and spike outlier excluded.");
                } else {
                  setCelebrationMsg("Tip: Filter N/A rows and slide threshold <= $500 to exclude the $1,950 anomaly.");
                }
              }}
            >
              Run Data Quality Audit ▶
            </button>
          </div>
          <div className="skills-lab-stage">
            <div style={{ fontSize: 12.5 }}>Valid Orders: {dsCleanNulls ? (dsThreshold < 1950 ? "3 clean rows" : "4 rows (1 spike)") : "5 rows (contains 'N/A')"}</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {[{ label: "Courses", val: 300 }, { label: "Studios", val: 180 }, { label: "Spike Row", val: dsThreshold < 1950 ? 0 : 1950 }].map((bar) => (
                <div key={bar.label} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                  <span style={{ width: 70 }}>{bar.label}</span>
                  <div style={{ flex: 1, height: 10, background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", borderRadius: 99 }}>
                    <div style={{ width: `${Math.min(100, Math.round((bar.val / 2000) * 100))}%`, height: "100%", borderRadius: 99, background: bar.label === "Spike Row" ? "#f59e0b" : "#3b82f6", transition: "width 0.2s ease" }} />
                  </div>
                  <span>${bar.val}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 9. Artificial Intelligence & ML */}
      {categorySlug === "artificial-intelligence" && (
        <div className="skills-lab-shell">
          <div className="skills-lab-controls">
            <strong style={{ fontSize: 14 }}>Cosine Similarity &amp; Top-K RAG Explorer</strong>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className={`ws-btn ws-btn-sm ${mlQuery === "python" ? "ws-btn-accent" : ""}`} onClick={() => setMlQuery("python")}>
                Query: &ldquo;Python RAG worker&rdquo;
              </button>
              <button type="button" className={`ws-btn ws-btn-sm ${mlQuery === "design" ? "ws-btn-accent" : ""}`} onClick={() => setMlQuery("design")}>
                Query: &ldquo;CSS Design Tokens&rdquo;
              </button>
            </div>
            <label style={{ fontSize: 12.5 }}>
              Top-K Retrieved Chunks: <strong>{mlTopK}</strong>
              <input type="range" min={1} max={3} value={mlTopK} onChange={(e) => setMlTopK(Number(e.target.value))} style={{ width: "100%" }} />
            </label>
            <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" onClick={() => claimLabWin("Vector cosine ranking & RAG top-k inspected.")}>
              Confirm Vector Ranking ▶
            </button>
          </div>
          <div className="skills-lab-stage">
            {(mlQuery === "python"
              ? [{ name: "Python WebAssembly Worker", sim: 0.96 }, { name: "RAG Grounding Rules", sim: 0.84 }, { name: "CSS Design Tokens", sim: 0.19 }]
              : [{ name: "CSS Design Tokens", sim: 0.97 }, { name: "WCAG Color Contrast", sim: 0.81 }, { name: "Python WebAssembly Worker", sim: 0.18 }]
            )
              .slice(0, mlTopK)
              .map((doc, idx) => (
                <div key={doc.name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, padding: "6px 10px", borderRadius: 8, background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)" }}>
                  <span>#{idx + 1} {doc.name}</span>
                  <span className="ws-pill ws-pill-ok">cos = {doc.sim.toFixed(2)}</span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* 10. Cybersecurity */}
      {categorySlug === "cybersecurity" && (
        <div className="skills-lab-shell">
          <div className="skills-lab-controls">
            <strong style={{ fontSize: 14 }}>Defensive XSS &amp; URL Guardrails</strong>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={secEscaping} onChange={(e) => setSecEscaping(e.target.checked)} />
              Switch innerHTML → safe textContent rendering
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={secAllowlist} onChange={(e) => setSecAllowlist(e.target.checked)} />
              Block javascript: URLs with https:/http: allowlist
            </label>
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              onClick={() => {
                if (secEscaping && secAllowlist) {
                  claimLabWin("XSS & unsafe redirect vectors neutralized.");
                } else {
                  setCelebrationMsg("Enable both security guardrails to harden the test surface.");
                }
              }}
            >
              Verify Security Posture ▶
            </button>
          </div>
          <div className="skills-lab-stage">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Sandbox Status</span>
              <span className={`ws-pill ${secEscaping && secAllowlist ? "ws-pill-ok" : ""}`}>
                {secEscaping && secAllowlist ? "SECURED ✓" : "VULNERABLE ⚠"}
              </span>
            </div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              • Payload <code>&lt;img onerror=...&gt;</code>: {secEscaping ? "Neutralized as plain text" : "HTML sink exposed"}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              • Payload <code>javascript:alert(1)</code>: {secAllowlist ? "Blocked by URL allowlist" : "Unsafe scheme permitted"}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
