"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { CheckResult } from "./runners/PyodideRunner";

interface InteractiveField {
  key: string;
  label: string;
  type: "text" | "range" | "toggle" | "select";
  defaultValue: string | number | boolean;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  options?: { value: string; label: string }[];
}

interface InteractiveExerciseSpec {
  badge: string;
  title: string;
  subtitle: string;
  fields: InteractiveField[];
  renderPreview: (vals: Record<string, string | number | boolean>) => React.ReactNode;
  evaluate: (vals: Record<string, string | number | boolean>) => CheckResult[];
}

const EXERCISES: Record<string, InteractiveExerciseSpec> = {
  // ── AI Productivity & Prompt Engineering ────────────────────────────────
  "aip-prompt-builder": {
    badge: "Prompt Workbench",
    title: "Structured 4-Part Prompt Builder",
    subtitle: "Fill in each block below to compile a clear, reliable prompt.",
    fields: [
      { key: "role", label: "Role (Who should the AI act as?)", type: "text", defaultValue: "Senior Mentor", placeholder: "e.g. Senior Python Mentor" },
      { key: "context", label: "Context (What is the situation?)", type: "text", defaultValue: "Student is learning loops", placeholder: "Describe the background" },
      { key: "constraints", label: "Constraints (Rules to follow)", type: "text", defaultValue: "", placeholder: "e.g. Give 1 short hint without spoilers" },
      { key: "format", label: "Output Format", type: "select", defaultValue: "", options: [
        { value: "", label: "-- Choose Output Format --" },
        { value: "2 short bullet points", label: "2 short bullet points" },
        { value: "Strict JSON object", label: "Strict JSON object" },
        { value: "1-sentence summary + example", label: "1-sentence summary + example" },
      ] },
    ],
    renderPreview: (v) => (
      <pre style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, whiteSpace: "pre-wrap", color: "var(--text-primary)" }}>
        {[
          `ROLE: ${String(v.role || "").trim() || "(missing)"}`,
          `CONTEXT: ${String(v.context || "").trim() || "(missing)"}`,
          `CONSTRAINTS: ${String(v.constraints || "").trim() || "(add a guardrail rule)"}`,
          `FORMAT: ${String(v.format || "").trim() || "(select an output format)"}`,
        ].join("\n\n")}
      </pre>
    ),
    evaluate: (v) => [
      { id: "chk-role", label: "Role persona & Context provided", passed: String(v.role || "").trim().length >= 3 && String(v.context || "").trim().length >= 5 },
      { id: "chk-const", label: "Guardrail Constraint defined", passed: String(v.constraints || "").trim().length >= 5 },
      { id: "chk-fmt", label: "Explicit Output Format selected", passed: String(v.format || "").trim().length >= 3 },
    ],
  },
  "aip-json-schema": {
    badge: "Schema Validator",
    title: "AI Structured Output Rules",
    subtitle: "Toggle the schema checks needed so downstream apps never crash on missing fields.",
    fields: [
      { key: "reqSummary", label: "Require text summary field", type: "toggle", defaultValue: true },
      { key: "reqPriority", label: "Allow only priority: low | medium | high", type: "toggle", defaultValue: false },
      { key: "reqTags", label: "Require tags array list", type: "toggle", defaultValue: false },
    ],
    renderPreview: (v) => (
      <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 12.5 }}>
        <div>Sample AI output: <code>{`{ "summary": "Fix timeout", "priority": "urgent", "tags": ["auth"] }`}</code></div>
        <div className={`ws-pill ${v.reqPriority ? "ws-pill-ok" : ""}`} style={{ alignSelf: "flex-start" }}>
          {v.reqPriority ? "Blocked invalid priority 'urgent' ✓" : "Warning: unvalidated 'urgent' priority slipping through"}
        </div>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-s1", label: "Summary text rule enabled", passed: Boolean(v.reqSummary) },
      { id: "chk-s2", label: "Strict priority allowlist enabled", passed: Boolean(v.reqPriority) },
      { id: "chk-s3", label: "Tags array rule enabled", passed: Boolean(v.reqTags) },
    ],
  },
  "aip-few-shot": {
    badge: "Classifier Trainer",
    title: "Few-Shot Support Ticket Router",
    subtitle: "Assign the right label to each example so the model classifies new tickets accurately.",
    fields: [
      { key: "ex1", label: "'My invoice shows a duplicate charge' →", type: "select", defaultValue: "account", options: [
        { value: "billing", label: "billing" }, { value: "technical", label: "technical" }, { value: "account", label: "account" },
      ] },
      { key: "ex2", label: "'App crashes with error on launch' →", type: "select", defaultValue: "account", options: [
        { value: "billing", label: "billing" }, { value: "technical", label: "technical" }, { value: "account", label: "account" },
      ] },
      { key: "ex3", label: "'Please update my profile email' →", type: "select", defaultValue: "account", options: [
        { value: "billing", label: "billing" }, { value: "technical", label: "technical" }, { value: "account", label: "account" },
      ] },
    ],
    renderPreview: (v) => (
      <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5 }}>
        <div>• Duplicate invoice charge → <strong>{String(v.ex1)}</strong></div>
        <div>• App crash error → <strong>{String(v.ex2)}</strong></div>
        <div>• Update profile email → <strong>{String(v.ex3)}</strong></div>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-fs1", label: "Invoice ticket labeled 'billing'", passed: v.ex1 === "billing" },
      { id: "chk-fs2", label: "Crash ticket labeled 'technical'", passed: v.ex2 === "technical" },
      { id: "chk-fs3", label: "Profile email ticket labeled 'account'", passed: v.ex3 === "account" },
    ],
  },
  "aip-citation-audit": {
    badge: "Fact Verification",
    title: "Spotting Invented AI Numbers",
    subtitle: "Compare the trusted source note against the AI draft and flag unsupported numbers.",
    fields: [
      { key: "flag99", label: "Flag '99 free chats' as hallucinated", type: "toggle", defaultValue: false },
      { key: "flag40", label: "Flag '40% discount' as hallucinated", type: "toggle", defaultValue: false },
      { key: "keep11", label: "Keep '11 categories' as verified", type: "toggle", defaultValue: true },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 12.5, lineHeight: 1.6 }}>
        <div><strong>Trusted Source:</strong> Offers 11 categories and 20 free daily mentor chats.</div>
        <div style={{ marginTop: 6 }}>
          <strong>Audit Status:</strong> {v.flag99 && v.flag40 && v.keep11 ? "✓ Caught all 2 invented numbers cleanly" : "Review draft claims against source"}
        </div>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-h1", label: "Flagged ungrounded '99'", passed: Boolean(v.flag99) },
      { id: "chk-h2", label: "Flagged ungrounded '40%'", passed: Boolean(v.flag40) },
      { id: "chk-h3", label: "Preserved verified fact '11'", passed: Boolean(v.keep11) },
    ],
  },

  // ── Artificial Intelligence & ML ────────────────────────────────────────
  "ai-tokens": {
    badge: "AI Word Counter",
    title: "Interactive Token Estimator",
    subtitle: "Test how an AI model splits sentences into words and estimates token count (~1.3x).",
    fields: [
      { key: "sentence", label: "Try your own sentence", type: "text", defaultValue: "Learning practical AI skills is actually super fun today" },
      { key: "multiplier", label: "Token Multiplier (~1.3x words)", type: "range", defaultValue: 1.0, min: 1.0, max: 2.0, step: 0.1 },
    ],
    renderPreview: (v) => {
      const words = String(v.sentence || "").trim().split(/\s+/).filter(Boolean);
      const tokens = Math.round(words.length * Number(v.multiplier || 1));
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
          <div>Words detected: <strong>{words.length}</strong></div>
          <div>Estimated AI tokens (×{Number(v.multiplier).toFixed(1)}): <strong style={{ color: "#60a5fa" }}>{tokens} tokens</strong></div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {words.slice(0, 12).map((w, i) => <span key={i} className="ws-pill">{w}</span>)}
          </div>
        </div>
      );
    },
    evaluate: (v) => {
      const words = String(v.sentence || "").trim().split(/\s+/).filter(Boolean);
      const mult = Number(v.multiplier);
      return [
        { id: "chk-tok-w", label: "Sentence has at least 4 words", passed: words.length >= 4 },
        { id: "chk-tok-m", label: "Multiplier set to ~1.3x (1.2–1.4)", passed: mult >= 1.2 && mult <= 1.4 },
      ];
    },
  },
  "ai-cosine": {
    badge: "Topic Matcher",
    title: "Matching Questions to Helpful Guides",
    subtitle: "Pick the guide that shares the most keywords with 'learn python ai'.",
    fields: [
      { key: "picked", label: "Best Matching Topic Card", type: "select", defaultValue: "cooking_recipe", options: [
        { value: "cooking_recipe", label: "Pasta Cooking Recipe (0 shared words)" },
        { value: "python_ml_guide", label: "Python AI Starter Guide (2 shared words: python, ai)" },
        { value: "travel_blog", label: "Beach Travel Blog (0 shared words)" },
      ] },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 13 }}>
        Query: <strong>&ldquo;learn python ai&rdquo;</strong> → Selected: <strong>{String(v.picked)}</strong>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-ai-match", label: "Picked highest keyword-overlap guide (python_ml_guide)", passed: v.picked === "python_ml_guide" },
    ],
  },
  "ai-regression": {
    badge: "Price Predictor",
    title: "Simple Trend Line Prediction",
    subtitle: "Adjust rate per sq ft ($0.20k) and base price ($50k) so 1,000 sqft predicts $250k.",
    fields: [
      { key: "rate", label: "Price per sq ft ($k)", type: "range", defaultValue: 0.1, min: 0.1, max: 0.5, step: 0.05 },
      { key: "base", label: "Base fee ($k)", type: "range", defaultValue: 20, min: 0, max: 100, step: 10 },
    ],
    renderPreview: (v) => {
      const pred = 1000 * Number(v.rate) + Number(v.base);
      return (
        <div style={{ fontSize: 13 }}>
          Formula: <code>1000 × {Number(v.rate).toFixed(2)} + {Number(v.base)}</code> = <strong style={{ color: pred === 250 ? "#10b981" : "var(--text-primary)" }}>${pred.toFixed(0)}k</strong>
        </div>
      );
    },
    evaluate: (v) => {
      const pred = 1000 * Number(v.rate) + Number(v.base);
      return [
        { id: "chk-pred-250", label: "Predicts $250k for 1,000 sqft", passed: Math.abs(pred - 250) < 0.01 },
      ];
    },
  },
  "ai-rag": {
    badge: "RAG Grounding",
    title: "Trusted Notes Gatekeeper",
    subtitle: "Enable strict note checking so AI refuses to invent facts outside its knowledge base.",
    fields: [
      { key: "checkNotes", label: "Search Trusted Notes before answering", type: "toggle", defaultValue: true },
      { key: "refuseUnknown", label: "Say 'Not found in notes' when topic is missing", type: "toggle", defaultValue: false },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 12.5, lineHeight: 1.6 }}>
        <div>• Q: &ldquo;What runs Python?&rdquo; → <strong>{v.checkNotes ? "Python runs in browser worker ✓" : "Skipped notes"}</strong></div>
        <div>• Q: &ldquo;Weather on Mars?&rdquo; → <strong>{v.refuseUnknown ? "Not found in trusted notes ✓" : "⚠ Inventing unverified answer!"}</strong></div>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-r1", label: "Checks trusted notes first", passed: Boolean(v.checkNotes) },
      { id: "chk-r2", label: "Refuses ungrounded guesses safely", passed: Boolean(v.refuseUnknown) },
    ],
  },

  // ── Data Science ────────────────────────────────────────────────────────
  "ds-csv-clean": {
    badge: "Data Cleaning",
    title: "Filter Broken Prices From Orders",
    subtitle: "Toggle cleaning rules to exclude `'N/A'` and empty cells from the revenue sum.",
    fields: [
      { key: "dropNa", label: "Skip 'N/A' placeholder rows", type: "toggle", defaultValue: false },
      { key: "dropEmpty", label: "Skip blank cells", type: "toggle", defaultValue: false },
    ],
    renderPreview: (v) => {
      const rows = [
        { id: 1, val: "49.50", ok: true },
        { id: 2, val: "N/A", ok: !v.dropNa },
        { id: 3, val: "120.00", ok: true },
        { id: 4, val: "(blank)", ok: !v.dropEmpty },
        { id: 5, val: "30.50", ok: true },
      ];
      return (
        <div style={{ fontSize: 12.5 }}>
          <div>Rows remaining: <strong>{rows.filter((r) => r.ok).length}</strong> | Total: <strong>{v.dropNa && v.dropEmpty ? "$200.00 (Clean)" : "Contains broken text"}</strong></div>
        </div>
      );
    },
    evaluate: (v) => [
      { id: "chk-ds1", label: "Filters out 'N/A' rows", passed: Boolean(v.dropNa) },
      { id: "chk-ds2", label: "Filters out blank cells cleanly ($200.00 total)", passed: Boolean(v.dropEmpty) },
    ],
  },
  "ds-groupby": {
    badge: "Group-By Analytics",
    title: "Revenue by Segment Bucket",
    subtitle: "Inspect how raw transactions roll up by category.",
    fields: [
      { key: "groupCol", label: "Group transactions by column", type: "select", defaultValue: "none", options: [
        { value: "none", label: "-- Select Grouping Column --" },
        { value: "category", label: "category (Courses / Studios / Mentoring)" },
        { value: "id", label: "row_id (No grouping)" },
      ] },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 12.5 }}>
        {v.groupCol === "category" ? "Courses: $300 | Studios: $80 | Mentoring: $50" : "Ungrouped transaction list (4 individual rows)"}
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-grp", label: "Groups totals cleanly by 'category'", passed: v.groupCol === "category" },
    ],
  },
  "ds-joins": {
    badge: "Table Joins",
    title: "Matching Orders to User Plans",
    subtitle: "Join Orders with Users safely without crashing on missing IDs.",
    fields: [
      { key: "joinKey", label: "Matching Join Key", type: "select", defaultValue: "", options: [
        { value: "", label: "-- Pick Join Field --" },
        { value: "user_id", label: "user_id -> users.id" },
        { value: "amount", label: "amount" },
      ] },
      { key: "fallback", label: "Fallback to 'unknown' when user ID is missing", type: "toggle", defaultValue: false },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 12.5 }}>
        Order #3 (user u9 missing) → <strong>{v.joinKey === "user_id" && v.fallback ? "plan: 'unknown' (Safe ✓)" : "Key mismatch / missing fallback"}</strong>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-jk", label: "Matches on user_id", passed: v.joinKey === "user_id" },
      { id: "chk-jf", label: "Uses safe 'unknown' fallback", passed: Boolean(v.fallback) },
    ],
  },
  "ds-outliers": {
    badge: "Outlier Audit",
    title: "Separating Outliers From Typical Values",
    subtitle: "Lower the threshold cap below 1,950ms so the extreme spike is flagged.",
    fields: [
      { key: "cap", label: "Outlier Threshold Cap (ms)", type: "range", defaultValue: 2200, min: 200, max: 2500, step: 100 },
    ],
    renderPreview: (v) => {
      const cap = Number(v.cap);
      const flagged = [110, 120, 130, 125, 1950].filter((x) => x > cap);
      return <div style={{ fontSize: 13 }}>Cap: <strong>{cap}ms</strong> · Flagged Outliers: <strong>{flagged.length ? flagged.join(", ") + "ms" : "None"}</strong></div>;
    },
    evaluate: (v) => [
      { id: "chk-out", label: "Flags the 1,950ms spike cleanly (cap < 1,950)", passed: Number(v.cap) < 1950 && Number(v.cap) >= 200 },
    ],
  },

  // ── Cybersecurity ───────────────────────────────────────────────────────
  "sec-xss-escape": {
    badge: "XSS Defense",
    title: "Safe Comment Text Rendering",
    subtitle: "Switch rendering from unsafe HTML parsing to safe plain text so attack scripts never run.",
    fields: [
      { key: "mode", label: "Comment Rendering Mode", type: "select", defaultValue: "html", options: [
        { value: "html", label: "Unsafe HTML Sink (Vulnerable to <img onerror=...>)" },
        { value: "text", label: "Safe Plain Text (textContent — inert)" },
      ] },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 12.5 }}>
        Payload <code>&lt;img src=&quot;x&quot; onerror=&quot;alert(1)&quot;&gt;</code> →{" "}
        <strong style={{ color: v.mode === "text" ? "#34d399" : "#f87171" }}>
          {v.mode === "text" ? "Neutralized as plain text ✓" : "Script injection risk!"}
        </strong>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-xss", label: "Comment rendered safely as plain text", passed: v.mode === "text" },
    ],
  },
  "sec-safe-url": {
    badge: "Link Firewall",
    title: "Blocking Unsafe Link Schemes",
    subtitle: "Restrict outgoing links exclusively to `https:` and `http:`.",
    fields: [
      { key: "allowHttps", label: "Allow https: / http: links", type: "toggle", defaultValue: true },
      { key: "blockJs", label: "Block javascript: and data: links", type: "toggle", defaultValue: false },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 12.5 }}>
        <code>javascript:alert(1)</code> → <strong>{v.blockJs ? "BLOCKED ✓" : "Permitted (Unsafe)"}</strong>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-u1", label: "Allows safe HTTP/HTTPS links", passed: Boolean(v.allowHttps) },
      { id: "chk-u2", label: "Blocks javascript:/data: schemes", passed: Boolean(v.blockJs) },
    ],
  },
  "sec-password-policy": {
    badge: "Password Policy",
    title: "Minimum Password Length Rule",
    subtitle: "Raise the minimum length requirement to at least 12 characters.",
    fields: [
      { key: "minLen", label: "Minimum Required Characters", type: "range", defaultValue: 6, min: 4, max: 16, step: 1 },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 13 }}>
        Minimum Length: <strong>{String(v.minLen)} chars</strong> — {Number(v.minLen) >= 12 ? "Strong Policy ✓" : "Too easy to brute-force"}
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-pw", label: "Requires >= 12 character passwords", passed: Number(v.minLen) >= 12 },
    ],
  },
  "sec-log-triage": {
    badge: "Alert Triage",
    title: "Flagging Failed Login Bursts",
    subtitle: "Monitor only `401 Unauthorized` failures and set trigger threshold to 3.",
    fields: [
      { key: "only401", label: "Ignore 200 OK logins (count only 401 failures)", type: "toggle", defaultValue: false },
      { key: "thresh", label: "Alert Threshold (failed logins)", type: "range", defaultValue: 1, min: 1, max: 5, step: 1 },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 12.5 }}>
        Log Burst (198.51.100.4 has 3 failures) → <strong>{v.only401 && Number(v.thresh) === 3 ? "Flagged 198.51.100.4 cleanly ✓" : "Adjust filter & threshold = 3"}</strong>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-soc1", label: "Counts only 401 failures", passed: Boolean(v.only401) },
      { id: "chk-soc2", label: "Alert threshold tuned to 3 attempts", passed: Number(v.thresh) === 3 },
    ],
  },

  // ── No-Code Automation ──────────────────────────────────────────────────
  "nc-webhook-map": {
    badge: "Webhook Mapper",
    title: "Cleaning Incoming CRM Contacts",
    subtitle: "Enable trimming and email lowercasing before writing into CRM records.",
    fields: [
      { key: "trimName", label: "Trim extra spaces on Full Name", type: "toggle", defaultValue: false },
      { key: "lowerEmail", label: "Lowercase Email automatically", type: "toggle", defaultValue: false },
    ],
    renderPreview: (v) => (
      <pre style={{ margin: 0, fontSize: 12, color: "var(--text-primary)" }}>
        {JSON.stringify({ fullName: v.trimName ? "Maya Patel" : "  Maya Patel ", email: v.lowerEmail ? "maya@example.com" : " MAYA@Example.com " }, null, 2)}
      </pre>
    ),
    evaluate: (v) => [
      { id: "chk-w1", label: "Trims whitespace from name", passed: Boolean(v.trimName) },
      { id: "chk-w2", label: "Normalizes email to lowercase", passed: Boolean(v.lowerEmail) },
    ],
  },
  "nc-router": {
    badge: "Branch Router",
    title: "Priority Lead Routing Rules",
    subtitle: "Route 75-seat teams to Enterprise and 10+ seat or annual leads to Priority.",
    fields: [
      { key: "entSeats", label: "Enterprise Threshold (seats)", type: "range", defaultValue: 100, min: 20, max: 100, step: 5 },
      { key: "prioAnnual", label: "Route Annual plans to Priority Queue", type: "toggle", defaultValue: false },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 12.5 }}>
        75-seat lead → <strong>{Number(v.entSeats) <= 50 ? "Enterprise ✓" : "Priority"}</strong> · 2-seat annual → <strong>{v.prioAnnual ? "Priority ✓" : "Self-Serve"}</strong>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-r-ent", label: "Routes >= 50 seats to Enterprise", passed: Number(v.entSeats) <= 50 },
      { id: "chk-r-ann", label: "Routes Annual plans to Priority", passed: Boolean(v.prioAnnual) },
    ],
  },
  "nc-guardrails": {
    badge: "Error Guardrails",
    title: "Dead-Letter Batch Protection",
    subtitle: "Separate broken emails into a Dead-Letter queue instead of failing valid items.",
    fields: [
      { key: "requireAt", label: "Validate email contains '@'", type: "toggle", defaultValue: false },
      { key: "deadLetter", label: "Route invalid items to Dead-Letter Queue", type: "toggle", defaultValue: false },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 12.5 }}>
        Batch (3 items) → {v.requireAt && v.deadLetter ? "1 Processed safely, 2 isolated to Dead-Letter ✓" : "Batch risks crashing on invalid record"}
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-dl1", label: "Validates '@' format", passed: Boolean(v.requireAt) },
      { id: "chk-dl2", label: "Dead-Letter queue active", passed: Boolean(v.deadLetter) },
    ],
  },
  "nc-digest": {
    badge: "Pipeline Flow",
    title: "Multi-Step Urgent Digest Builder",
    subtitle: "Filter only urgent alerts and format each line cleanly as `[TYPE] Title`.",
    fields: [
      { key: "urgentOnly", label: "Filter step: Urgent alerts only", type: "toggle", defaultValue: false },
      { key: "prefixType", label: "Format step: Prepend [TYPE] badge", type: "toggle", defaultValue: false },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 12.5 }}>
        <div>{v.prefixType ? "[ALERT] Disk usage at 91%" : "Disk usage at 91%"}</div>
        {!v.urgentOnly && <div style={{ color: "#94a3b8" }}>• INFO: Daily backup ok (noisy info item)</div>}
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-dig1", label: "Filters out non-urgent noise", passed: Boolean(v.urgentOnly) },
      { id: "chk-dig2", label: "Formats [TYPE] prefix cleanly", passed: Boolean(v.prefixType) },
    ],
  },

  // ── UI/UX Design ────────────────────────────────────────────────────────
  "ux-tokens": {
    badge: "Token Workbench",
    title: "Spacing & Corner Radius Scale",
    subtitle: "Set card padding to >= 24px and border radius to >= 16px for airy visual rhythm.",
    fields: [
      { key: "pad", label: "Card Padding (px)", type: "range", defaultValue: 8, min: 8, max: 32, step: 4 },
      { key: "rad", label: "Corner Radius (px)", type: "range", defaultValue: 0, min: 0, max: 24, step: 4 },
    ],
    renderPreview: (v) => (
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-strong)", padding: `${v.pad}px`, borderRadius: `${v.rad}px` }}>
        <div style={{ fontSize: 11, color: "var(--accent)", fontWeight: 700 }}>UI TOKEN CARD</div>
        <div style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>Balanced Visual Rhythm</div>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-uxp", label: "Card padding >= 24px", passed: Number(v.pad) >= 24 },
      { id: "chk-uxr", label: "Corner radius >= 16px", passed: Number(v.rad) >= 16 },
    ],
  },
  "ux-contrast": {
    badge: "WCAG Contrast",
    title: "Accessible Button Color Pairing",
    subtitle: "Switch CTA text color to crisp white `#ffffff` to pass WCAG AA (6.7:1).",
    fields: [
      { key: "textCol", label: "Button Text Color", type: "select", defaultValue: "#475569", options: [
        { value: "#475569", label: "Slate Gray (#475569 — Low Contrast FAIL)" },
        { value: "#ffffff", label: "Crisp White (#ffffff — 6.7:1 AA PASS)" },
      ] },
    ],
    renderPreview: (v) => (
      <button type="button" style={{ background: "#1d4ed8", color: String(v.textCol), border: 0, borderRadius: 8, padding: "10px 18px", fontWeight: 700 }}>
        Primary Action Button
      </button>
    ),
    evaluate: (v) => [
      { id: "chk-wcag", label: "Button text achieves WCAG AA (>= 4.5:1)", passed: v.textCol === "#ffffff" },
    ],
  },
  "ux-pricing": {
    badge: "Layout & Hierarchy",
    title: "Plan Card Comparison Grid",
    subtitle: "Arrange plans side-by-side in a responsive Grid and highlight the Pro tier.",
    fields: [
      { key: "grid", label: "Use 2-Column Side-by-Side Grid", type: "toggle", defaultValue: false },
      { key: "highlight", label: "Highlight Featured Pro Border", type: "toggle", defaultValue: false },
    ],
    renderPreview: (v) => (
      <div style={{ display: "grid", gridTemplateColumns: v.grid ? "1fr 1fr" : "1fr", gap: 10 }}>
        <div style={{ padding: 10, borderRadius: 8, background: "var(--bg-card)", border: "1px solid var(--border-strong)" }}>Free ($0)</div>
        <div style={{ padding: 10, borderRadius: 8, background: "var(--bg-card)", border: v.highlight ? "2px solid var(--accent)" : "1px solid var(--border-strong)" }}>Pro ($12)</div>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-grid", label: "Responsive grid enabled", passed: Boolean(v.grid) },
      { id: "chk-hl", label: "Pro card visually highlighted", passed: Boolean(v.highlight) },
    ],
  },
  "ux-a11y-modal": {
    badge: "ARIA Interaction",
    title: "Accessible Panel Toggle State",
    subtitle: "Sync `aria-expanded` cleanly and enable keyboard `Escape` dismissal.",
    fields: [
      { key: "syncAria", label: "Sync aria-expanded on Toggle", type: "toggle", defaultValue: false },
      { key: "escClose", label: "Close panel when Escape key pressed", type: "toggle", defaultValue: false },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 12.5 }}>
        aria-expanded sync: <strong>{v.syncAria ? "ON ✓" : "OFF"}</strong> · Escape dismiss: <strong>{v.escClose ? "ON ✓" : "OFF"}</strong>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-ar1", label: "aria-expanded synced cleanly", passed: Boolean(v.syncAria) },
      { id: "chk-ar2", label: "Keyboard Escape closes panel", passed: Boolean(v.escClose) },
    ],
  },

  // ── Graphic Design ──────────────────────────────────────────────────────
  "gd-svg-grid": {
    badge: "Vector Canvas",
    title: "Geometric Brand Emblem Builder",
    subtitle: "Combine a ring shape with a crisp centered monogram on the vector canvas.",
    fields: [
      { key: "ring", label: "Include Vector Ring Shape", type: "toggle", defaultValue: false },
      { key: "mono", label: "Centered Monogram Text", type: "text", defaultValue: "LA" },
    ],
    renderPreview: (v) => (
      <svg width="110" height="110" viewBox="0 0 120 120">
        <rect width="120" height="120" rx="26" fill="#1e293b" />
        {v.ring && <circle cx="60" cy="60" r="40" fill="#3b82f6" />}
        <text x="60" y="67" textAnchor="middle" fill="#fff" fontSize="22" fontWeight="800">{String(v.mono || "LA")}</text>
      </svg>
    ),
    evaluate: (v) => [
      { id: "chk-gd1", label: "Vector ring layered cleanly", passed: Boolean(v.ring) },
      { id: "chk-gd2", label: "Monogram displayed", passed: String(v.mono || "").trim().length >= 1 },
    ],
  },
  "gd-palettes": {
    badge: "Color Harmony",
    title: "60-30-10 Brand Swatch System",
    subtitle: "Select a third Accent hex swatch to complete your 3-color brand identity.",
    fields: [
      { key: "accent", label: "Accent Highlight Color", type: "select", defaultValue: "", options: [
        { value: "", label: "-- Choose Accent Color --" },
        { value: "#f59e0b", label: "Amber Gold (#F59E0B)" },
        { value: "#10b981", label: "Emerald Mint (#10B981)" },
        { value: "#f43f5e", label: "Coral Rose (#F43F5E)" },
      ] },
    ],
    renderPreview: (v) => (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
        <div style={{ padding: 14, borderRadius: 8, background: "#0f172a", fontSize: 11 }}>Surface</div>
        <div style={{ padding: 14, borderRadius: 8, background: "#2563eb", fontSize: 11 }}>Primary</div>
        <div style={{ padding: 14, borderRadius: 8, background: String(v.accent || "#334155"), fontSize: 11 }}>{v.accent ? "Accent ✓" : "Pick Accent"}</div>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-pal", label: "3 balanced brand swatches active", passed: Boolean(v.accent) },
    ],
  },
  "gd-poster": {
    badge: "Poster Typography",
    title: "Display Headline Hierarchy",
    subtitle: "Scale the poster headline >= 36px and enable a depth gradient backdrop.",
    fields: [
      { key: "size", label: "Display Headline Size (px)", type: "range", defaultValue: 20, min: 18, max: 48, step: 2 },
      { key: "grad", label: "Enable Layered Gradient Background", type: "toggle", defaultValue: false },
    ],
    renderPreview: (v) => (
      <div style={{ padding: 20, borderRadius: 12, background: v.grad ? "linear-gradient(135deg, #1e1b4b, #0f172a)" : "#111827" }}>
        <div style={{ fontSize: 10, letterSpacing: "0.14em", color: "#60a5fa", fontWeight: 700 }}>DESIGN SUMMIT</div>
        <div style={{ fontSize: `${v.size}px`, fontWeight: 800, lineHeight: 1.08, marginTop: 4 }}>Visual Clarity</div>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-ps", label: "Display size >= 36px", passed: Number(v.size) >= 36 },
      { id: "chk-pg", label: "Gradient depth enabled", passed: Boolean(v.grad) },
    ],
  },
  "gd-customizer": {
    badge: "Live Theme Switcher",
    title: "Instant Brand Variant Preview",
    subtitle: "Switch between color swatches to inspect your emblem across themes.",
    fields: [
      { key: "swatch", label: "Pick Variant Swatch", type: "select", defaultValue: "#3b82f6", options: [
        { value: "#3b82f6", label: "Default Blue (#3B82F6)" },
        { value: "#10b981", label: "Emerald Variant (#10B981)" },
        { value: "#f43f5e", label: "Rose Variant (#F43F5E)" },
      ] },
    ],
    renderPreview: (v) => (
      <svg width="96" height="96" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="48" fill={String(v.swatch)} />
        <text x="60" y="66" textAnchor="middle" fill="#fff" fontWeight="700">BRAND</text>
      </svg>
    ),
    evaluate: (v) => [
      { id: "chk-sw", label: "Tested custom color variant cleanly", passed: v.swatch !== "#3b82f6" },
    ],
  },

  // ── Video Editing ───────────────────────────────────────────────────────
  "vid-storyboard": {
    badge: "Storyboard Cuts",
    title: "3-Beat Video Storyboard Sequencer",
    subtitle: "Preview all 3 storyboard beats (Hook, Demo, CTA) in sequence.",
    fields: [
      { key: "clip", label: "Active Timeline Clip", type: "select", defaultValue: "0", options: [
        { value: "0", label: "Clip 1: Visual Hook (3s)" },
        { value: "1", label: "Clip 2: Product Demo (18s)" },
        { value: "2", label: "Clip 3: Clear CTA (5s)" },
      ] },
    ],
    renderPreview: (v) => {
      const labels = ["01. Visual Hook (3s)", "02. Live Interactive Demo (18s)", "03. Next Step CTA (5s)"];
      return <div style={{ fontSize: 15, fontWeight: 700, padding: "12px 0" }}>{labels[Number(v.clip)]}</div>;
    },
    evaluate: (v) => [
      { id: "chk-vb", label: "Inspected Demo / CTA clip timing", passed: v.clip !== "0" },
    ],
  },
  "vid-captions": {
    badge: "Caption Timing",
    title: "Subtitle Timecode Alignment",
    subtitle: "Scrub the playhead into the 2.0s–4.0s window to inspect the middle caption cue.",
    fields: [
      { key: "sec", label: "Timeline Position (seconds)", type: "range", defaultValue: 0.5, min: 0, max: 6, step: 0.5 },
    ],
    renderPreview: (v) => {
      const t = Number(v.sec);
      const cue = t < 2 ? "Hook: Open interactive lab." : t < 4 ? "Demo: Adjust sliders visually." : "CTA: Save your daily win.";
      return <div style={{ fontSize: 14, fontWeight: 600 }}>[{t.toFixed(1)}s] {cue}</div>;
    },
    evaluate: (v) => [
      { id: "chk-vc", label: "Scrubbed to active mid-video cue (2.0s–4.0s)", passed: Number(v.sec) >= 2 && Number(v.sec) < 4 },
    ],
  },
  "vid-keyframes": {
    badge: "Motion Graphics",
    title: "Crisp Lower-Third Entrance",
    subtitle: "Set title slide-in duration to <= 0.5s so viewers read names effortlessly.",
    fields: [
      { key: "ms", label: "Entrance Duration (ms)", type: "range", defaultValue: 2000, min: 200, max: 2500, step: 100 },
    ],
    renderPreview: (v) => (
      <div style={{ padding: 12, borderLeft: "4px solid #3b82f6", background: "var(--bg-elevated)", color: "var(--text-primary)", borderRadius: 6, fontSize: 13 }}>
        <strong>Maya Lin</strong> · {v.ms}ms slide-in ({Number(v.ms) <= 500 ? "Crisp & readable ✓" : "Too slow — viewers wait"})
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-vk", label: "Snappy entrance duration <= 500ms", passed: Number(v.ms) <= 500 },
    ],
  },
  "vid-pacing": {
    badge: "Edit Pacing",
    title: "Timeline Cuts-Per-Minute Meter",
    subtitle: "Tighten total clip runtime <= 30s across 4 clips to reach >= 8 cuts/min.",
    fields: [
      { key: "totalSec", label: "Total 4-Clip Sequence Length (sec)", type: "range", defaultValue: 60, min: 15, max: 60, step: 5 },
    ],
    renderPreview: (v) => {
      const sec = Number(v.totalSec);
      const cpm = 4 / (sec / 60);
      return <div style={{ fontSize: 13 }}>4 clips in {sec}s → <strong>{cpm.toFixed(1)} cuts/min</strong></div>;
    },
    evaluate: (v) => [
      { id: "chk-vp", label: "Maintains energetic pacing (>= 8 cuts/min)", passed: (4 / (Number(v.totalSec) / 60)) >= 8 },
    ],
  },

  // ── Digital Marketing & SEO ─────────────────────────────────────────────
  "mkt-serp": {
    badge: "SERP Preview",
    title: "Search Title & Description Optimizer",
    subtitle: "Keep Title 30–60 chars and Meta Description 110–160 chars so Google doesn't cut off copy.",
    fields: [
      { key: "title", label: "SEO Page Title (30–60 chars)", type: "text", defaultValue: "Home" },
      { key: "desc", label: "Meta Description (110–160 chars)", type: "text", defaultValue: "Practice practical real-world skills interactively in your browser with guided labs, instant progress checks, and an AI companion." },
    ],
    renderPreview: (v) => (
      <div style={{ background: "#fff", color: "#111", padding: 12, borderRadius: 8 }}>
        <div style={{ color: "#1a0dab", fontSize: 15, fontWeight: 600 }}>{String(v.title)}</div>
        <div style={{ fontSize: 12, color: "#475569", marginTop: 4 }}>{String(v.desc)}</div>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-st", label: `Title length 30–60 chars (currently ${String(v.title).trim().length})`, passed: String(v.title).trim().length >= 30 && String(v.title).trim().length <= 60 },
      { id: "chk-sd", label: `Description 110–160 chars (currently ${String(v.desc).trim().length})`, passed: String(v.desc).trim().length >= 110 && String(v.desc).trim().length <= 160 },
    ],
  },
  "mkt-heading-seo": {
    badge: "On-Page SEO",
    title: "Semantic Heading & Image Alt Audit",
    subtitle: "Ensure 1 clear `<h1>` headline and descriptive image `alt` text.",
    fields: [
      { key: "useH1", label: "Convert Main Title to Semantic <h1>", type: "toggle", defaultValue: false },
      { key: "altText", label: "Hero Image Alt Text", type: "text", defaultValue: "" },
    ],
    renderPreview: (v) => (
      <div style={{ fontSize: 12.5 }}>
        H1 tag: <strong>{v.useH1 ? "Present ✓" : "Missing (using plain div)"}</strong> · Image Alt: <strong>{String(v.altText || "").trim() || "(empty)"}</strong>
      </div>
    ),
    evaluate: (v) => [
      { id: "chk-h1", label: "Single semantic <h1> active", passed: Boolean(v.useH1) },
      { id: "chk-alt", label: "Descriptive alt text (>= 5 chars)", passed: String(v.altText || "").trim().length >= 5 },
    ],
  },
  "mkt-utm": {
    badge: "UTM Generator",
    title: "Campaign Attribution Link Builder",
    subtitle: "Fill source, medium, and campaign tags to generate a clean tracking link.",
    fields: [
      { key: "source", label: "utm_source", type: "text", defaultValue: "newsletter" },
      { key: "medium", label: "utm_medium", type: "text", defaultValue: "" },
      { key: "campaign", label: "utm_campaign", type: "text", defaultValue: "" },
    ],
    renderPreview: (v) => (
      <code style={{ fontSize: 12, wordBreak: "break-all" }}>
        {`https://learningallied.world/skills?utm_source=${encodeURIComponent(String(v.source))}&utm_medium=${encodeURIComponent(String(v.medium))}&utm_campaign=${encodeURIComponent(String(v.campaign))}`}
      </code>
    ),
    evaluate: (v) => [
      { id: "chk-u1", label: "Source, medium, and campaign all filled cleanly", passed: Boolean(String(v.source).trim() && String(v.medium).trim() && String(v.campaign).trim()) },
    ],
  },
  "mkt-funnel": {
    badge: "Funnel Calculator",
    title: "Conversion Bottleneck Lab",
    subtitle: "Boost Paid-from-Signup rate >= 10% across 400 signups to hit 40+ paid users.",
    fields: [
      { key: "paidFromSignup", label: "Signup -> Paid Conversion (%)", type: "range", defaultValue: 4, min: 1, max: 25, step: 1 },
    ],
    renderPreview: (v) => {
      const paid = Math.round(400 * (Number(v.paidFromSignup) / 100));
      return <div style={{ fontSize: 13 }}>2,000 visitors → 400 signups (20%) → <strong>{paid} paid customers ({(paid / 20).toFixed(1)}% overall)</strong></div>;
    },
    evaluate: (v) => [
      { id: "chk-fn", label: "Paid-from-signup rate >= 10% (40+ paid)", passed: Number(v.paidFromSignup) >= 10 },
    ],
  },

  // ── Business & Entrepreneurship ─────────────────────────────────────────
  "biz-cac-ltv": {
    badge: "Unit Economics",
    title: "Achieving Healthy >= 3.0x LTV:CAC",
    subtitle: "Tune monthly subscription price or churn rate so LTV exceeds 3x acquisition cost ($50 CAC).",
    fields: [
      { key: "price", label: "Monthly Price ($)", type: "range", defaultValue: 10, min: 5, max: 50, step: 5 },
      { key: "churn", label: "Monthly Churn (%)", type: "range", defaultValue: 8, min: 2, max: 15, step: 1 },
    ],
    renderPreview: (v) => {
      const ltv = (Number(v.price) * 0.8) / (Number(v.churn) / 100);
      const ratio = ltv / 50;
      return <div style={{ fontSize: 13 }}>LTV: <strong>${ltv.toFixed(0)}</strong> | CAC: $50 | Ratio: <strong style={{ color: ratio >= 3 ? "#10b981" : "#d97706" }}>{ratio.toFixed(1)}x</strong></div>;
    },
    evaluate: (v) => {
      const ltv = (Number(v.price) * 0.8) / (Number(v.churn) / 100);
      return [{ id: "chk-ltv", label: "Reaches healthy >= 3.0x LTV:CAC ratio", passed: ltv / 50 >= 3 }];
    },
  },
  "biz-margin": {
    badge: "Pricing Margin",
    title: "Break-Even Subscribers",
    subtitle: "Adjust subscription price so you need <= 200 customers to cover $3,000 fixed monthly costs ($4 var cost).",
    fields: [
      { key: "price", label: "Monthly Subscription Price ($)", type: "range", defaultValue: 10, min: 6, max: 39, step: 1 },
    ],
    renderPreview: (v) => {
      const needed = Math.ceil(3000 / Math.max(1, Number(v.price) - 4));
      return <div style={{ fontSize: 13 }}>Margin per user: <strong>${Number(v.price) - 4}</strong> → Break-even: <strong>{needed} subscribers</strong></div>;
    },
    evaluate: (v) => {
      const needed = Math.ceil(3000 / Math.max(1, Number(v.price) - 4));
      return [{ id: "chk-be", label: "Break-even point <= 200 customers", passed: needed <= 200 }];
    },
  },
  "biz-runway": {
    badge: "Runway Forecast",
    title: "Extending Startup Cash Runway",
    subtitle: "Grow monthly revenue or trim expenses so runway reaches >= 12 months ($180k cash).",
    fields: [
      { key: "rev", label: "Monthly Revenue ($k)", type: "range", defaultValue: 8, min: 4, max: 28, step: 2 },
      { key: "exp", label: "Monthly Expenses ($k)", type: "range", defaultValue: 30, min: 15, max: 40, step: 3 },
    ],
    renderPreview: (v) => {
      const burn = Number(v.exp) - Number(v.rev);
      const runway = burn <= 0 ? Infinity : 180 / burn;
      return <div style={{ fontSize: 13 }}>Net Burn: <strong>${burn}k/mo</strong> | Runway: <strong>{runway === Infinity ? "Profitable (∞)" : `${runway.toFixed(1)} months`}</strong></div>;
    },
    evaluate: (v) => {
      const burn = Number(v.exp) - Number(v.rev);
      return [{ id: "chk-rw", label: "Runway >= 12 months (or default-alive)", passed: burn <= 0 || 180 / burn >= 12 }];
    },
  },
  "biz-cohort": {
    badge: "Retention Curve",
    title: "Reducing Churn Over 12 Months",
    subtitle: "Lower monthly churn to <= 5% so over half of a 1,000-user cohort remains after 1 year.",
    fields: [
      { key: "churn", label: "Monthly Churn Rate (%)", type: "range", defaultValue: 10, min: 2, max: 15, step: 1 },
    ],
    renderPreview: (v) => {
      const rem = Math.round(1000 * Math.pow(1 - Number(v.churn) / 100, 12));
      return <div style={{ fontSize: 13 }}>1,000 starting users → After 12 months: <strong>{rem} active users ({Math.round(rem / 10)}%)</strong></div>;
    },
    evaluate: (v) => {
      const rem = Math.round(1000 * Math.pow(1 - Number(v.churn) / 100, 12));
      return [{ id: "chk-coh", label: "Retains >= 500 users after 12 months (churn <= 5%)", passed: rem >= 500 }];
    },
  },
};

export function LessonInteractiveStudio({
  lessonId,
  categoryId,
  onChecksEvaluated,
}: {
  lessonId: string;
  categoryId: string;
  onChecksEvaluated: (results: CheckResult[]) => void;
}) {
  const spec = EXERCISES[lessonId];

  const initialValues = useMemo(() => {
    const out: Record<string, string | number | boolean> = {};
    if (spec) {
      for (const f of spec.fields) out[f.key] = f.defaultValue;
    }
    return out;
  }, [spec]);

  const [values, setValues] = useState<Record<string, string | number | boolean>>(initialValues);

  useEffect(() => {
    setValues(initialValues);
  }, [initialValues]);

  if (!spec) {
    return (
      <div className="skills-pane-header">
        <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
          Interactive exercise ready for {categoryId}.
        </span>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div className="skills-pane-header">
        <div>
          <span className="ws-pill ws-pill-accent">{spec.badge}</span>
          <strong style={{ marginLeft: 8, fontSize: 13.5, color: "var(--text-primary)" }}>
            {spec.title}
          </strong>
        </div>
        <button
          type="button"
          className="ws-btn ws-btn-primary ws-btn-sm"
          onClick={() => onChecksEvaluated(spec.evaluate(values))}
        >
          Check Step ▶
        </button>
      </div>

      <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
        <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
          {spec.subtitle}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {spec.fields.map((field) => {
            const val = values[field.key];
            if (field.type === "toggle") {
              return (
                <label key={field.key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--text-primary)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) => setValues((p) => ({ ...p, [field.key]: e.target.checked }))}
                  />
                  {field.label}
                </label>
              );
            }
            if (field.type === "range") {
              return (
                <label key={field.key} style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "var(--text-primary)" }}>
                  <span>
                    {field.label}: <strong>{String(val)}</strong>
                  </span>
                  <input
                    type="range"
                    min={field.min ?? 0}
                    max={field.max ?? 100}
                    step={field.step ?? 1}
                    value={Number(val)}
                    onChange={(e) => setValues((p) => ({ ...p, [field.key]: Number(e.target.value) }))}
                  />
                </label>
              );
            }
            if (field.type === "select") {
              return (
                <label key={field.key} style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "var(--text-primary)" }}>
                  <span>{field.label}</span>
                  <select
                    className="ws-input"
                    value={String(val)}
                    onChange={(e) => setValues((p) => ({ ...p, [field.key]: e.target.value }))}
                  >
                    {(field.options || []).map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </label>
              );
            }
            return (
              <label key={field.key} style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "var(--text-primary)" }}>
                <span>{field.label}</span>
                <input
                  type="text"
                  className="ws-input"
                  value={String(val || "")}
                  placeholder={field.placeholder}
                  onChange={(e) => setValues((p) => ({ ...p, [field.key]: e.target.value }))}
                />
              </label>
            );
          })}
        </div>

        <div
          style={{
            padding: 14,
            borderRadius: 10,
            background: "var(--bg-elevated)",
            color: "var(--text-primary)",
            border: "1px solid var(--border-strong)",
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 6 }}>
            Live Interactive Result
          </div>
          {spec.renderPreview(values)}
        </div>
      </div>
    </div>
  );
}
