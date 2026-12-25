"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import { WorkspaceTopbar, ErrorBanner } from "./UiPrimitives";
import { MarkdownView } from "./MarkdownView";

export type NotebookNodeType = "concept" | "process" | "decision" | "idea" | "milestone" | "note";

export interface NotebookNode {
  id: string;
  type: NotebookNodeType;
  label: string;
  detail: string;
  x: number;
  y: number;
  width?: number | null;
  height?: number | null;
  color?: string | null;
}

export interface NotebookEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface NotebookPlanSuggestion {
  detected: boolean;
  reason: string;
  suggestedType: string;
  items: string[];
}

export interface NotebookRecord {
  id: string;
  title: string;
  content: string;
  summary: string;
  tags: string[];
  nodes?: NotebookNode[];
  edges?: NotebookEdge[];
  viewport?: { x: number; y: number; zoom: number };
  nodeCount?: number;
  edgeCount?: number;
  planSuggestion: NotebookPlanSuggestion | null;
  linkedPlanId: string | null;
  linkedPlanTitle: string | null;
  updatedAt: string | null;
}

const NODE_TYPE_META: Record<NotebookNodeType, { label: string; border: string; badge: string }> = {
  concept: { label: "Concept", border: "#6366f1", badge: "C" },
  process: { label: "Process", border: "#0ea5e9", badge: "P" },
  decision: { label: "Decision", border: "#f59e0b", badge: "D" },
  idea: { label: "Idea", border: "#10b981", badge: "I" },
  milestone: { label: "Milestone", border: "#ec4899", badge: "M" },
  note: { label: "Note", border: "#71717a", badge: "N" },
};

const NODE_WIDTH = 176;
const NODE_HEIGHT = 76;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function NotebookWorkspace({ compact = false }: { compact?: boolean }) {
  const searchParams = useSearchParams();
  const initialId = compact ? "" : searchParams?.get("id") || "";

  const [list, setList] = useState<NotebookRecord[]>([]);
  const [activeId, setActiveId] = useState<string>(initialId);
  const [title, setTitle] = useState("Untitled Notebook");
  const [content, setContent] = useState("");
  const [nodes, setNodes] = useState<NotebookNode[]>([]);
  const [edges, setEdges] = useState<NotebookEdge[]>([]);
  const [viewport, setViewport] = useState({ x: 0, y: 0, zoom: 1 });
  const [planSuggestion, setPlanSuggestion] = useState<NotebookPlanSuggestion | null>(null);
  const [linkedPlanId, setLinkedPlanId] = useState<string | null>(null);
  const [linkedPlanTitle, setLinkedPlanTitle] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [savingState, setSavingState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");
  const [viewMode, setViewMode] = useState<"split" | "write" | "canvas">("split");

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [selectedText, setSelectedText] = useState("");

  // User-adjustable layout & editor size preferences (persisted in localStorage)
  const [splitPct, setSplitPct] = useState(50);
  const [editorHeight, setEditorHeight] = useState<number | null>(null); // null = fill pane
  const [editorFontSize, setEditorFontSize] = useState(14.5);
  const [sidebarWidth, setSidebarWidth] = useState(220);
  const [aiDrawerWidth, setAiDrawerWidth] = useState(300);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("la-nb-layout-prefs-v1");
      if (!raw) return;
      const p = JSON.parse(raw);
      if (Number.isFinite(Number(p.splitPct))) setSplitPct(Math.max(20, Math.min(80, Number(p.splitPct))));
      if (Number.isFinite(Number(p.editorHeight))) setEditorHeight(Math.max(120, Math.min(1200, Number(p.editorHeight))));
      if (Number.isFinite(Number(p.editorFontSize))) setEditorFontSize(Math.max(12, Math.min(22, Number(p.editorFontSize))));
      if (Number.isFinite(Number(p.sidebarWidth))) setSidebarWidth(Math.max(150, Math.min(360, Number(p.sidebarWidth))));
      if (Number.isFinite(Number(p.aiDrawerWidth))) setAiDrawerWidth(Math.max(220, Math.min(480, Number(p.aiDrawerWidth))));
    } catch {}
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "la-nb-layout-prefs-v1",
        JSON.stringify({ splitPct, editorHeight, editorFontSize, sidebarWidth, aiDrawerWidth })
      );
    } catch {}
  }, [splitPct, editorHeight, editorFontSize, sidebarWidth, aiDrawerWidth]);

  // AI drawer state
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMode, setAiMode] = useState<"explain" | "improve" | "expand" | "summarize" | "reorganize" | "generate_diagram">("explain");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiResult, setAiResult] = useState("");
  const [aiMeta, setAiMeta] = useState<{ model?: string | null; provider?: string | null; usageSource?: string } | null>(null);

  // Convert-to-plan dialog
  const [converting, setConverting] = useState(false);
  const [convertNotice, setConvertNotice] = useState("");

  // Dragging refs
  const dragRef = useRef<{
    kind: "node" | "node-resize" | "pan";
    nodeId?: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  const loadNotebook = useCallback(async (id: string) => {
    setError("");
    try {
      const res = await workspaceRequest<{ notebook: NotebookRecord }>("notebook", {
        query: { id },
      });
      const nb = res.notebook;
      setActiveId(nb.id);
      setTitle(nb.title || "Untitled Notebook");
      setContent(nb.content || "");
      setNodes(Array.isArray(nb.nodes) ? nb.nodes : []);
      setEdges(Array.isArray(nb.edges) ? nb.edges : []);
      setViewport(nb.viewport || { x: 0, y: 0, zoom: 1 });
      setPlanSuggestion(nb.planSuggestion || null);
      setLinkedPlanId(nb.linkedPlanId || null);
      setLinkedPlanTitle(nb.linkedPlanTitle || null);
      setSelectedNodeId(null);
      setConnectFromId(null);
      dirtyRef.current = false;
      setSavingState("saved");
    } catch (err: any) {
      setError(err?.message || "Failed to load notebook.");
    }
  }, []);

  const createNotebook = useCallback(async (seedTitle = "Untitled Notebook") => {
    setError("");
    try {
      const res = await workspaceRequest<{ notebook: NotebookRecord }>("notebook", {
        method: "POST",
        body: {
          action: "create_notebook",
          title: seedTitle,
          content: "",
          nodes: [
            { id: makeId("nd"), type: "concept", label: "Core Idea", detail: "Start connecting thoughts here.", x: 120, y: 120 },
          ],
          edges: [],
        },
      });
      const nb = res.notebook;
      setList((prev) => [nb, ...prev.filter((item) => item.id !== nb.id)]);
      setActiveId(nb.id);
      setTitle(nb.title);
      setContent(nb.content);
      setNodes(nb.nodes || []);
      setEdges(nb.edges || []);
      setViewport(nb.viewport || { x: 0, y: 0, zoom: 1 });
      setPlanSuggestion(nb.planSuggestion || null);
      setLinkedPlanId(null);
      setLinkedPlanTitle(null);
      dirtyRef.current = false;
      setSavingState("saved");
    } catch (err: any) {
      setError(err?.message || "Could not create notebook.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await workspaceRequest<{ notebooks: NotebookRecord[] }>("notebook", {
          query: { limit: 30 },
        });
        if (!active) return;
        const items = res.notebooks || [];
        setList(items);
        const targetId = initialId || items[0]?.id || "";
        if (targetId) {
          await loadNotebook(targetId);
        } else {
          await createNotebook("My Thinking Notebook");
        }
      } catch (err: any) {
        if (active) setError(err?.message || "Failed to initialize Notebook.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialId, loadNotebook, createNotebook]);

  const flushSave = useCallback(async () => {
    if (!activeId || !dirtyRef.current) return;
    dirtyRef.current = false;
    setSavingState("saving");
    try {
      const res = await workspaceRequest<{ notebook: NotebookRecord }>("notebook", {
        method: "POST",
        body: {
          action: "save_notebook",
          id: activeId,
          title,
          content,
          nodes,
          edges,
          viewport,
        },
      });
      const updated = res.notebook;
      setPlanSuggestion(updated.planSuggestion || null);
      setLinkedPlanId(updated.linkedPlanId || null);
      setLinkedPlanTitle(updated.linkedPlanTitle || null);
      setList((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, title: updated.title, summary: updated.summary, updatedAt: updated.updatedAt } : item))
      );
      setSavingState("saved");
    } catch (err: any) {
      dirtyRef.current = true;
      setSavingState("error");
      setError(err?.message || "Autosave failed.");
    }
  }, [activeId, title, content, nodes, edges, viewport]);

  const scheduleSave = useCallback(() => {
    if (!activeId) return;
    dirtyRef.current = true;
    setSavingState("saving");
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void flushSave();
    }, 850);
  }, [activeId, flushSave]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  const addNode = (type: NotebookNodeType) => {
    const idx = nodes.length;
    const x = Math.round(90 + (idx % 3) * 205);
    const y = Math.round(90 + Math.floor(idx / 3) * 115);
    const newNode: NotebookNode = {
      id: makeId("nd"),
      type,
      label: `New ${NODE_TYPE_META[type].label}`,
      detail: "",
      x,
      y,
    };
    setNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(newNode.id);
    scheduleSave();
  };

  const updateSelectedNode = (patch: Partial<NotebookNode>) => {
    if (!selectedNodeId) return;
    setNodes((prev) => prev.map((n) => (n.id === selectedNodeId ? { ...n, ...patch } : n)));
    scheduleSave();
  };

  const deleteSelectedNode = () => {
    if (!selectedNodeId) return;
    const target = selectedNodeId;
    setNodes((prev) => prev.filter((n) => n.id !== target));
    setEdges((prev) => prev.filter((e) => e.from !== target && e.to !== target));
    setSelectedNodeId(null);
    if (connectFromId === target) setConnectFromId(null);
    scheduleSave();
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: NotebookNode) => {
    e.stopPropagation();
    if (connectFromId && connectFromId !== node.id) {
      const from = connectFromId;
      const to = node.id;
      setEdges((prev) => {
        if (prev.some((ed) => ed.from === from && ed.to === to)) return prev;
        return [...prev, { id: makeId("ed"), from, to, label: "" }];
      });
      setConnectFromId(null);
      scheduleSave();
      return;
    }
    setSelectedNodeId(node.id);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = {
      kind: "node",
      nodeId: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x,
      origY: node.y,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset?.canvasBg) return;
    setSelectedNodeId(null);
    dragRef.current = {
      kind: "pan",
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: viewport.x,
      origY: viewport.y,
    };
  };

  const handleNodeResizePointerDown = (e: React.PointerEvent, node: NotebookNode) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedNodeId(node.id);
    const parent = (e.currentTarget as HTMLElement).parentElement;
    parent?.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      kind: "node-resize",
      nodeId: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.width || NODE_WIDTH,
      origY: node.height || NODE_HEIGHT,
    };
  };

  const startPaneResize = (kind: "split" | "sidebar" | "ai", e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const origSidebar = sidebarWidth;
    const origAi = aiDrawerWidth;
    const gridRect = gridRef.current?.getBoundingClientRect();

    const onMove = (ev: PointerEvent) => {
      if (kind === "split" && gridRect && gridRect.width > 0) {
        const pct = ((ev.clientX - gridRect.left) / gridRect.width) * 100;
        setSplitPct(Math.max(20, Math.min(80, Math.round(pct * 10) / 10)));
      } else if (kind === "sidebar") {
        setSidebarWidth(Math.max(150, Math.min(360, Math.round(origSidebar + (ev.clientX - startX)))));
      } else if (kind === "ai") {
        setAiDrawerWidth(Math.max(220, Math.min(480, Math.round(origAi - (ev.clientX - startX)))));
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.cursor = "";
    };
    document.body.style.cursor = "col-resize";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startClientX) / (drag.kind === "pan" ? 1 : viewport.zoom);
    const dy = (e.clientY - drag.startClientY) / (drag.kind === "pan" ? 1 : viewport.zoom);
    if (drag.kind === "node" && drag.nodeId) {
      const nextX = Math.max(-1200, Math.min(1800, Math.round(drag.origX + dx)));
      const nextY = Math.max(-800, Math.min(1200, Math.round(drag.origY + dy)));
      setNodes((prev) => prev.map((n) => (n.id === drag.nodeId ? { ...n, x: nextX, y: nextY } : n)));
    } else if (drag.kind === "node-resize" && drag.nodeId) {
      const nextW = Math.max(120, Math.min(460, Math.round(drag.origX + dx)));
      const nextH = Math.max(60, Math.min(320, Math.round(drag.origY + dy)));
      setNodes((prev) => prev.map((n) => (n.id === drag.nodeId ? { ...n, width: nextW, height: nextH } : n)));
    } else if (drag.kind === "pan") {
      setViewport((prev) => ({ ...prev, x: Math.round(drag.origX + dx), y: Math.round(drag.origY + dy) }));
    }
  };

  const handleCanvasPointerUp = () => {
    if (dragRef.current) {
      dragRef.current = null;
      scheduleSave();
    }
  };

  const applyFormat = (prefix: string, suffix = "") => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || "text";
    const next = content.slice(0, start) + prefix + selected + suffix + content.slice(end);
    setContent(next);
    scheduleSave();
  };

  const captureSelection = () => {
    const el = textareaRef.current;
    if (!el) return;
    const sel = content.slice(el.selectionStart, el.selectionEnd).trim();
    if (sel) setSelectedText(sel);
  };

  const runAiAssist = async () => {
    if (!activeId || aiBusy) return;
    if (dirtyRef.current) await flushSave();
    setAiBusy(true);
    setAiResult("");
    setAiMeta(null);
    setError("");
    try {
      const res = await workspaceRequest<{
        mode: string;
        text: string;
        diagram?: { nodes: NotebookNode[]; edges: NotebookEdge[] };
        model?: string | null;
        provider?: string | null;
        usageSource?: string;
      }>("notebook", {
        method: "POST",
        body: {
          action: "ai_assist",
          id: activeId,
          mode: aiMode,
          selectedText,
          selectedNode,
          prompt: aiPrompt,
        },
      });
      if (res.diagram && res.diagram.nodes?.length) {
        setNodes((prev) => [...prev, ...res.diagram!.nodes]);
        setEdges((prev) => [...prev, ...res.diagram!.edges]);
        setAiResult(`Added ${res.diagram.nodes.length} nodes and ${res.diagram.edges.length} connections to your canvas.`);
        scheduleSave();
      } else {
        setAiResult(res.text || "No response generated.");
      }
      setAiMeta({ model: res.model, provider: res.provider, usageSource: res.usageSource });
      window.dispatchEvent(new CustomEvent("la:credits-updated"));
    } catch (err: any) {
      setError(err?.message || "Notebook AI request failed.");
    } finally {
      setAiBusy(false);
    }
  };

  const handleConvertToPlan = async () => {
    if (!activeId || converting) return;
    if (dirtyRef.current) await flushSave();
    setConverting(true);
    setConvertNotice("");
    setError("");
    try {
      const res = await workspaceRequest<{
        planId: string;
        planTitle: string;
        taskCount?: number;
        alreadyLinked?: boolean;
      }>("notebook", {
        method: "POST",
        body: {
          action: "convert_to_plan",
          id: activeId,
          planTitle: title,
          planType: planSuggestion?.suggestedType || "project_plan",
        },
      });
      setLinkedPlanId(res.planId);
      setLinkedPlanTitle(res.planTitle);
      setPlanSuggestion(null);
      setConvertNotice(
        res.alreadyLinked
          ? `Already synced with plan "${res.planTitle}".`
          : `Converted into plan "${res.planTitle}" (${res.taskCount || 1} tasks).`
      );
    } catch (err: any) {
      setError(err?.message || "Could not convert notebook to plan.");
    } finally {
      setConverting(false);
    }
  };

  const handleDeleteNotebook = async () => {
    if (!activeId) return;
    try {
      await workspaceRequest("notebook", { method: "POST", body: { action: "delete_notebook", id: activeId } });
      const remaining = list.filter((item) => item.id !== activeId);
      setList(remaining);
      if (remaining[0]) {
        await loadNotebook(remaining[0].id);
      } else {
        await createNotebook("Untitled Notebook");
      }
    } catch (err: any) {
      setError(err?.message || "Could not delete notebook.");
    }
  };

  const saveLabel =
    savingState === "saving"
      ? "Saving…"
      : savingState === "saved"
      ? "Saved"
      : savingState === "error"
      ? "Save error"
      : "Ready";

  return (
    <div className={compact ? "" : "ws-shell"} style={compact ? { display: "flex", flexDirection: "column", height: "100%", minHeight: 520 } : undefined}>
      {!compact ? (
        <WorkspaceTopbar
          breadcrumbs={[
            { label: "Workspace", href: "/home" },
            { label: "Notebook" },
          ]}
          actions={
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{saveLabel}</span>
              <button
                type="button"
                className="ws-btn ws-btn-sm"
                onClick={() => void createNotebook("Untitled Notebook")}
              >
                + New
              </button>
              <button
                type="button"
                className="ws-btn ws-btn-sm"
                onClick={() => setAiOpen((v) => !v)}
              >
                {aiOpen ? "Hide AI" : "Notebook AI"}
              </button>
              <button
                type="button"
                className="ws-btn ws-btn-primary ws-btn-sm"
                onClick={() => void handleConvertToPlan()}
                disabled={converting || !activeId}
              >
                {linkedPlanId ? "Open Linked Plan" : converting ? "Converting…" : "Convert to Plan"}
              </button>
            </div>
          }
        />
      ) : null}

      <div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
        {/* Left Notebook list (desktop only when not compact) */}
        {!compact ? (
          <aside className="nb-sidebar" style={{ width: sidebarWidth }}>
            <div style={{ padding: "12px 14px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Notebooks
              </span>
              <button type="button" className="ws-btn ws-btn-sm" onClick={() => void createNotebook("Untitled Notebook")}>
                New
              </button>
            </div>
            <div style={{ overflowY: "auto", flex: 1, padding: 8 }}>
              {list.map((nb) => (
                <button
                  key={nb.id}
                  type="button"
                  onClick={() => {
                    void flushSave().then(() => loadNotebook(nb.id));
                  }}
                  className={`nb-list-item ${nb.id === activeId ? "is-active" : ""}`}
                >
                  <div style={{ fontSize: 13, fontWeight: 600, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {nb.title}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2, textAlign: "left" }}>
                    {nb.nodeCount ?? 0} nodes{nb.linkedPlanId ? " · Linked Plan" : ""}
                  </div>
                </button>
              ))}
            </div>
          </aside>
        ) : null}

        {!compact ? (
          <div
            className="nb-resizer-v nb-desktop-only"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize notebooks sidebar"
            title="Drag to resize sidebar (double-click to reset)"
            onPointerDown={(e) => startPaneResize("sidebar", e)}
            onDoubleClick={() => setSidebarWidth(220)}
          />
        ) : null}

        {/* Main Workspace */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
          {error ? <div style={{ padding: "10px 14px 0" }}><ErrorBanner message={error} /></div> : null}

          {convertNotice ? (
            <div
              style={{
                margin: "10px 14px 0",
                padding: "9px 14px",
                borderRadius: 10,
                border: "1px solid var(--green, #10b981)",
                background: "var(--green-soft, rgba(16,185,129,0.1))",
                fontSize: 12.5,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
              }}
            >
              <span>{convertNotice}</span>
              {linkedPlanId ? (
                <Link href={`/plan/${linkedPlanId}`} style={{ fontWeight: 600, color: "var(--text-primary)", textDecoration: "underline" }}>
                  Open Plan →
                </Link>
              ) : null}
            </div>
          ) : null}

          {planSuggestion?.detected && !linkedPlanId ? (
            <div
              style={{
                margin: "10px 14px 0",
                padding: "10px 14px",
                borderRadius: 10,
                border: "1px solid var(--border-strong)",
                background: "var(--bg-elevated)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div style={{ fontSize: 12.5 }}>
                <strong>Plan detected:</strong> {planSuggestion.reason}{" "}
                <span style={{ color: "var(--text-muted)" }}>
                  Turn it into a tracked plan inside /plan without losing this notebook.
                </span>
              </div>
              <button
                type="button"
                className="ws-btn ws-btn-primary ws-btn-sm"
                onClick={() => void handleConvertToPlan()}
                disabled={converting}
              >
                {converting ? "Converting…" : "Convert to Plan"}
              </button>
            </div>
          ) : null}

          {/* Title + Mode bar */}
          <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border)", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                scheduleSave();
              }}
              aria-label="Notebook title"
              placeholder="Untitled Notebook"
              style={{
                flex: "1 1 200px",
                minWidth: 0,
                background: "transparent",
                border: "none",
                outline: "none",
                fontSize: "1.15rem",
                fontWeight: 600,
                color: "var(--text-primary)",
              }}
            />

            <div style={{ display: "inline-flex", border: "1px solid var(--border)", borderRadius: 999, padding: 2, background: "var(--bg-elevated)" }}>
              {(["write", "split", "canvas"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setViewMode(m)}
                  style={{
                    border: "none",
                    borderRadius: 999,
                    padding: "4px 11px",
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: "pointer",
                    background: viewMode === m ? "var(--btn-primary-bg)" : "transparent",
                    color: viewMode === m ? "var(--btn-primary-fg)" : "var(--text-secondary)",
                  }}
                >
                  {m === "write" ? "Write" : m === "canvas" ? "Canvas" : "Split"}
                </button>
              ))}
            </div>

            {compact ? (
              <button type="button" className="ws-btn ws-btn-sm" onClick={() => setAiOpen((v) => !v)}>
                AI
              </button>
            ) : null}

            {linkedPlanId ? (
              <Link href={`/plan/${linkedPlanId}`} className="ws-btn ws-btn-sm">
                Plan: {linkedPlanTitle || "Open"} →
              </Link>
            ) : null}

            {!compact ? (
              <button type="button" className="ws-btn ws-btn-sm" onClick={() => void handleDeleteNotebook()} title="Delete notebook">
                Delete
              </button>
            ) : null}
          </div>

          {loading ? (
            <div style={{ padding: 28, color: "var(--text-muted)", fontSize: 13.5 }}>Loading notebook workspace…</div>
          ) : (
            <div
              ref={gridRef}
              className={`nb-grid nb-mode-${viewMode}`}
              style={
                viewMode === "split"
                  ? { gridTemplateColumns: `minmax(180px, ${splitPct}%) 6px minmax(200px, 1fr)` }
                  : undefined
              }
            >
              {/* Rich-Text / Markdown Editor */}
              {viewMode !== "canvas" ? (
                <div className="nb-editor-pane">
                  <div className="nb-toolbar">
                    <button type="button" className="nb-tool-btn" onClick={() => applyFormat("## ")} title="Heading">H2</button>
                    <button type="button" className="nb-tool-btn" onClick={() => applyFormat("**", "**")} title="Bold"><strong>B</strong></button>
                    <button type="button" className="nb-tool-btn" onClick={() => applyFormat("*", "*")} title="Italic"><em>I</em></button>
                    <button type="button" className="nb-tool-btn" onClick={() => applyFormat("- [ ] ")} title="Checklist">☐ Task</button>
                    <button type="button" className="nb-tool-btn" onClick={() => applyFormat("> ")} title="Quote">❝</button>
                    <button type="button" className="nb-tool-btn" onClick={() => applyFormat("`", "`")} title="Code">&lt;/&gt;</button>
                    <span className="nb-divider" />
                    <button
                      type="button"
                      className="nb-tool-btn"
                      title="Smaller text"
                      aria-label="Decrease text size"
                      onClick={() => setEditorFontSize((s) => Math.max(12, Number((s - 1).toFixed(1))))}
                    >
                      A−
                    </button>
                    <button
                      type="button"
                      className="nb-tool-btn"
                      title="Larger text"
                      aria-label="Increase text size"
                      onClick={() => setEditorFontSize((s) => Math.min(22, Number((s + 1).toFixed(1))))}
                    >
                      A+
                    </button>
                    <button
                      type="button"
                      className="nb-tool-btn"
                      title="Compact text area height"
                      onClick={() => setEditorHeight(160)}
                      style={editorHeight === 160 ? { background: "var(--btn-primary-bg)", color: "var(--btn-primary-fg)" } : undefined}
                    >
                      S
                    </button>
                    <button
                      type="button"
                      className="nb-tool-btn"
                      title="Medium text area height"
                      onClick={() => setEditorHeight(320)}
                      style={editorHeight === 320 ? { background: "var(--btn-primary-bg)", color: "var(--btn-primary-fg)" } : undefined}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      className="nb-tool-btn"
                      title="Fill pane height"
                      onClick={() => setEditorHeight(null)}
                      style={editorHeight === null ? { background: "var(--btn-primary-bg)", color: "var(--btn-primary-fg)" } : undefined}
                    >
                      Full
                    </button>
                    <span style={{ flex: 1 }} />
                    <button
                      type="button"
                      className="nb-tool-btn"
                      onClick={() => {
                        captureSelection();
                        setAiOpen(true);
                      }}
                    >
                      Ask AI
                    </button>
                  </div>
                  <div style={{ flex: 1, minHeight: 0, overflow: "auto", display: "flex", flexDirection: "column" }}>
                    <textarea
                      ref={textareaRef}
                      value={content}
                      onChange={(e) => {
                        setContent(e.target.value);
                        scheduleSave();
                      }}
                      onMouseUp={(e) => {
                        captureSelection();
                        const h = Math.round((e.currentTarget as HTMLTextAreaElement).offsetHeight);
                        if (editorHeight !== null && Math.abs(h - editorHeight) > 8) {
                          setEditorHeight(Math.max(120, Math.min(1200, h)));
                        }
                      }}
                      onKeyUp={captureSelection}
                      placeholder="Write freely, outline a project, sketch a study timetable, or select text to ask AI to explain, expand, summarize, or turn into a diagram…"
                      className="nb-textarea"
                      style={{
                        fontSize: editorFontSize,
                        ...(editorHeight !== null
                          ? { height: editorHeight, flex: "0 0 auto" }
                          : { flex: 1 }),
                      }}
                    />
                  </div>
                </div>
              ) : null}

              {viewMode === "split" ? (
                <div
                  className="nb-resizer-v nb-desktop-only"
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize editor and canvas"
                  title="Drag to resize editor / canvas (double-click to reset)"
                  onPointerDown={(e) => startPaneResize("split", e)}
                  onDoubleClick={() => setSplitPct(50)}
                />
              ) : null}

              {/* Interactive Visual Diagram Canvas */}
              {viewMode !== "write" ? (
                <div className="nb-canvas-pane">
                  <div className="nb-toolbar" style={{ flexWrap: "wrap" }}>
                    {(Object.keys(NODE_TYPE_META) as NotebookNodeType[]).map((type) => (
                      <button key={type} type="button" className="nb-tool-btn" onClick={() => addNode(type)}>
                        + {NODE_TYPE_META[type].label}
                      </button>
                    ))}
                    <span style={{ flex: 1 }} />
                    <button
                      type="button"
                      className="nb-tool-btn"
                      onClick={() => setViewport((v) => ({ ...v, zoom: Math.max(0.5, Number((v.zoom - 0.1).toFixed(2))) }))}
                      aria-label="Zoom out"
                    >
                      −
                    </button>
                    <span style={{ fontSize: 11, color: "var(--text-muted)", minWidth: 36, textAlign: "center" }}>
                      {Math.round(viewport.zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      className="nb-tool-btn"
                      onClick={() => setViewport((v) => ({ ...v, zoom: Math.min(1.8, Number((v.zoom + 0.1).toFixed(2))) }))}
                      aria-label="Zoom in"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className="nb-tool-btn"
                      onClick={() => setViewport({ x: 0, y: 0, zoom: 1 })}
                    >
                      Reset
                    </button>
                  </div>

                  {connectFromId ? (
                    <div style={{ padding: "6px 12px", fontSize: 12, background: "var(--accent-soft)", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between" }}>
                      <span>Click another node to create a connector.</span>
                      <button type="button" className="nb-tool-btn" onClick={() => setConnectFromId(null)}>Cancel</button>
                    </div>
                  ) : null}

                  <div
                    className="nb-canvas-surface"
                    data-canvas-bg="1"
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerUp}
                  >
                    <div
                      data-canvas-bg="1"
                      style={{
                        position: "absolute",
                        inset: 0,
                        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
                        transformOrigin: "0 0",
                      }}
                    >
                      {/* Connectors */}
                      <svg
                        width="2200"
                        height="1400"
                        style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none", overflow: "visible" }}
                      >
                        <defs>
                          <marker id="nb-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                            <path d="M0,0 L8,4 L0,8 Z" fill="var(--nb-edge)" />
                          </marker>
                        </defs>
                        {edges.map((edge) => {
                          const from = nodes.find((n) => n.id === edge.from);
                          const to = nodes.find((n) => n.id === edge.to);
                          if (!from || !to) return null;
                          const fw = from.width || NODE_WIDTH;
                          const fh = from.height || NODE_HEIGHT;
                          const tw = to.width || NODE_WIDTH;
                          const th = to.height || NODE_HEIGHT;
                          const x1 = from.x + fw / 2;
                          const y1 = from.y + fh / 2;
                          const x2 = to.x + tw / 2;
                          const y2 = to.y + th / 2;
                          const mx = (x1 + x2) / 2;
                          const my = (y1 + y2) / 2;
                          return (
                            <g key={edge.id}>
                              <path
                                d={`M ${x1} ${y1} Q ${mx} ${y1}, ${x2} ${y2}`}
                                fill="none"
                                stroke="var(--nb-edge)"
                                strokeWidth="1.8"
                                markerEnd="url(#nb-arrow)"
                              />
                              {edge.label ? (
                                <text
                                  x={mx}
                                  y={my - 4}
                                  fontSize="11"
                                  fill="var(--text-secondary)"
                                  textAnchor="middle"
                                >
                                  {edge.label}
                                </text>
                              ) : null}
                            </g>
                          );
                        })}
                      </svg>

                      {/* Nodes */}
                      {nodes.map((node) => {
                        const meta = NODE_TYPE_META[node.type] || NODE_TYPE_META.concept;
                        const isSelected = node.id === selectedNodeId;
                        const isConnectSource = node.id === connectFromId;
                        return (
                          <div
                            key={node.id}
                            role="button"
                            tabIndex={0}
                            onPointerDown={(e) => handleNodePointerDown(e, node)}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedNodeId(node.id);
                            }}
                            style={{
                              position: "absolute",
                              left: node.x,
                              top: node.y,
                              width: node.width || NODE_WIDTH,
                              minHeight: node.height || NODE_HEIGHT,
                              height: node.height || undefined,
                              padding: "9px 11px",
                              borderRadius: 12,
                              background: "var(--nb-node-bg)",
                              border: `1.5px solid ${isConnectSource ? "#10b981" : isSelected ? meta.border : "var(--nb-node-border)"}`,
                              boxShadow: isSelected ? `0 0 0 2px ${meta.border}33` : "var(--shadow-sm)",
                              cursor: "grab",
                              userSelect: "none",
                              touchAction: "none",
                              overflow: "hidden",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                              <span
                                style={{
                                  width: 18,
                                  height: 18,
                                  borderRadius: 6,
                                  background: meta.border,
                                  color: "#fff",
                                  fontSize: 10,
                                  fontWeight: 700,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexShrink: 0,
                                }}
                              >
                                {meta.badge}
                              </span>
                              <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {node.label}
                              </span>
                            </div>
                            {node.detail ? (
                              <div style={{ fontSize: 11.2, color: "var(--text-secondary)", lineHeight: 1.35, overflow: "hidden" }}>
                                {node.detail}
                              </div>
                            ) : null}
                            {isSelected ? (
                              <div
                                role="presentation"
                                title="Drag to resize node"
                                onPointerDown={(e) => handleNodeResizePointerDown(e, node)}
                                style={{
                                  position: "absolute",
                                  right: 3,
                                  bottom: 3,
                                  width: 12,
                                  height: 12,
                                  cursor: "nwse-resize",
                                  borderRight: `2px solid ${meta.border}`,
                                  borderBottom: `2px solid ${meta.border}`,
                                  borderBottomRightRadius: 4,
                                  opacity: 0.85,
                                }}
                              />
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Selected Node Inspector */}
                  {selectedNode ? (
                    <div className="nb-inspector">
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <select
                          value={selectedNode.type}
                          onChange={(e) => updateSelectedNode({ type: e.target.value as NotebookNodeType })}
                          className="ws-select"
                          style={{ width: "auto", padding: "5px 8px", fontSize: 12 }}
                        >
                          {(Object.keys(NODE_TYPE_META) as NotebookNodeType[]).map((t) => (
                            <option key={t} value={t}>{NODE_TYPE_META[t].label}</option>
                          ))}
                        </select>
                        <input
                          className="ws-input"
                          style={{ flex: "1 1 140px", padding: "5px 8px", fontSize: 12.5 }}
                          value={selectedNode.label}
                          onChange={(e) => updateSelectedNode({ label: e.target.value })}
                          placeholder="Node label"
                        />
                        <button
                          type="button"
                          className="ws-btn ws-btn-sm"
                          onClick={() => setConnectFromId(selectedNode.id)}
                        >
                          Connect →
                        </button>
                        <button
                          type="button"
                          className="ws-btn ws-btn-sm"
                          onClick={() => {
                            setAiOpen(true);
                            setAiMode("explain");
                          }}
                        >
                          Explain
                        </button>
                        <button
                          type="button"
                          className="ws-btn ws-btn-sm"
                          onClick={deleteSelectedNode}
                        >
                          Remove
                        </button>
                      </div>
                      <input
                        className="ws-input"
                        style={{ marginTop: 6, padding: "5px 8px", fontSize: 12 }}
                        value={selectedNode.detail}
                        onChange={(e) => updateSelectedNode({ detail: e.target.value })}
                        placeholder="Optional detail or explanation…"
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Context-Aware Notebook AI Drawer */}
        {aiOpen ? (
          <>
            <div
              className="nb-resizer-v nb-desktop-only"
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize Notebook AI drawer"
              title="Drag to resize AI panel (double-click to reset)"
              onPointerDown={(e) => startPaneResize("ai", e)}
              onDoubleClick={() => setAiDrawerWidth(300)}
            />
            <aside className="nb-ai-drawer" style={{ width: aiDrawerWidth }}>
            <div style={{ padding: "12px 14px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 13 }}>Notebook AI</strong>
              <button type="button" className="nb-tool-btn" onClick={() => setAiOpen(false)}>Close</button>
            </div>
            <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10, overflowY: "auto", flex: 1 }}>
              <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                Context: {selectedNode ? `Node "${selectedNode.label}"` : selectedText ? "Selected text excerpt" : "Entire notebook"}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {(
                  [
                    ["explain", "Explain"],
                    ["improve", "Improve"],
                    ["expand", "Expand"],
                    ["summarize", "Summarize"],
                    ["reorganize", "Reorganize"],
                    ["generate_diagram", "Create Diagram"],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAiMode(m)}
                    className="nb-tool-btn"
                    style={{
                      background: aiMode === m ? "var(--btn-primary-bg)" : undefined,
                      color: aiMode === m ? "var(--btn-primary-fg)" : undefined,
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                rows={3}
                placeholder="Optional instruction (e.g. 'focus on beginner clarity')…"
                className="ws-textarea"
                style={{ fontSize: 12.5, minHeight: 70 }}
              />
              <button
                type="button"
                className="ws-btn ws-btn-primary ws-btn-sm"
                onClick={() => void runAiAssist()}
                disabled={aiBusy}
              >
                {aiBusy ? "Thinking…" : "Run with Notebook Context"}
              </button>

              {aiResult ? (
                <div style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 10, background: "var(--bg-card)", fontSize: 12.5 }}>
                  <MarkdownView content={aiResult} />
                  {aiMode !== "generate_diagram" ? (
                    <button
                      type="button"
                      className="ws-btn ws-btn-sm"
                      style={{ marginTop: 8 }}
                      onClick={() => {
                        setContent((prev) => `${prev.trim()}\n\n${aiResult}`.trim());
                        scheduleSave();
                      }}
                    >
                      Insert into Notebook
                    </button>
                  ) : null}
                  {aiMeta ? (
                    <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 6 }}>
                      {[aiMeta.provider, aiMeta.model].filter(Boolean).join(" · ")} · {aiMeta.usageSource === "actual" ? "Actual tokens" : "Estimated tokens"}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </aside>
          </>
        ) : null}
      </div>

      <style jsx>{`
        .nb-sidebar {
          width: 220px;
          border-right: 1px solid var(--border);
          background: var(--bg-sidebar);
          display: flex;
          flex-direction: column;
          flex-shrink: 0;
        }
        .nb-list-item {
          width: 100%;
          padding: 9px 10px;
          border-radius: 9px;
          border: 1px solid transparent;
          background: transparent;
          color: var(--text-primary);
          cursor: pointer;
          margin-bottom: 4px;
        }
        .nb-list-item:hover {
          background: var(--bg-hover);
        }
        .nb-list-item.is-active {
          background: var(--bg-active);
          border-color: var(--border-strong);
        }
        .nb-grid {
          flex: 1;
          min-height: 0;
          display: grid;
          grid-template-columns: 1fr 1fr;
          overflow: hidden;
        }
        .nb-mode-write,
        .nb-mode-canvas {
          grid-template-columns: 1fr;
        }
        .nb-editor-pane {
          display: flex;
          flex-direction: column;
          min-height: 0;
          border-right: 1px solid var(--border);
          background: var(--bg-base);
        }
        .nb-canvas-pane {
          display: flex;
          flex-direction: column;
          min-height: 0;
          background: var(--nb-canvas-bg);
        }
        .nb-toolbar {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 8px 12px;
          border-bottom: 1px solid var(--border);
          background: var(--bg-elevated);
          overflow-x: auto;
        }
        .nb-tool-btn {
          padding: 4px 8px;
          border-radius: 7px;
          border: 1px solid var(--border);
          background: var(--bg-card);
          color: var(--text-primary);
          font-size: 11.5px;
          font-weight: 500;
          cursor: pointer;
          white-space: nowrap;
        }
        .nb-tool-btn:hover {
          border-color: var(--border-hover);
        }
        .nb-textarea {
          width: 100%;
          min-height: 120px;
          resize: vertical;
          border: none;
          border-bottom: 1px solid var(--border-subtle);
          outline: none;
          padding: 16px 20px;
          background: var(--bg-base);
          color: var(--text-primary);
          font-family: var(--font-sans);
          font-size: 14.5px;
          line-height: 1.65;
          box-sizing: border-box;
        }
        .nb-divider {
          width: 1px;
          height: 16px;
          background: var(--border-strong);
          margin: 0 2px;
          flex-shrink: 0;
        }
        .nb-resizer-v {
          width: 6px;
          cursor: col-resize;
          background: transparent;
          border-left: 1px solid var(--border);
          flex-shrink: 0;
          transition: background 0.14s ease;
          touch-action: none;
        }
        .nb-resizer-v:hover {
          background: var(--accent-soft, rgba(99, 102, 241, 0.22));
        }
        .nb-canvas-surface {
          position: relative;
          flex: 1;
          min-height: 300px;
          overflow: hidden;
          background-color: var(--nb-canvas-bg);
          background-image: radial-gradient(var(--nb-dot) 1.2px, transparent 1.2px);
          background-size: 22px 22px;
          cursor: grab;
        }
        .nb-inspector {
          padding: 10px 12px;
          border-top: 1px solid var(--border);
          background: var(--bg-elevated);
        }
        .nb-ai-drawer {
          width: 300px;
          border-left: 1px solid var(--border);
          background: var(--bg-sidebar);
          display: flex;
          flex-direction: column;
          flex-shrink: 0;
        }
        @media (max-width: 960px) {
          .nb-sidebar,
          .nb-desktop-only {
            display: none !important;
          }
          .nb-grid {
            grid-template-columns: 1fr !important;
            overflow-y: auto;
          }
          .nb-editor-pane {
            border-right: none;
            border-bottom: 1px solid var(--border);
          }
          .nb-ai-drawer {
            position: fixed;
            right: 0;
            top: 0;
            bottom: 0;
            width: min(92vw, 340px);
            z-index: 60;
            box-shadow: var(--shadow-lg);
          }
        }
      `}</style>
    </div>
  );
}
