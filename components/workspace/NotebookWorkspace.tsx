"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import { ErrorBanner } from "./UiPrimitives";
import { MarkdownView } from "./MarkdownView";
import { NotebookCanvas } from "./notebook/NotebookCanvas";
import {
  ConceptCardEditor,
  ConvertToPlanModal,
  LinkKnowledgeModal,
  VersionHistoryModal,
  type PlanTaskDraft,
} from "./notebook/NotebookModals";
import {
  AI_MODE_OPTIONS,
  NOTEBOOK_TEMPLATES,
  PAPER_STYLES,
  SLASH_COMMANDS,
  makeNbId,
  type ConceptCard,
  type LinkedKnowledgeItem,
  type NotebookAiMode,
  type NotebookEdge,
  type NotebookNode,
  type NotebookPlanSuggestion,
  type NotebookRecord,
  type NotebookTemplate,
  type NotebookVersionSnapshot,
  type PaperStyle,
  type SlashCommandItem,
} from "./notebook/types";

export type { NotebookNode, NotebookEdge, NotebookRecord, NotebookPlanSuggestion };

type LibFilter = "all" | "recent" | "favorites" | "archived" | "templates";
type ViewMode = "write" | "split" | "canvas";

interface HistoryEntry {
  content: string;
  nodes: NotebookNode[];
  edges: NotebookEdge[];
  concepts: ConceptCard[];
}

export function NotebookWorkspace({ compact = false }: { compact?: boolean }) {
  const searchParams = useSearchParams();
  const initialId = compact ? "" : searchParams?.get("id") || "";

  // Library & Tabs
  const [list, setList] = useState<NotebookRecord[]>([]);
  const [openTabs, setOpenTabs] = useState<Array<{ id: string; title: string }>>([]);
  const [activeId, setActiveId] = useState<string>(initialId);
  const [libOpen, setLibOpen] = useState<boolean>(!compact);
  const [libFilter, setLibFilter] = useState<LibFilter>("all");
  const [searchQ, setSearchQ] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  // Active Document State
  const [title, setTitle] = useState("Untitled Notebook");
  const [content, setContent] = useState("");
  const [folder, setFolder] = useState("General");
  const [favorite, setFavorite] = useState(false);
  const [archived, setArchived] = useState(false);
  const [paperStyle, setPaperStyle] = useState<PaperStyle>("clean");
  const [serifFont, setSerifFont] = useState(false);
  const [nodes, setNodes] = useState<NotebookNode[]>([]);
  const [edges, setEdges] = useState<NotebookEdge[]>([]);
  const [concepts, setConcepts] = useState<ConceptCard[]>([]);
  const [linkedItems, setLinkedItems] = useState<LinkedKnowledgeItem[]>([]);
  const [viewport, setViewport] = useState({ x: 0, y: 0, zoom: 1 });
  const [planSuggestion, setPlanSuggestion] = useState<NotebookPlanSuggestion | null>(null);
  const [linkedPlanId, setLinkedPlanId] = useState<string | null>(null);
  const [linkedPlanTitle, setLinkedPlanTitle] = useState<string | null>(null);

  // UI & Workspace Preferences
  const [loading, setLoading] = useState(true);
  const [savingState, setSavingState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>(compact ? "write" : "write");
  const [paperPreview, setPaperPreview] = useState(false);
  const [paperMenuOpen, setPaperMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [splitPct, setSplitPct] = useState(52);
  const [sidebarWidth, setSidebarWidth] = useState(248);
  const [aiWidth, setAiWidth] = useState(320);

  // Selection, Slash Commands, Undo/Redo
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedText, setSelectedText] = useState("");
  const [selRange, setSelRange] = useState<{ start: number; end: number } | null>(null);
  const [selToolbarPos, setSelToolbarPos] = useState<{ x: number; y: number } | null>(null);
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState("");
  const [slashIdx, setSlashIdx] = useState(0);
  const [historyPast, setHistoryPast] = useState<HistoryEntry[]>([]);
  const [historyFuture, setHistoryFuture] = useState<HistoryEntry[]>([]);

  // Modals
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [converting, setConverting] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versions, setVersions] = useState<NotebookVersionSnapshot[]>([]);
  const [linkModalOpen, setLinkModalOpen] = useState(false);

  // AI Panel State (NEVER auto-overwrites writing!)
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMode, setAiMode] = useState<NotebookAiMode>("explain");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiProposal, setAiProposal] = useState("");
  const [aiDiagramProposal, setAiDiagramProposal] = useState<{ nodes: NotebookNode[]; edges: NotebookEdge[] } | null>(null);
  const [aiMeta, setAiMeta] = useState<{ model?: string | null; provider?: string | null; usageSource?: string } | null>(null);

  // Refs
  const saveTimerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const stateRef = useRef({
    activeId,
    title,
    content,
    folder,
    favorite,
    archived,
    paperStyle,
    serifFont,
    nodes,
    edges,
    concepts,
    linkedItems,
    viewport,
  });
  stateRef.current = {
    activeId,
    title,
    content,
    folder,
    favorite,
    archived,
    paperStyle,
    serifFont,
    nodes,
    edges,
    concepts,
    linkedItems,
    viewport,
  };

  // Persist layout prefs + collapse sidebar by default on narrow viewports
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.innerWidth <= 900) setLibOpen(false);
    try {
      const raw = window.localStorage.getItem("la-nb-studio-prefs-v2");
      if (raw) {
        const p = JSON.parse(raw);
        if (Number.isFinite(Number(p.splitPct))) setSplitPct(Math.max(28, Math.min(72, Number(p.splitPct))));
        if (Number.isFinite(Number(p.sidebarWidth))) setSidebarWidth(Math.max(190, Math.min(360, Number(p.sidebarWidth))));
        if (Number.isFinite(Number(p.aiWidth))) setAiWidth(Math.max(260, Math.min(460, Number(p.aiWidth))));
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "la-nb-studio-prefs-v2",
        JSON.stringify({ splitPct, sidebarWidth, aiWidth })
      );
    } catch {}
  }, [splitPct, sidebarWidth, aiWidth]);

  // Warn on unsaved changes before closing tab
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  // Auto-grow paper textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el || paperPreview) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(360, el.scrollHeight + 24)}px`;
  }, [content, paperPreview, viewMode, paperStyle]);

  // Load local version snapshots per notebook
  useEffect(() => {
    if (!activeId || typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(`la-nb-versions-${activeId}`);
      setVersions(raw ? JSON.parse(raw) : []);
    } catch {
      setVersions([]);
    }
  }, [activeId]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? "" : prev)), 4000);
  };

  const pushHistory = useCallback(() => {
    const cur = stateRef.current;
    setHistoryPast((prev) => [
      ...prev.slice(-24),
      {
        content: cur.content,
        nodes: JSON.parse(JSON.stringify(cur.nodes)),
        edges: JSON.parse(JSON.stringify(cur.edges)),
        concepts: JSON.parse(JSON.stringify(cur.concepts)),
      },
    ]);
    setHistoryFuture([]);
  }, []);

  const registerTab = useCallback((nbId: string, nbTitle: string) => {
    setOpenTabs((prev) => {
      if (prev.some((t) => t.id === nbId)) {
        return prev.map((t) => (t.id === nbId ? { ...t, title: nbTitle } : t));
      }
      return [...prev.slice(-7), { id: nbId, title: nbTitle }];
    });
  }, []);

  const hydrateRecord = useCallback(
    (nb: NotebookRecord) => {
      setActiveId(nb.id);
      setTitle(nb.title || "Untitled Notebook");
      setContent(nb.content || "");
      setFolder(nb.folder || "General");
      setFavorite(Boolean(nb.favorite));
      setArchived(Boolean(nb.archived));
      setPaperStyle(nb.paperStyle || "clean");
      setSerifFont(Boolean(nb.serifFont));
      setNodes(Array.isArray(nb.nodes) ? nb.nodes : []);
      setEdges(Array.isArray(nb.edges) ? nb.edges : []);
      setConcepts(Array.isArray(nb.concepts) ? nb.concepts : []);
      setLinkedItems(Array.isArray(nb.linkedItems) ? nb.linkedItems : []);
      setViewport(nb.viewport || { x: 0, y: 0, zoom: 1 });
      setPlanSuggestion(nb.planSuggestion || null);
      setLinkedPlanId(nb.linkedPlanId || null);
      setLinkedPlanTitle(nb.linkedPlanTitle || null);
      setSelectedNodeId(null);
      setHistoryPast([]);
      setHistoryFuture([]);
      setAiProposal("");
      setAiDiagramProposal(null);
      dirtyRef.current = false;
      setSavingState("saved");
      registerTab(nb.id, nb.title || "Untitled Notebook");
    },
    [registerTab]
  );

  const loadNotebook = useCallback(
    async (id: string) => {
      setError("");
      try {
        const res = await workspaceRequest<{ notebook: NotebookRecord }>("notebook", {
          query: { id },
        });
        hydrateRecord(res.notebook);
        if (typeof window !== "undefined" && window.innerWidth <= 900) {
          setLibOpen(false);
        }
      } catch (err: any) {
        setError(err?.message || "Failed to load notebook.");
      }
    },
    [hydrateRecord]
  );

  const flushSave = useCallback(async () => {
    const s = stateRef.current;
    if (!s.activeId || !dirtyRef.current) return;
    dirtyRef.current = false;
    setSavingState("saving");
    try {
      const res = await workspaceRequest<{ notebook: NotebookRecord }>("notebook", {
        method: "POST",
        body: {
          action: "save_notebook",
          id: s.activeId,
          title: s.title,
          content: s.content,
          folder: s.folder,
          favorite: s.favorite,
          archived: s.archived,
          paperStyle: s.paperStyle,
          serifFont: s.serifFont,
          nodes: s.nodes,
          edges: s.edges,
          concepts: s.concepts,
          linkedItems: s.linkedItems,
          viewport: s.viewport,
        },
      });
      const updated = res.notebook;
      setPlanSuggestion(updated.planSuggestion || null);
      setLinkedPlanId(updated.linkedPlanId || null);
      setLinkedPlanTitle(updated.linkedPlanTitle || null);
      setList((prev) =>
        prev.map((item) =>
          item.id === updated.id
            ? {
                ...item,
                title: updated.title,
                summary: updated.summary,
                folder: updated.folder,
                favorite: updated.favorite,
                archived: updated.archived,
                paperStyle: updated.paperStyle,
                nodeCount: updated.nodeCount,
                updatedAt: updated.updatedAt,
              }
            : item
        )
      );
      setOpenTabs((prev) =>
        prev.map((t) => (t.id === updated.id ? { ...t, title: updated.title } : t))
      );
      setSavingState("saved");
    } catch (err: any) {
      dirtyRef.current = true;
      setSavingState("error");
      setError(err?.message || "Autosave failed. Your changes remain open in this tab.");
    }
  }, []);

  const scheduleSave = useCallback(() => {
    if (!stateRef.current.activeId) return;
    dirtyRef.current = true;
    setSavingState("saving");
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void flushSave();
    }, 800);
  }, [flushSave]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  const createNotebook = useCallback(
    async (opts?: {
      title?: string;
      folder?: string;
      paperStyle?: PaperStyle;
      content?: string;
      nodes?: NotebookNode[];
      edges?: NotebookEdge[];
      concepts?: ConceptCard[];
    }) => {
      setError("");
      try {
        if (dirtyRef.current) await flushSave();
        const res = await workspaceRequest<{ notebook: NotebookRecord }>("notebook", {
          method: "POST",
          body: {
            action: "create_notebook",
            title: opts?.title || "Untitled Page",
            folder: opts?.folder || (libFilter === "all" || libFilter === "recent" ? "General" : folder),
            paperStyle: opts?.paperStyle || "clean",
            content: opts?.content || "",
            nodes: opts?.nodes || [
              {
                id: makeNbId("nd"),
                type: "concept",
                shape: "card",
                label: "Core Idea",
                detail: "Connect thoughts, processes, or decisions here.",
                x: 240,
                y: 80,
                color: "#8AB4F8",
              },
            ],
            edges: opts?.edges || [],
            concepts: opts?.concepts || [],
          },
        });
        const nb = res.notebook;
        setList((prev) => [nb, ...prev.filter((item) => item.id !== nb.id)]);
        hydrateRecord(nb);
        if (opts?.nodes?.length && viewMode === "write" && !opts?.content) {
          setViewMode("split");
        }
      } catch (err: any) {
        setError(err?.message || "Could not create notebook page.");
      }
    },
    [flushSave, folder, hydrateRecord, libFilter, viewMode]
  );

  const createFromTemplate = async (tpl: NotebookTemplate) => {
    await createNotebook({
      title: tpl.name,
      folder: tpl.folder,
      paperStyle: tpl.paperStyle,
      content: tpl.content,
      nodes: tpl.nodes.map((n) => ({ ...n, id: makeNbId("nd") })),
      edges: [],
      concepts: tpl.concepts.map((c) => ({ ...c, id: makeNbId("cpt") })),
    });
    if (tpl.id === "tpl_system_flow") setViewMode("canvas");
    showNotice(`Created from template "${tpl.name}".`);
  };

  // Initial fetch (includes archived so Archived filter works cleanly)
  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await workspaceRequest<{ notebooks: NotebookRecord[] }>("notebook", {
          query: { limit: 60, archived: "true" },
        });
        if (!active) return;
        const items = res.notebooks || [];
        setList(items);
        const nonArchived = items.filter((n) => !n.archived);
        const targetId = initialId || nonArchived[0]?.id || items[0]?.id || "";
        if (targetId) {
          await loadNotebook(targetId);
        } else {
          await createNotebook({
            title: "My Thinking Notebook",
            paperStyle: "ruled",
            content:
              "## Welcome to Your Notebook\nThis is your quiet space to think, write, map concepts, and turn ideas into action.\n\n- Type `/` anywhere to insert headings, checklists, tables, code, math, concept cards, or flowcharts.\n- Switch to **Split** or **Canvas** at the top to connect visual diagrams.\n- Select any text to format it or ask **Notebook AI** to explain, simplify, or turn it into a plan.",
          });
        }
      } catch (err: any) {
        if (active) setError(err?.message || "Failed to initialize Notebook Studio.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialId]);

  const handleUndo = useCallback(() => {
    if (historyPast.length === 0) return;
    const prev = historyPast[historyPast.length - 1];
    const cur = stateRef.current;
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [
      { content: cur.content, nodes: cur.nodes, edges: cur.edges, concepts: cur.concepts },
      ...f.slice(0, 24),
    ]);
    setContent(prev.content);
    setNodes(prev.nodes);
    setEdges(prev.edges);
    setConcepts(prev.concepts);
    scheduleSave();
  }, [historyPast, scheduleSave]);

  const handleRedo = useCallback(() => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    const cur = stateRef.current;
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [
      ...p.slice(-24),
      { content: cur.content, nodes: cur.nodes, edges: cur.edges, concepts: cur.concepts },
    ]);
    setContent(next.content);
    setNodes(next.nodes);
    setEdges(next.edges);
    setConcepts(next.concepts);
    scheduleSave();
  }, [historyFuture, scheduleSave]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        dirtyRef.current = true;
        void flushSave();
      } else if (e.key.toLowerCase() === "z" && !e.shiftKey && document.activeElement !== textareaRef.current) {
        e.preventDefault();
        handleUndo();
      } else if (e.key.toLowerCase() === "z" && e.shiftKey && document.activeElement !== textareaRef.current) {
        e.preventDefault();
        handleRedo();
      } else if (e.key.toLowerCase() === "b" && document.activeElement === textareaRef.current) {
        e.preventDefault();
        applyFormat("**", "**");
      } else if (e.key.toLowerCase() === "i" && document.activeElement === textareaRef.current) {
        e.preventDefault();
        applyFormat("*", "*");
      } else if (e.key.toLowerCase() === "u" && document.activeElement === textareaRef.current) {
        e.preventDefault();
        applyFormat("<u>", "</u>");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const applyFormat = (prefix: string, suffix = "") => {
    const el = textareaRef.current;
    if (!el) return;
    pushHistory();
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || "text";
    const next = content.slice(0, start) + prefix + selected + suffix + content.slice(end);
    setContent(next);
    setSelToolbarPos(null);
    scheduleSave();
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    });
  };

  const addConceptCard = (seed?: Partial<ConceptCard>) => {
    pushHistory();
    const card: ConceptCard = {
      id: makeNbId("cpt"),
      title: seed?.title || "New Concept",
      color: seed?.color || "#8AB4F8",
      definition: seed?.definition || "",
      explanation: seed?.explanation || "",
      examples: seed?.examples || "",
      related: seed?.related || [],
      questions: seed?.questions || "",
      references: seed?.references || "",
      notes: seed?.notes || "",
    };
    setConcepts((prev) => [...prev, card]);
    scheduleSave();
    showNotice(`Added concept card "${card.title}".`);
  };

  const runSlashCommand = (cmd: SlashCommandItem) => {
    const el = textareaRef.current;
    setSlashOpen(false);
    setSlashQuery("");
    if (cmd.special === "concept") {
      if (el) {
        const before = content.slice(0, el.selectionStart).replace(/\/[^\s/]*$/, "");
        setContent(before + content.slice(el.selectionStart));
      }
      addConceptCard();
      return;
    }
    if (cmd.special === "flowchart") {
      if (el) {
        const before = content.slice(0, el.selectionStart).replace(/\/[^\s/]*$/, "");
        setContent(before + content.slice(el.selectionStart));
      }
      setViewMode((m) => (m === "write" ? "split" : m));
      scheduleSave();
      return;
    }
    if (cmd.special === "mindmap") {
      if (el) {
        const before = content.slice(0, el.selectionStart).replace(/\/[^\s/]*$/, "");
        setContent(before + content.slice(el.selectionStart));
      }
      pushHistory();
      const rootId = makeNbId("nd");
      const b1 = makeNbId("nd");
      const b2 = makeNbId("nd");
      setNodes((prev) => [
        ...prev,
        { id: rootId, type: "concept", shape: "card", label: title || "Main Topic", detail: "Central theme", x: 240, y: 40, color: "#F28B82" },
        { id: b1, type: "idea", shape: "card", label: "Key Idea A", detail: "Double-click to edit", x: 80, y: 185, color: "#FDE293" },
        { id: b2, type: "idea", shape: "card", label: "Key Idea B", detail: "Double-click to edit", x: 390, y: 185, color: "#8AB4F8" },
      ]);
      setEdges((prev) => [
        ...prev,
        { id: makeNbId("ed"), from: rootId, to: b1, style: "solid" },
        { id: makeNbId("ed"), from: rootId, to: b2, style: "solid" },
      ]);
      setViewMode("split");
      scheduleSave();
      return;
    }
    if (el) {
      pushHistory();
      const pos = el.selectionStart;
      const before = content.slice(0, pos).replace(/\/[^\s/]*$/, "");
      const insert = cmd.insertText ?? "";
      const next = before + insert + content.slice(pos);
      setContent(next);
      scheduleSave();
      window.requestAnimationFrame(() => {
        el.focus();
        const cursor = before.length + insert.length;
        el.setSelectionRange(cursor, cursor);
      });
    }
  };

  const filteredSlash = useMemo(() => {
    const q = slashQuery.trim().toLowerCase();
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (c) =>
        c.cmd.toLowerCase().includes(q) ||
        c.label.toLowerCase().includes(q) ||
        c.desc.toLowerCase().includes(q)
    );
  }, [slashQuery]);

  const handleEditorChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setContent(val);
    scheduleSave();

    const pos = e.target.selectionStart;
    const beforeCursor = val.slice(0, pos);
    const match = beforeCursor.match(/(?:^|\s)\/([a-zA-Z0-9]*)$/);
    if (match) {
      setSlashQuery(match[1] || "");
      setSlashOpen(true);
      setSlashIdx(0);
    } else {
      setSlashOpen(false);
    }
  };

  const captureTextSelection = (e?: React.MouseEvent) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const sel = content.slice(start, end).trim();
    if (sel.length > 0 && end > start) {
      setSelectedText(sel);
      setSelRange({ start, end });
      if (e) {
        const top = Math.max(56, e.clientY - 46);
        const left = Math.max(16, Math.min(window.innerWidth - 310, e.clientX - 110));
        setSelToolbarPos({ x: left, y: top });
      }
    } else {
      setSelToolbarPos(null);
    }
  };

  // Library actions
  const handleToggleFavorite = async (nb: NotebookRecord) => {
    const nextFav = !nb.favorite;
    setList((prev) => prev.map((item) => (item.id === nb.id ? { ...item, favorite: nextFav } : item)));
    if (nb.id === activeId) setFavorite(nextFav);
    try {
      await workspaceRequest("notebook", {
        method: "POST",
        body: { action: "save_notebook", id: nb.id, favorite: nextFav },
      });
    } catch {}
  };

  const handleDuplicateNotebook = async (id: string) => {
    try {
      if (id === activeId && dirtyRef.current) await flushSave();
      const res = await workspaceRequest<{ notebook: NotebookRecord }>("notebook", {
        method: "POST",
        body: { action: "duplicate_notebook", id },
      });
      setList((prev) => [res.notebook, ...prev]);
      hydrateRecord(res.notebook);
      showNotice(`Duplicated "${res.notebook.title}".`);
    } catch (err: any) {
      setError(err?.message || "Could not duplicate notebook.");
    }
  };

  const handleToggleArchive = async (nb: NotebookRecord) => {
    const nextArch = !nb.archived;
    setList((prev) => prev.map((item) => (item.id === nb.id ? { ...item, archived: nextArch } : item)));
    if (nb.id === activeId) setArchived(nextArch);
    try {
      await workspaceRequest("notebook", {
        method: "POST",
        body: { action: "save_notebook", id: nb.id, archived: nextArch },
      });
      showNotice(nextArch ? "Moved to Archived." : "Restored from Archive.");
    } catch (err: any) {
      setError(err?.message || "Could not update archive status.");
    }
  };

  const handleMoveFolder = async (nb: NotebookRecord) => {
    const nextFolder = window.prompt("Move to folder:", nb.folder || "General");
    if (!nextFolder || !nextFolder.trim()) return;
    const trimmed = nextFolder.trim();
    setList((prev) => prev.map((item) => (item.id === nb.id ? { ...item, folder: trimmed } : item)));
    if (nb.id === activeId) setFolder(trimmed);
    try {
      await workspaceRequest("notebook", {
        method: "POST",
        body: { action: "save_notebook", id: nb.id, folder: trimmed },
      });
    } catch {}
  };

  const handleCommitRename = async (id: string) => {
    const trimmed = renameDraft.trim();
    setRenamingId(null);
    if (!trimmed) return;
    setList((prev) => prev.map((item) => (item.id === id ? { ...item, title: trimmed } : item)));
    setOpenTabs((prev) => prev.map((t) => (t.id === id ? { ...t, title: trimmed } : t)));
    if (id === activeId) setTitle(trimmed);
    try {
      await workspaceRequest("notebook", {
        method: "POST",
        body: { action: "save_notebook", id, title: trimmed },
      });
    } catch {}
  };

  const handleDeleteNotebook = async (targetId = activeId) => {
    if (!targetId) return;
    if (!window.confirm("Permanently delete this notebook page? You can also archive it instead.")) return;
    try {
      await workspaceRequest("notebook", {
        method: "POST",
        body: { action: "delete_notebook", id: targetId },
      });
      const remaining = list.filter((item) => item.id !== targetId);
      setList(remaining);
      setOpenTabs((prev) => prev.filter((t) => t.id !== targetId));
      if (targetId === activeId) {
        const next = remaining.find((n) => !n.archived) || remaining[0];
        if (next) await loadNotebook(next.id);
        else await createNotebook({ title: "Untitled Page" });
      }
      showNotice("Notebook deleted.");
    } catch (err: any) {
      setError(err?.message || "Could not delete notebook.");
    }
  };

  // Version Snapshot helpers
  const saveSnapshot = () => {
    if (!activeId) return;
    const snap: NotebookVersionSnapshot = {
      id: makeNbId("ver"),
      savedAt: new Date().toISOString(),
      title,
      content,
      nodes,
      edges,
      concepts,
    };
    const next = [snap, ...versions].slice(0, 15);
    setVersions(next);
    try {
      window.localStorage.setItem(`la-nb-versions-${activeId}`, JSON.stringify(next));
    } catch {}
    showNotice("Version snapshot saved.");
  };

  // Export & Import
  const exportMarkdown = () => {
    const md = `# ${title}\n\n${content}`;
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^a-z0-9\-_]+/gi, "_").slice(0, 50) || "notebook"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => {
    const payload = JSON.stringify({ title, folder, paperStyle, content, nodes, edges, concepts, linkedItems }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^a-z0-9\-_]+/gi, "_").slice(0, 50) || "notebook"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportDiagramSvg = () => {
    if (nodes.length === 0) {
      showNotice("Add nodes to export a diagram.");
      return;
    }
    const maxX = Math.max(...nodes.map((n) => n.x + (n.width || 192)), 600) + 60;
    const maxY = Math.max(...nodes.map((n) => n.y + (n.height || 92)), 360) + 60;
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const edgeSvg = edges
      .map((e) => {
        const f = nodes.find((n) => n.id === e.from);
        const t = nodes.find((n) => n.id === e.to);
        if (!f || !t) return "";
        const x1 = f.x + (f.width || 192) / 2;
        const y1 = f.y + (f.height || 88);
        const x2 = t.x + (t.width || 192) / 2;
        const y2 = t.y;
        return `<path d="M${x1},${y1} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}" fill="none" stroke="#64748b" stroke-width="2" />`;
      })
      .join("");
    const nodeSvg = nodes
      .map((n) => {
        const w = n.width || 192;
        const h = n.height || 88;
        const fill = n.color || "#8AB4F8";
        return `<g transform="translate(${n.x},${n.y})"><rect width="${w}" height="${h}" rx="10" fill="#181a20" stroke="#3f4350" /><rect width="${w}" height="28" rx="10" fill="${fill}" /><text x="12" y="19" font-family="Inter,sans-serif" font-size="12" font-weight="700" fill="#111">${esc(n.label)}</text><text x="12" y="50" font-family="Inter,sans-serif" font-size="11" fill="#d4d4d8">${esc((n.detail || "").slice(0, 42))}</text></g>`;
      })
      .join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${maxX}" height="${maxY}" viewBox="0 0 ${maxX} ${maxY}"><rect width="100%" height="100%" fill="#0f1014"/>${edgeSvg}${nodeSvg}</svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^a-z0-9\-_]+/gi, "_").slice(0, 40) || "diagram"}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      if (file.name.endsWith(".json")) {
        const parsed = JSON.parse(text);
        pushHistory();
        if (parsed.title) setTitle(String(parsed.title));
        if (typeof parsed.content === "string") setContent(parsed.content);
        if (Array.isArray(parsed.nodes)) setNodes(parsed.nodes);
        if (Array.isArray(parsed.edges)) setEdges(parsed.edges);
        if (Array.isArray(parsed.concepts)) setConcepts(parsed.concepts);
        scheduleSave();
        showNotice(`Imported "${file.name}".`);
      } else {
        pushHistory();
        setContent((prev) => `${prev.trim()}\n\n${text}`.trim());
        scheduleSave();
        showNotice(`Imported markdown from "${file.name}".`);
      }
    } catch {
      setError("Could not import that file. Use .md, .txt, or .json.");
    }
  };

  // AI Assist (proposal-first: never overwrites writing silently)
  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  const runAiAssist = async (overrideMode?: NotebookAiMode) => {
    const modeToRun = overrideMode || aiMode;
    if (!activeId || aiBusy) return;
    if (dirtyRef.current) await flushSave();
    setAiBusy(true);
    setAiProposal("");
    setAiDiagramProposal(null);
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
          mode: modeToRun,
          selectedText,
          selectedNode,
          prompt: aiPrompt,
        },
      });
      if (res.diagram && res.diagram.nodes?.length) {
        setAiDiagramProposal(res.diagram);
      } else {
        setAiProposal(res.text || "No response generated.");
      }
      setAiMeta({ model: res.model, provider: res.provider, usageSource: res.usageSource });
      window.dispatchEvent(new CustomEvent("la:credits-updated"));
    } catch (err: any) {
      setError(err?.message || "Notebook AI request failed.");
    } finally {
      setAiBusy(false);
    }
  };

  // Editable Plan Conversion
  const handleConfirmPlanConvert = async (payload: {
    planTitle: string;
    planType: string;
    objective: string;
    tasks: PlanTaskDraft[];
  }) => {
    if (!activeId || converting) return;
    if (dirtyRef.current) await flushSave();
    setConverting(true);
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
          planTitle: payload.planTitle,
          planType: payload.planType,
          objective: payload.objective,
          tasks: payload.tasks,
        },
      });
      setLinkedPlanId(res.planId);
      setLinkedPlanTitle(res.planTitle);
      setPlanSuggestion(null);
      setPlanModalOpen(false);
      showNotice(
        res.alreadyLinked
          ? `Already linked to plan "${res.planTitle}".`
          : `Saved plan "${res.planTitle}" (${res.taskCount || payload.tasks.length} tasks) to /plan.`
      );
    } catch (err: any) {
      setError(err?.message || "Could not convert notebook to plan.");
    } finally {
      setConverting(false);
    }
  };

  // Pane Resizer
  const startResize = (kind: "sidebar" | "split" | "ai", e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const origSide = sidebarWidth;
    const origAi = aiWidth;
    const stageRect = stageRef.current?.getBoundingClientRect();

    const onMove = (ev: PointerEvent) => {
      if (kind === "sidebar") {
        setSidebarWidth(Math.max(190, Math.min(360, Math.round(origSide + (ev.clientX - startX)))));
      } else if (kind === "ai") {
        setAiWidth(Math.max(250, Math.min(480, Math.round(origAi - (ev.clientX - startX)))));
      } else if (kind === "split" && stageRect && stageRect.width > 0) {
        const pct = ((ev.clientX - stageRect.left) / stageRect.width) * 100;
        setSplitPct(Math.max(28, Math.min(72, Math.round(pct * 10) / 10)));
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

  // Filtered library grouped by folder
  const groupedLibrary = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    const filtered = list.filter((nb) => {
      if (libFilter === "archived" ? !nb.archived : nb.archived) return false;
      if (libFilter === "favorites" && !nb.favorite) return false;
      if (q && !`${nb.title} ${nb.summary} ${nb.folder || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const ordered =
      libFilter === "recent" ? filtered.slice(0, 10) : filtered;
    const groups = new Map<string, NotebookRecord[]>();
    ordered.forEach((nb) => {
      const f = nb.folder || "General";
      if (!groups.has(f)) groups.set(f, []);
      groups.get(f)!.push(nb);
    });
    return Array.from(groups.entries());
  }, [list, libFilter, searchQ]);

  const wordCount = useMemo(() => {
    const trimmed = content.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [content]);

  const readMinutes = Math.max(1, Math.ceil(wordCount / 220));
  const currentPaperMeta = PAPER_STYLES.find((p) => p.id === paperStyle) || PAPER_STYLES[0];

  const closeTab = (tabId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenTabs((prev) => {
      const next = prev.filter((t) => t.id !== tabId);
      if (tabId === activeId && next.length > 0) {
        void flushSave().then(() => loadNotebook(next[next.length - 1].id));
      }
      return next;
    });
  };

  return (
    <div className={`nbs-root ${compact ? "is-compact" : ""}`}>
      <input
        ref={importInputRef}
        type="file"
        accept=".md,.txt,.json"
        style={{ display: "none" }}
        onChange={(e) => void handleImportFile(e)}
      />

      {/* ── Top Tab Studio Chrome ─────────────────────────────────────────── */}
      <header className="nbs-topbar">
        <button
          type="button"
          className={`nbs-icon-btn ${libOpen ? "is-active" : ""}`}
          onClick={() => setLibOpen((v) => !v)}
          title={libOpen ? "Hide Library" : "Show Library"}
          aria-label="Toggle notebook library sidebar"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <line x1="9" y1="4" x2="9" y2="20" />
          </svg>
        </button>

        <div className="nbs-tabs-strip" role="tablist" aria-label="Open notebook tabs">
          {openTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === activeId}
              className={`nbs-tab ${t.id === activeId ? "is-active" : ""}`}
              onClick={() => {
                if (t.id !== activeId) {
                  void flushSave().then(() => loadNotebook(t.id));
                }
              }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, opacity: 0.7 }}>
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <path d="M14 2v6h6" />
              </svg>
              <span className="nbs-tab-title">{t.title || "Untitled"}</span>
              {openTabs.length > 1 ? (
                <span
                  role="button"
                  tabIndex={0}
                  className="nbs-tab-close"
                  aria-label={`Close ${t.title}`}
                  onClick={(e) => closeTab(t.id, e)}
                >
                  ×
                </span>
              ) : null}
            </button>
          ))}
          <button
            type="button"
            className="nbs-icon-btn"
            title="New Notebook Page"
            aria-label="Create new page"
            onClick={() => void createNotebook({ title: "Untitled Page" })}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>

        <div className="nbs-topbar-right">
          <span className={`nbs-save-pill is-${savingState}`} aria-live="polite">
            <span className="nbs-save-dot" />
            {savingState === "saving"
              ? "Saving…"
              : savingState === "saved"
              ? "Saved"
              : savingState === "error"
              ? "Retry needed"
              : "Ready"}
          </span>

          <div className="nbs-segmented" role="group" aria-label="Workspace view mode">
            {(["write", "split", "canvas"] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`nbs-seg-btn ${viewMode === m ? "is-active" : ""}`}
                onClick={() => setViewMode(m)}
              >
                {m === "write" ? "Paper" : m === "split" ? "Split" : "Canvas"}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`nbs-icon-btn ${aiOpen ? "is-active" : ""}`}
            onClick={() => setAiOpen((v) => !v)}
            title="Notebook AI Assistant"
            aria-label="Toggle Notebook AI"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
            </svg>
          </button>

          {linkedPlanId ? (
            <Link href={`/plan/${linkedPlanId}`} className="ws-btn ws-btn-sm nbs-desktop-only">
              Open Plan →
            </Link>
          ) : (
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm nbs-desktop-only"
              onClick={() => setPlanModalOpen(true)}
              disabled={!activeId}
            >
              Convert to Plan
            </button>
          )}
        </div>
      </header>

      {/* Mobile drawer backdrop */}
      <div
        className={`nbs-backdrop ${(libOpen || aiOpen) ? "is-open" : ""}`}
        onClick={() => {
          if (typeof window !== "undefined" && window.innerWidth <= 900) {
            setLibOpen(false);
            setAiOpen(false);
          }
        }}
      />

      {/* ── Main 3-Pane Body ──────────────────────────────────────────────── */}
      <div className="nbs-body">
        {/* Left Library Sidebar */}
        {libOpen ? (
          <>
            <aside className="nbs-library" style={{ width: sidebarWidth }} aria-label="Notebook Library">
              <div className="nbs-lib-head">
                <div className="nbs-lib-title-row">
                  <span className="nbs-lib-heading">Library</span>
                  <div style={{ display: "flex", gap: 4 }}>
                    <button
                      type="button"
                      className="nbs-tool-btn"
                      onClick={() => void createNotebook({ title: "Untitled Page" })}
                      title="New Page"
                    >
                      + Page
                    </button>
                  </div>
                </div>
                <div className="nbs-search-wrap">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.35-4.35" />
                  </svg>
                  <input
                    className="nbs-search-input"
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    placeholder="Search pages & folders…"
                    aria-label="Search notebooks"
                  />
                </div>
              </div>

              <div className="nbs-lib-filters">
                {(
                  [
                    ["all", "All"],
                    ["recent", "Recent"],
                    ["favorites", "Favorites"],
                    ["archived", "Archived"],
                    ["templates", "Templates"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`nbs-filter-chip ${libFilter === id ? "is-active" : ""}`}
                    onClick={() => setLibFilter(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="nbs-lib-scroll">
                {libFilter === "templates" ? (
                  <div>
                    {NOTEBOOK_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        className="nbs-tpl-card"
                        onClick={() => void createFromTemplate(tpl)}
                      >
                        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{tpl.name}</div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)", lineHeight: 1.4 }}>{tpl.desc}</div>
                        <div style={{ fontSize: 10.5, color: "var(--text-accent)", fontWeight: 600, marginTop: 2 }}>
                          {tpl.folder} · {tpl.paperStyle} paper
                        </div>
                      </button>
                    ))}
                  </div>
                ) : groupedLibrary.length === 0 ? (
                  <div style={{ padding: 16, fontSize: 12.5, color: "var(--text-muted)", textAlign: "center" }}>
                    {libFilter === "favorites"
                      ? "Star any page to keep it here."
                      : libFilter === "archived"
                      ? "No archived pages."
                      : "No matching pages found."}
                  </div>
                ) : (
                  groupedLibrary.map(([folderName, items]) => (
                    <div key={folderName} className="nbs-folder-group">
                      <div className="nbs-folder-label">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9l-2-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2Z" />
                        </svg>
                        <span>{folderName}</span>
                      </div>
                      {items.map((nb) => (
                        <div
                          key={nb.id}
                          role="button"
                          tabIndex={0}
                          className={`nbs-nb-item ${nb.id === activeId ? "is-active" : ""}`}
                          onClick={() => {
                            if (nb.id !== activeId && renamingId !== nb.id) {
                              void flushSave().then(() => loadNotebook(nb.id));
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && renamingId !== nb.id) {
                              void flushSave().then(() => loadNotebook(nb.id));
                            }
                          }}
                        >
                          <div className="nbs-nb-item-body">
                            {renamingId === nb.id ? (
                              <input
                                autoFocus
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onBlur={() => void handleCommitRename(nb.id)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") void handleCommitRename(nb.id);
                                  if (e.key === "Escape") setRenamingId(null);
                                }}
                                onClick={(e) => e.stopPropagation()}
                                className="nbs-concept-input"
                                style={{ height: 24, fontSize: 12.5 }}
                              />
                            ) : (
                              <>
                                <div className="nbs-nb-item-title">
                                  {nb.favorite ? "★ " : ""}
                                  {nb.title}
                                </div>
                                <div className="nbs-nb-item-meta">
                                  <span>{nb.nodeCount ?? 0} nodes</span>
                                  {nb.linkedPlanId ? <span>· Plan</span> : null}
                                </div>
                              </>
                            )}
                          </div>
                          <div className="nbs-nb-actions" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="nbs-tab-close"
                              title={nb.favorite ? "Remove favorite" : "Favorite"}
                              onClick={() => void handleToggleFavorite(nb)}
                            >
                              {nb.favorite ? "★" : "☆"}
                            </button>
                            <button
                              type="button"
                              className="nbs-tab-close"
                              title="Rename"
                              onClick={() => {
                                setRenamingId(nb.id);
                                setRenameDraft(nb.title);
                              }}
                            >
                              ✎
                            </button>
                            <button
                              type="button"
                              className="nbs-tab-close"
                              title="Duplicate"
                              onClick={() => void handleDuplicateNotebook(nb.id)}
                            >
                              ⧉
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>

              <div className="nbs-lib-footer">
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => {
                    const f = window.prompt("New notebook folder name:", "Study Notes");
                    if (f && f.trim()) {
                      void createNotebook({ title: `Untitled in ${f.trim()}`, folder: f.trim() });
                    }
                  }}
                >
                  + Folder
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => importInputRef.current?.click()}
                  title="Import Markdown or JSON"
                >
                  Import
                </button>
              </div>
            </aside>
            <div className="nbs-splitter" onPointerDown={(e) => startResize("sidebar", e)} />
          </>
        ) : null}

        {/* Centre Workspace */}
        <section className="nbs-centre">
          {/* Paper Controls & Formatting Subbar */}
          <div className="nbs-subbar">
            <div className="nbs-subbar-group">
              {viewMode !== "canvas" ? (
                <>
                  <button type="button" className="nbs-tool-btn" onClick={() => applyFormat("## ")} title="Heading">H2</button>
                  <button type="button" className="nbs-tool-btn" onClick={() => applyFormat("**", "**")} title="Bold (Ctrl+B)"><strong>B</strong></button>
                  <button type="button" className="nbs-tool-btn" onClick={() => applyFormat("*", "*")} title="Italic (Ctrl+I)"><em>I</em></button>
                  <button type="button" className="nbs-tool-btn" onClick={() => applyFormat("<u>", "</u>")} title="Underline (Ctrl+U)"><u>U</u></button>
                  <button type="button" className="nbs-tool-btn" onClick={() => applyFormat("- [ ] ")} title="Checklist">☐</button>
                  <button type="button" className="nbs-tool-btn" onClick={() => applyFormat("`", "`")} title="Inline Code">&lt;/&gt;</button>
                  <button type="button" className="nbs-tool-btn" onClick={() => addConceptCard()} title="Insert Concept Card">◈ Concept</button>
                  <span className="nbs-sep" />
                  <button
                    type="button"
                    className={`nbs-tool-btn ${paperPreview ? "is-active" : ""}`}
                    onClick={() => setPaperPreview((v) => !v)}
                  >
                    {paperPreview ? "Edit" : "Preview"}
                  </button>
                  <button
                    type="button"
                    className={`nbs-tool-btn ${serifFont ? "is-active" : ""}`}
                    onClick={() => {
                      setSerifFont((v) => !v);
                      scheduleSave();
                    }}
                    title="Toggle Editorial Serif Typography"
                  >
                    {serifFont ? "Serif" : "Sans"}
                  </button>
                </>
              ) : (
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {nodes.length} nodes · {edges.length} connections · Double-click any node to edit
                </span>
              )}
            </div>

            <div className="nbs-subbar-group">
              {/* Paper Style Selector */}
              {viewMode !== "canvas" ? (
                <div style={{ position: "relative" }}>
                  <button
                    type="button"
                    className={`nbs-tool-btn ${paperMenuOpen ? "is-active" : ""}`}
                    onClick={() => { setPaperMenuOpen((v) => !v); setMoreMenuOpen(false); }}
                    aria-expanded={paperMenuOpen}
                  >
                    <span>Paper: {currentPaperMeta.label} ▾</span>
                  </button>
                  {paperMenuOpen ? (
                    <div className="nbs-popover" role="menu">
                      {PAPER_STYLES.map((ps) => (
                        <button
                          key={ps.id}
                          type="button"
                          role="menuitem"
                          className={`nbs-popover-item ${paperStyle === ps.id ? "is-active" : ""}`}
                          onClick={() => {
                            setPaperStyle(ps.id);
                            setPaperMenuOpen(false);
                            scheduleSave();
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600 }}>{ps.label}</div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 400 }}>{ps.desc}</div>
                          </div>
                          {paperStyle === ps.id ? <span>✓</span> : null}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <button type="button" className="nbs-tool-btn" disabled={historyPast.length === 0} onClick={handleUndo} title="Undo">↩</button>
              <button type="button" className="nbs-tool-btn" disabled={historyFuture.length === 0} onClick={handleRedo} title="Redo">↪</button>

              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  className="nbs-tool-btn"
                  onClick={() => { setMoreMenuOpen((v) => !v); setPaperMenuOpen(false); }}
                  aria-label="More page options"
                >
                  •••
                </button>
                {moreMenuOpen ? (
                  <div className="nbs-popover" role="menu">
                    <button type="button" className="nbs-popover-item" onClick={() => { setMoreMenuOpen(false); setHistoryOpen(true); }}>
                      Version History
                    </button>
                    <button type="button" className="nbs-popover-item" onClick={() => { setMoreMenuOpen(false); setLinkModalOpen(true); }}>
                      Connect Item…
                    </button>
                    <button type="button" className="nbs-popover-item" onClick={() => { setMoreMenuOpen(false); exportMarkdown(); }}>
                      Export Markdown (.md)
                    </button>
                    <button type="button" className="nbs-popover-item" onClick={() => { setMoreMenuOpen(false); exportJson(); }}>
                      Export Backup (.json)
                    </button>
                    <button type="button" className="nbs-popover-item" onClick={() => { setMoreMenuOpen(false); exportDiagramSvg(); }}>
                      Export Diagram (.svg)
                    </button>
                    <button type="button" className="nbs-popover-item" onClick={() => { setMoreMenuOpen(false); setPlanModalOpen(true); }}>
                      Convert to Plan…
                    </button>
                    <div style={{ height: 1, background: "var(--border)", margin: "4px 6px" }} />
                    {(() => {
                      const activeRec = list.find((n) => n.id === activeId);
                      if (!activeRec) return null;
                      return (
                        <>
                          <button type="button" className="nbs-popover-item" onClick={() => { setMoreMenuOpen(false); void handleMoveFolder(activeRec); }}>
                            Move to Folder…
                          </button>
                          <button type="button" className="nbs-popover-item" onClick={() => { setMoreMenuOpen(false); void handleDuplicateNotebook(activeRec.id); }}>
                            Duplicate Page
                          </button>
                          <button type="button" className="nbs-popover-item" onClick={() => { setMoreMenuOpen(false); void handleToggleArchive(activeRec); }}>
                            {archived ? "Restore from Archive" : "Archive Page"}
                          </button>
                          <button type="button" className="nbs-popover-item" style={{ color: "var(--rose)" }} onClick={() => { setMoreMenuOpen(false); void handleDeleteNotebook(activeRec.id); }}>
                            Delete Page
                          </button>
                        </>
                      );
                    })()}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {/* Alerts / Notices / Plan Detection */}
          {error ? (
            <div style={{ padding: "8px 16px 0" }}>
              <ErrorBanner message={error} onRetry={() => setError("")} />
            </div>
          ) : null}

          {notice ? (
            <div
              style={{
                margin: "8px 16px 0",
                padding: "8px 14px",
                borderRadius: 9,
                border: "1px solid var(--green)",
                background: "var(--green-soft)",
                fontSize: 12.5,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
              }}
            >
              <span>{notice}</span>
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
                margin: "8px 16px 0",
                padding: "8px 14px",
                borderRadius: 9,
                border: "1px solid var(--la-brand-border)",
                background: "var(--la-brand-soft)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
                fontSize: 12.5,
              }}
            >
              <span>
                <strong>Plan detected:</strong> {planSuggestion.reason}
              </span>
              <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" onClick={() => setPlanModalOpen(true)}>
                Preview &amp; Convert →
              </button>
            </div>
          ) : null}

          {/* Main Stage Grid */}
          {loading ? (
            <div style={{ padding: 36, display: "flex", justifyContent: "center" }}>
              <div className="nbs-paper-sheet nbs-paper-clean" style={{ opacity: 0.7 }}>
                <div className="skeleton" style={{ height: 34, width: "52%", borderRadius: 8, marginBottom: 20 }} />
                <div className="skeleton" style={{ height: 14, width: "92%", borderRadius: 6, marginBottom: 12 }} />
                <div className="skeleton" style={{ height: 14, width: "86%", borderRadius: 6, marginBottom: 12 }} />
                <div className="skeleton" style={{ height: 14, width: "74%", borderRadius: 6 }} />
              </div>
            </div>
          ) : (
            <div ref={stageRef} className={`nbs-stage-grid ${viewMode === "split" ? "is-split" : ""}`}>
              {/* Realistic Paper Sheet Surface */}
              {viewMode !== "canvas" ? (
                <div
                  className={`nbs-desk ${paperStyle === "minimal" ? "is-minimal" : ""}`}
                  style={viewMode === "split" ? { flex: `0 0 ${splitPct}%` } : undefined}
                  onClick={() => {
                    setPaperMenuOpen(false);
                    setMoreMenuOpen(false);
                  }}
                >
                  <article className={`nbs-paper-sheet nbs-paper-${paperStyle}`}>
                    <div className="nbs-paper-meta">
                      <div className="nbs-paper-badges">
                        <span className="nbs-meta-tag">{folder}</span>
                        <span className="nbs-meta-tag">{currentPaperMeta.label}</span>
                        {favorite ? <span className="nbs-meta-tag">★ Favorite</span> : null}
                        {archived ? <span className="nbs-meta-tag">Archived</span> : null}
                      </div>
                      <span>
                        {wordCount} words · {readMinutes} min read
                      </span>
                    </div>

                    <input
                      className={`nbs-doc-title ${serifFont ? "is-serif" : ""}`}
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        scheduleSave();
                      }}
                      placeholder="Untitled page…"
                      aria-label="Page title"
                    />

                    <div className="nbs-doc-subtitle-row">
                      <span>Type <kbd style={{ padding: "1px 5px", borderRadius: 4, border: "1px solid var(--border)", fontSize: 11 }}>/</kbd> for commands</span>
                      <span>·</span>
                      <span>Select text to format or ask AI</span>
                      {linkedPlanId ? (
                        <>
                          <span>·</span>
                          <Link href={`/plan/${linkedPlanId}`} style={{ color: "var(--text-accent)", textDecoration: "none", fontWeight: 600 }}>
                            Linked Plan: {linkedPlanTitle || "Open"} →
                          </Link>
                        </>
                      ) : null}
                    </div>

                    <div style={{ position: "relative" }}>
                      {paperPreview ? (
                        <div className={`nbs-doc-preview ${serifFont ? "is-serif" : ""}`}>
                          <MarkdownView content={content || "*Nothing written yet — switch to Edit to start writing.*"} />
                        </div>
                      ) : (
                        <textarea
                          ref={textareaRef}
                          className={`nbs-doc-textarea ${serifFont ? "is-serif" : ""}`}
                          value={content}
                          onChange={handleEditorChange}
                          onMouseUp={(e) => captureTextSelection(e)}
                          onKeyUp={() => captureTextSelection()}
                          onKeyDown={(e) => {
                            if (slashOpen && filteredSlash.length > 0) {
                              if (e.key === "ArrowDown") {
                                e.preventDefault();
                                setSlashIdx((i) => (i + 1) % filteredSlash.length);
                              } else if (e.key === "ArrowUp") {
                                e.preventDefault();
                                setSlashIdx((i) => (i - 1 + filteredSlash.length) % filteredSlash.length);
                              } else if (e.key === "Enter") {
                                e.preventDefault();
                                runSlashCommand(filteredSlash[slashIdx]);
                              } else if (e.key === "Escape") {
                                setSlashOpen(false);
                              }
                            }
                          }}
                          placeholder="Start writing your thoughts, study notes, or project blueprint… Type / to insert headings, tables, checklists, code, math, concept cards, or flowcharts."
                        />
                      )}

                      {/* Slash Command Popover */}
                      {slashOpen && filteredSlash.length > 0 ? (
                        <div className="nbs-slash-menu" role="listbox" style={{ top: 44, left: 0 }}>
                          <div className="nbs-slash-head">Insert Block</div>
                          {filteredSlash.map((cmd, idx) => (
                            <button
                              key={cmd.id}
                              type="button"
                              role="option"
                              aria-selected={idx === slashIdx}
                              className={`nbs-slash-item ${idx === slashIdx ? "is-active" : ""}`}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                runSlashCommand(cmd);
                              }}
                            >
                              <span className="nbs-slash-icon">{cmd.icon}</span>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{cmd.label}</div>
                                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{cmd.desc}</div>
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    {/* Concept Builder Cards */}
                    {concepts.length > 0 ? (
                      <div className="nbs-concepts-section">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                          <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text-muted)" }}>
                            Concept Cards ({concepts.length})
                          </span>
                          <button type="button" className="nbs-tool-btn" onClick={() => addConceptCard()}>
                            + Add Concept
                          </button>
                        </div>
                        {concepts.map((card) => (
                          <ConceptCardEditor
                            key={card.id}
                            card={card}
                            onChange={(patch) => {
                              setConcepts((prev) => prev.map((c) => (c.id === card.id ? { ...c, ...patch } : c)));
                              scheduleSave();
                            }}
                            onRemove={() => {
                              pushHistory();
                              setConcepts((prev) => prev.filter((c) => c.id !== card.id));
                              scheduleSave();
                            }}
                            onAddToCanvas={(c) => {
                              pushHistory();
                              setNodes((prev) => [
                                ...prev,
                                {
                                  id: makeNbId("nd"),
                                  type: "concept",
                                  shape: "card",
                                  label: c.title,
                                  detail: c.definition || c.explanation || "Linked concept",
                                  x: 120 + (prev.length % 3) * 220,
                                  y: 80 + Math.floor(prev.length / 3) * 130,
                                  color: c.color,
                                },
                              ]);
                              setViewMode("split");
                              scheduleSave();
                            }}
                          />
                        ))}
                      </div>
                    ) : null}

                    {/* Visual Knowledge Connections Bar */}
                    <div className="nbs-links-bar">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--text-muted)" }}>
                          Connected Knowledge ({linkedItems.length + (linkedPlanId ? 1 : 0)})
                        </span>
                        <button type="button" className="nbs-tool-btn" onClick={() => setLinkModalOpen(true)}>
                          + Connect
                        </button>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {linkedPlanId ? (
                          <Link href={`/plan/${linkedPlanId}`} className="nbs-link-chip">
                            <span style={{ color: "var(--text-accent)", fontWeight: 700 }}>PLAN</span>
                            <span>{linkedPlanTitle || "Linked Plan"} →</span>
                          </Link>
                        ) : null}
                        {nodes.length > 0 ? (
                          <button
                            type="button"
                            className="nbs-link-chip"
                            style={{ cursor: "pointer" }}
                            onClick={() => setViewMode("canvas")}
                          >
                            <span style={{ color: "#10B981", fontWeight: 700 }}>DIAGRAM</span>
                            <span>{nodes.length} nodes · {edges.length} links</span>
                          </button>
                        ) : null}
                        {linkedItems.map((item) =>
                          item.href ? (
                            <Link key={item.id} href={item.href} className="nbs-link-chip">
                              <span style={{ textTransform: "uppercase", fontSize: 10, fontWeight: 700, opacity: 0.7 }}>{item.kind}</span>
                              <span>{item.title}</span>
                            </Link>
                          ) : (
                            <span key={item.id} className="nbs-link-chip">
                              <span style={{ textTransform: "uppercase", fontSize: 10, fontWeight: 700, opacity: 0.7 }}>{item.kind}</span>
                              <span>{item.title}</span>
                              <button
                                type="button"
                                style={{ border: "none", background: "transparent", cursor: "pointer", color: "var(--text-muted)", padding: 0 }}
                                onClick={() => {
                                  setLinkedItems((prev) => prev.filter((l) => l.id !== item.id));
                                  scheduleSave();
                                }}
                              >
                                ×
                              </button>
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  </article>
                </div>
              ) : null}

              {viewMode === "split" ? (
                <div className="nbs-splitter" onPointerDown={(e) => startResize("split", e)} />
              ) : null}

              {/* Spatial Flowchart & Mind Map Canvas */}
              {viewMode !== "write" ? (
                <NotebookCanvas
                  nodes={nodes}
                  edges={edges}
                  viewport={viewport}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={setSelectedNodeId}
                  onChangeNodes={(next) => {
                    setNodes(next);
                    scheduleSave();
                  }}
                  onChangeEdges={(next) => {
                    setEdges(next);
                    scheduleSave();
                  }}
                  onChangeViewport={(next) => {
                    setViewport(next);
                    scheduleSave();
                  }}
                  onCommitHistory={pushHistory}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  canUndo={historyPast.length > 0}
                  canRedo={historyFuture.length > 0}
                  onAskAiForNode={(node) => {
                    setSelectedNodeId(node.id);
                    setAiMode("explain");
                    setAiOpen(true);
                  }}
                  onExportSvg={exportDiagramSvg}
                />
              ) : null}
            </div>
          )}
        </section>

        {/* Right Contextual AI Assistant */}
        {aiOpen ? (
          <>
            <div className="nbs-splitter" onPointerDown={(e) => startResize("ai", e)} />
            <aside className="nbs-ai-panel" style={{ width: aiWidth }} aria-label="Notebook AI Assistant">
              <div className="nbs-ai-head">
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>Notebook AI</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    Context: {selectedNode ? `Node "${selectedNode.label}"` : selectedText ? "Selected excerpt" : "Full page + diagram"}
                  </div>
                </div>
                <button type="button" className="nbs-icon-btn" onClick={() => setAiOpen(false)} aria-label="Close AI assistant">
                  ×
                </button>
              </div>

              <div className="nbs-ai-body">
                <div className="nbs-ai-chip-grid">
                  {AI_MODE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`nbs-ai-chip ${aiMode === opt.id ? "is-active" : ""}`}
                      onClick={() => setAiMode(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <textarea
                  className="ws-textarea"
                  rows={3}
                  style={{ fontSize: 12.5, minHeight: 72 }}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Optional instruction (e.g. 'Create a flowchart explaining how web app login works')…"
                />

                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="ws-btn ws-btn-primary ws-btn-sm"
                    style={{ flex: 1 }}
                    disabled={aiBusy || !activeId}
                    onClick={() => void runAiAssist()}
                  >
                    {aiBusy ? "Thinking…" : "Run with Context"}
                  </button>
                  <button
                    type="button"
                    className="ws-btn ws-btn-sm"
                    onClick={() => setPlanModalOpen(true)}
                  >
                    To Plan
                  </button>
                </div>

                {/* Text Proposal (User explicitly accepts, edits, or rejects) */}
                {aiProposal ? (
                  <div className="nbs-proposal-card">
                    <div className="nbs-proposal-head">
                      <span>Proposed Change</span>
                      <span style={{ fontSize: 10.5, opacity: 0.8 }}>Review before inserting</span>
                    </div>
                    <div className="nbs-proposal-body">
                      <textarea
                        className="nbs-concept-textarea"
                        style={{ minHeight: 140, fontSize: 12.5, marginBottom: 8 }}
                        value={aiProposal}
                        onChange={(e) => setAiProposal(e.target.value)}
                        aria-label="Edit AI proposal"
                      />
                      {aiMeta ? (
                        <div style={{ fontSize: 10.5, color: "var(--text-faint)" }}>
                          {[aiMeta.provider, aiMeta.model].filter(Boolean).join(" · ")} · {aiMeta.usageSource === "actual" ? "Actual tokens" : "Estimated"}
                        </div>
                      ) : null}
                    </div>
                    <div className="nbs-proposal-actions">
                      <button
                        type="button"
                        className="ws-btn ws-btn-primary ws-btn-sm"
                        onClick={() => {
                          pushHistory();
                          setContent((prev) => `${prev.trim()}\n\n${aiProposal}`.trim());
                          setAiProposal("");
                          scheduleSave();
                          showNotice("Appended AI suggestion to your page.");
                        }}
                      >
                        Append
                      </button>
                      {selRange ? (
                        <button
                          type="button"
                          className="ws-btn ws-btn-sm"
                          onClick={() => {
                            pushHistory();
                            setContent((prev) => prev.slice(0, selRange.start) + aiProposal + prev.slice(selRange.end));
                            setAiProposal("");
                            setSelRange(null);
                            scheduleSave();
                            showNotice("Replaced selected text.");
                          }}
                        >
                          Replace Selection
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm"
                        onClick={() => {
                          addConceptCard({
                            title: selectedNode?.label || title || "AI Concept",
                            explanation: aiProposal.slice(0, 1200),
                          });
                          setAiProposal("");
                        }}
                      >
                        As Concept
                      </button>
                      <button type="button" className="ws-btn ws-btn-sm" onClick={() => setAiProposal("")}>
                        Reject
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Diagram Proposal (Editable flowchart preview!) */}
                {aiDiagramProposal ? (
                  <div className="nbs-proposal-card">
                    <div className="nbs-proposal-head">
                      <span>Proposed Flowchart</span>
                      <span>{aiDiagramProposal.nodes.length} nodes</span>
                    </div>
                    <div className="nbs-proposal-body">
                      <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 8 }}>
                        {aiDiagramProposal.nodes.slice(0, 8).map((n) => (
                          <div key={n.id} style={{ fontSize: 12, padding: "4px 8px", borderRadius: 6, background: "var(--bg-input)", border: "1px solid var(--border)" }}>
                            <strong>{n.label}</strong>
                            {n.detail ? <span style={{ color: "var(--text-muted)" }}> — {n.detail}</span> : null}
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="nbs-proposal-actions">
                      <button
                        type="button"
                        className="ws-btn ws-btn-primary ws-btn-sm"
                        onClick={() => {
                          pushHistory();
                          setNodes((prev) => [...prev, ...aiDiagramProposal.nodes]);
                          setEdges((prev) => [...prev, ...aiDiagramProposal.edges]);
                          setAiDiagramProposal(null);
                          setViewMode((m) => (m === "write" ? "split" : m));
                          scheduleSave();
                          showNotice("Inserted editable flowchart onto canvas.");
                        }}
                      >
                        Add to Canvas
                      </button>
                      <button type="button" className="ws-btn ws-btn-sm" onClick={() => setAiDiagramProposal(null)}>
                        Reject
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </aside>
          </>
        ) : null}
      </div>

      {/* Floating Text Selection Toolbar */}
      {selToolbarPos && selectedText ? (
        <div
          className="nbs-sel-toolbar"
          style={{ top: selToolbarPos.y, left: selToolbarPos.x }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <button type="button" className="nbs-tool-btn" onClick={() => applyFormat("**", "**")}><strong>B</strong></button>
          <button type="button" className="nbs-tool-btn" onClick={() => applyFormat("*", "*")}><em>I</em></button>
          <button type="button" className="nbs-tool-btn" onClick={() => applyFormat("<u>", "</u>")}><u>U</u></button>
          <button type="button" className="nbs-tool-btn" onClick={() => applyFormat("`", "`")}>&lt;/&gt;</button>
          <span className="nbs-sep" />
          <button
            type="button"
            className="nbs-tool-btn is-active"
            onClick={() => {
              setSelToolbarPos(null);
              setAiMode("explain");
              setAiOpen(true);
            }}
          >
            Ask AI
          </button>
          <button
            type="button"
            className="nbs-tool-btn"
            onClick={() => {
              addConceptCard({ title: selectedText.slice(0, 48), definition: selectedText });
              setSelToolbarPos(null);
            }}
          >
            Concept
          </button>
        </div>
      ) : null}

      {/* Editable Convert-to-Plan Modal */}
      <ConvertToPlanModal
        open={planModalOpen}
        title={title}
        content={content}
        nodes={nodes}
        suggestedType={planSuggestion?.suggestedType || "project_plan"}
        busy={converting}
        onClose={() => setPlanModalOpen(false)}
        onConfirm={(p) => void handleConfirmPlanConvert(p)}
      />

      {/* Version History Modal */}
      <VersionHistoryModal
        open={historyOpen}
        versions={versions}
        onClose={() => setHistoryOpen(false)}
        onSaveSnapshot={saveSnapshot}
        onRestore={(v) => {
          pushHistory();
          setTitle(v.title);
          setContent(v.content);
          setNodes(v.nodes);
          setEdges(v.edges);
          setConcepts(v.concepts || []);
          setHistoryOpen(false);
          scheduleSave();
          showNotice("Restored version snapshot.");
        }}
      />

      {/* Visual Knowledge Connections Modal */}
      <LinkKnowledgeModal
        open={linkModalOpen}
        notebooks={list}
        onClose={() => setLinkModalOpen(false)}
        onAddLink={(item) => {
          setLinkedItems((prev) => [...prev, item]);
          scheduleSave();
          showNotice(`Connected "${item.title}".`);
        }}
      />
    </div>
  );
}
