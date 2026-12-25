"use client";

import React, { useEffect, useState } from "react";
import {
  NODE_HEADER_SWATCHES,
  makeNbId,
  type ConceptCard,
  type LinkedKnowledgeItem,
  type NotebookNode,
  type NotebookRecord,
  type NotebookVersionSnapshot,
} from "./types";

export function ConceptCardEditor({
  card,
  onChange,
  onRemove,
  onAddToCanvas,
}: {
  card: ConceptCard;
  onChange: (patch: Partial<ConceptCard>) => void;
  onRemove: () => void;
  onAddToCanvas: (card: ConceptCard) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [relInput, setRelInput] = useState("");

  const addRelated = () => {
    const val = relInput.trim();
    if (!val) return;
    if (!card.related.includes(val)) {
      onChange({ related: [...card.related, val] });
    }
    setRelInput("");
  };

  return (
    <div className="nbs-concept-card">
      <div
        className="nbs-concept-header"
        style={{ background: `${card.color}28`, borderBottomColor: `${card.color}44` }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: 3,
              background: card.color,
              flexShrink: 0,
            }}
          />
          <input
            value={card.title}
            onChange={(e) => onChange({ title: e.target.value })}
            aria-label="Concept title"
            style={{
              background: "transparent",
              border: "none",
              outline: "none",
              fontWeight: 700,
              fontSize: 13.5,
              color: "var(--text-primary)",
              width: "100%",
              minWidth: 0,
            }}
          />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button type="button" className="nbs-tool-btn" onClick={() => onAddToCanvas(card)} title="Place on visual canvas">
            → Canvas
          </button>
          <button type="button" className="nbs-tool-btn" onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Collapse" : "Expand"}
          </button>
          <button type="button" className="nbs-tool-btn" onClick={onRemove} aria-label="Delete concept card">
            ×
          </button>
        </div>
      </div>

      {expanded ? (
        <div className="nbs-concept-body">
          <div className="nbs-concept-grid">
            <div className="nbs-concept-field">
              <label>Definition</label>
              <textarea
                className="nbs-concept-textarea"
                value={card.definition}
                onChange={(e) => onChange({ definition: e.target.value })}
                placeholder="Crisp one-sentence definition…"
              />
            </div>
            <div className="nbs-concept-field">
              <label>Explanation</label>
              <textarea
                className="nbs-concept-textarea"
                value={card.explanation}
                onChange={(e) => onChange({ explanation: e.target.value })}
                placeholder="Intuition, how it works & why it matters…"
              />
            </div>
          </div>

          <div className="nbs-concept-grid">
            <div className="nbs-concept-field">
              <label>Examples</label>
              <textarea
                className="nbs-concept-textarea"
                value={card.examples}
                onChange={(e) => onChange({ examples: e.target.value })}
                placeholder="Concrete real-world examples…"
              />
            </div>
            <div className="nbs-concept-field">
              <label>Active-Recall Questions</label>
              <textarea
                className="nbs-concept-textarea"
                value={card.questions}
                onChange={(e) => onChange({ questions: e.target.value })}
                placeholder="Questions to test understanding…"
              />
            </div>
          </div>

          <div className="nbs-concept-grid">
            <div className="nbs-concept-field">
              <label>References</label>
              <input
                className="nbs-concept-input"
                value={card.references}
                onChange={(e) => onChange({ references: e.target.value })}
                placeholder="Docs, book chapter, or URL…"
              />
            </div>
            <div className="nbs-concept-field">
              <label>Personal Notes</label>
              <input
                className="nbs-concept-input"
                value={card.notes}
                onChange={(e) => onChange({ notes: e.target.value })}
                placeholder="Connections or reminders…"
              />
            </div>
          </div>

          <div className="nbs-concept-field">
            <label>Related Concepts (e.g. Python → Backend → Full-Stack)</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              {card.related.map((rel, i) => (
                <span
                  key={`${rel}-${i}`}
                  className="nbs-link-chip"
                  style={{ fontSize: 11.5 }}
                >
                  <span>{rel}</span>
                  <button
                    type="button"
                    onClick={() => onChange({ related: card.related.filter((_, idx) => idx !== i) })}
                    style={{ border: "none", background: "transparent", cursor: "pointer", color: "var(--text-muted)", padding: 0 }}
                    aria-label={`Remove ${rel}`}
                  >
                    ×
                  </button>
                </span>
              ))}
              <input
                className="nbs-concept-input"
                style={{ width: 160, height: 26, fontSize: 11.5 }}
                value={relInput}
                onChange={(e) => setRelInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addRelated();
                  }
                }}
                placeholder="+ Add relation & Enter"
              />
              <span style={{ flex: 1 }} />
              <div className="nbs-swatch-row">
                {NODE_HEADER_SWATCHES.slice(0, 5).map((sw) => (
                  <button
                    key={sw.color}
                    type="button"
                    className={`nbs-swatch ${card.color === sw.color ? "is-active" : ""}`}
                    style={{ width: 15, height: 15, background: sw.color }}
                    onClick={() => onChange({ color: sw.color })}
                    title={sw.label}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export interface PlanTaskDraft {
  id: string;
  title: string;
  detail: string;
  completed: boolean;
}

export function ConvertToPlanModal({
  open,
  title,
  content,
  nodes,
  suggestedType,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  content: string;
  nodes: NotebookNode[];
  suggestedType: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    planTitle: string;
    planType: string;
    objective: string;
    tasks: PlanTaskDraft[];
  }) => void;
}) {
  const [planTitle, setPlanTitle] = useState(title);
  const [planType, setPlanType] = useState(suggestedType || "project_plan");
  const [objective, setObjective] = useState("");
  const [tasks, setTasks] = useState<PlanTaskDraft[]>([]);
  const [newTask, setNewTask] = useState("");

  useEffect(() => {
    if (!open) return;
    setPlanTitle(title || "Notebook Plan");
    setPlanType(suggestedType || "project_plan");
    setObjective(
      content.replace(/[#*_`>-]+/g, " ").trim().slice(0, 180) ||
        `Structured execution plan from "${title}"`
    );

    const drafts: PlanTaskDraft[] = [];
    for (const line of (content || "").split(/\r?\n/)) {
      const m = line.match(/^\s*(?:[-*]\s*\[([ xX])\]|\d+\.)\s+(.+)$/);
      if (m && m[2]?.trim()) {
        drafts.push({
          id: makeNbId("pt"),
          title: m[2].trim().slice(0, 150),
          detail: "",
          completed: Boolean(m[1] && m[1].toLowerCase() === "x"),
        });
      }
    }
    for (const node of nodes) {
      if (["milestone", "process", "idea"].includes(node.type) && drafts.length < 16) {
        if (!drafts.some((d) => d.title.toLowerCase() === node.label.toLowerCase())) {
          drafts.push({
            id: makeNbId("pt"),
            title: node.label.slice(0, 150),
            detail: node.detail || "",
            completed: false,
          });
        }
      }
    }
    if (drafts.length === 0) {
      drafts.push({
        id: makeNbId("pt"),
        title: `Outline milestones for "${title}"`,
        detail: "",
        completed: false,
      });
    }
    setTasks(drafts);
  }, [open, title, content, nodes, suggestedType]);

  if (!open) return null;

  return (
    <div
      className="ws-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Convert Notebook to Plan"
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}
    >
      <div className="ws-modal" style={{ maxWidth: 620, width: "100%", maxHeight: "86vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Convert to Tracked Plan</h3>
            <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
              Review and edit the extracted plan before saving it to /plan. Your notebook stays linked as the source.
            </p>
          </div>
          <button type="button" className="nbs-icon-btn" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 160px", gap: 10 }}>
            <div className="ws-field-group">
              <label className="ws-label">Plan Title</label>
              <input className="ws-input" value={planTitle} onChange={(e) => setPlanTitle(e.target.value)} />
            </div>
            <div className="ws-field-group">
              <label className="ws-label">Type</label>
              <select className="ws-select" value={planType} onChange={(e) => setPlanType(e.target.value)}>
                <option value="project_plan">Project Plan</option>
                <option value="roadmap">Roadmap</option>
                <option value="goal_plan">Goal Plan</option>
                <option value="schedule">Schedule</option>
                <option value="strategy">Strategy</option>
                <option value="task_plan">Task List</option>
              </select>
            </div>
          </div>

          <div className="ws-field-group">
            <label className="ws-label">Objective</label>
            <textarea
              className="ws-textarea"
              rows={2}
              style={{ minHeight: 58 }}
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
            />
          </div>

          <div className="ws-field-group">
            <label className="ws-label">Milestones &amp; Tasks ({tasks.length})</label>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 240, overflowY: "auto" }}>
              {tasks.map((task, idx) => (
                <div
                  key={task.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "6px 8px",
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                    background: "var(--bg-input)",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={task.completed}
                    onChange={() =>
                      setTasks((prev) =>
                        prev.map((t) => (t.id === task.id ? { ...t, completed: !t.completed } : t))
                      )
                    }
                  />
                  <input
                    value={task.title}
                    onChange={(e) =>
                      setTasks((prev) =>
                        prev.map((t) => (t.id === task.id ? { ...t, title: e.target.value } : t))
                      )
                    }
                    style={{
                      flex: 1,
                      background: "transparent",
                      border: "none",
                      outline: "none",
                      color: "var(--text-primary)",
                      fontSize: 13,
                    }}
                  />
                  <button
                    type="button"
                    className="nbs-tool-btn"
                    onClick={() => setTasks((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove task"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <input
                className="ws-input"
                placeholder="Add another milestone or task…"
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newTask.trim()) {
                    e.preventDefault();
                    setTasks((prev) => [
                      ...prev,
                      { id: makeNbId("pt"), title: newTask.trim(), detail: "", completed: false },
                    ]);
                    setNewTask("");
                  }
                }}
              />
              <button
                type="button"
                className="ws-btn"
                onClick={() => {
                  if (!newTask.trim()) return;
                  setTasks((prev) => [
                    ...prev,
                    { id: makeNbId("pt"), title: newTask.trim(), detail: "", completed: false },
                  ]);
                  setNewTask("");
                }}
              >
                Add
              </button>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, paddingTop: 6 }}>
            <button type="button" className="ws-btn" disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="ws-btn ws-btn-primary"
              disabled={busy || !planTitle.trim()}
              onClick={() =>
                onConfirm({
                  planTitle: planTitle.trim(),
                  planType,
                  objective: objective.trim(),
                  tasks,
                })
              }
            >
              {busy ? "Creating Plan…" : "Approve & Save to /plan"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function VersionHistoryModal({
  open,
  versions,
  onClose,
  onRestore,
  onSaveSnapshot,
}: {
  open: boolean;
  versions: NotebookVersionSnapshot[];
  onClose: () => void;
  onRestore: (v: NotebookVersionSnapshot) => void;
  onSaveSnapshot: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="ws-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Version history"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="ws-modal" style={{ maxWidth: 480, width: "100%" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Version History</h3>
          <button type="button" className="nbs-icon-btn" onClick={onClose}>×</button>
        </div>
        <div style={{ marginBottom: 12 }}>
          <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" onClick={onSaveSnapshot}>
            + Save Snapshot Now
          </button>
        </div>
        {versions.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
            Snapshots are saved automatically as you edit and whenever you click Save Snapshot.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 300, overflowY: "auto" }}>
            {versions.map((v) => (
              <div
                key={v.id}
                style={{
                  padding: "10px 12px",
                  borderRadius: 9,
                  border: "1px solid var(--border)",
                  background: "var(--bg-input)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {v.title}
                  </div>
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                    {new Date(v.savedAt).toLocaleString()} · {v.nodes.length} nodes · {v.content.length} chars
                  </div>
                </div>
                <button type="button" className="ws-btn ws-btn-sm" onClick={() => onRestore(v)}>
                  Restore
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function LinkKnowledgeModal({
  open,
  notebooks,
  onClose,
  onAddLink,
}: {
  open: boolean;
  notebooks: NotebookRecord[];
  onClose: () => void;
  onAddLink: (item: LinkedKnowledgeItem) => void;
}) {
  const [kind, setKind] = useState<LinkedKnowledgeItem["kind"]>("notebook");
  const [title, setTitle] = useState("");
  const [href, setHref] = useState("");

  if (!open) return null;

  return (
    <div
      className="ws-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Connect knowledge item"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="ws-modal" style={{ maxWidth: 460, width: "100%" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Connect to Knowledge Graph</h3>
          <button type="button" className="nbs-icon-btn" onClick={onClose}>×</button>
        </div>

        <div style={{ display: "grid", gap: 10 }}>
          <div className="ws-field-group">
            <label className="ws-label">Connection Type</label>
            <select
              className="ws-select"
              value={kind}
              onChange={(e) => {
                const k = e.target.value as LinkedKnowledgeItem["kind"];
                setKind(k);
                if (k === "course") setHref("/course");
                else if (k === "plan") setHref("/plan");
                else setHref("");
              }}
            >
              <option value="notebook">Notebook Page</option>
              <option value="concept">Concept</option>
              <option value="flowchart">Flowchart</option>
              <option value="plan">Plan</option>
              <option value="course">Course Chapter</option>
              <option value="project">Project</option>
            </select>
          </div>

          {kind === "notebook" && notebooks.length > 0 ? (
            <div className="ws-field-group">
              <label className="ws-label">Quick-link existing page</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, maxHeight: 110, overflowY: "auto" }}>
                {notebooks.slice(0, 12).map((nb) => (
                  <button
                    key={nb.id}
                    type="button"
                    className="ws-btn ws-btn-sm"
                    onClick={() => {
                      onAddLink({
                        id: makeNbId("lnk"),
                        kind: "notebook",
                        title: nb.title,
                        href: `/notebook?id=${nb.id}`,
                      });
                      onClose();
                    }}
                  >
                    {nb.title}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="ws-field-group">
            <label className="ws-label">Title</label>
            <input
              className="ws-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Python Functions Chapter or Backend Plan"
            />
          </div>
          <div className="ws-field-group">
            <label className="ws-label">Internal Path (optional)</label>
            <input
              className="ws-input"
              value={href}
              onChange={(e) => setHref(e.target.value)}
              placeholder="/course or /plan/..."
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button type="button" className="ws-btn" onClick={onClose}>Cancel</button>
            <button
              type="button"
              className="ws-btn ws-btn-primary"
              disabled={!title.trim()}
              onClick={() => {
                onAddLink({
                  id: makeNbId("lnk"),
                  kind,
                  title: title.trim(),
                  href: href.startsWith("/") ? href : null,
                });
                setTitle("");
                setHref("");
                onClose();
              }}
            >
              Add Connection
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
