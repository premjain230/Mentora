"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import { prepareAndUploadLibraryFile } from "@/lib/workspace/storage-upload";
import type {
  LibraryResource,
  ProjectStatus,
  ResearchDocument,
  ResearchDocumentType,
  ResearchFindingType,
  ResearchMessage,
  ResearchNote,
  ResearchProject,
  ResearchSource,
  ResearchSourceType,
} from "@/lib/workspace/types";
import { MarkdownView } from "./MarkdownView";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  StatusPill,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";

type ResearchTab = "investigate" | "sources" | "notes" | "documents" | "overview";

interface ResearchDetailResponse {
  project: ResearchProject;
  sources: ResearchSource[];
  notes: ResearchNote[];
  documents: ResearchDocument[];
  messages: ResearchMessage[];
}

interface WebCandidate {
  title: string;
  url: string;
  publication?: string | null;
  authors?: string | null;
  publishedAt?: string | null;
  doi?: string | null;
  snippet: string;
  credibility?: string;
}

function normalizeUrlKey(raw?: string | null): string {
  if (!raw) return "";
  return String(raw).trim().toLowerCase().replace(/\/+$/, "");
}

function normalizeDoiKey(raw?: string | null): string {
  if (!raw) return "";
  return String(raw).trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
}

function normalizeTitleKey(raw?: string | null): string {
  return String(raw || "").replace(/\s+/g, " ").trim().toLowerCase();
}

function getCandidateKey(cand: { title?: string | null; url?: string | null; doi?: string | null }): string {
  const doi = normalizeDoiKey(cand.doi);
  if (doi) return `doi:${doi}`;
  const url = normalizeUrlKey(cand.url);
  if (url) return `url:${url}`;
  return `title:${normalizeTitleKey(cand.title)}`;
}

export function ResearchWorkspaceView({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ResearchTab>("investigate");
  const [data, setData] = useState<ResearchDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Research AI state
  const [question, setQuestion] = useState("");
  const [useWebSearch, setUseWebSearch] = useState(true);
  const [asking, setAsking] = useState(false);
  const [webCandidates, setWebCandidates] = useState<WebCandidate[]>([]);
  const [suggestedQueries, setSuggestedQueries] = useState<string[]>([]);

  // Sources tab state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchingWeb, setSearchingWeb] = useState(false);
  const [searchResults, setSearchResults] = useState<WebCandidate[]>([]);
  const [showAddSource, setShowAddSource] = useState(false);
  const [srcTitle, setSrcTitle] = useState("");
  const [srcType, setSrcType] = useState<ResearchSourceType>("paper");
  const [srcUrl, setSrcUrl] = useState("");
  const [srcAuthors, setSrcAuthors] = useState("");
  const [srcPub, setSrcPub] = useState("");
  const [srcSnippet, setSrcSnippet] = useState("");
  const [savingSource, setSavingSource] = useState(false);
  const [uploadingSource, setUploadingSource] = useState(false);
  const [savingCandidateKeys, setSavingCandidateKeys] = useState<Record<string, boolean>>({});
  const [deletingSourceIds, setDeletingSourceIds] = useState<Record<string, boolean>>({});
  const [linkingResourceIds, setLinkingResourceIds] = useState<Record<string, boolean>>({});
  const [pendingItemDelete, setPendingItemDelete] = useState<{ kind: "source" | "note"; id: string; title: string } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const [libraryPickerOpen, setLibraryPickerOpen] = useState(false);
  const [libraryItems, setLibraryItems] = useState<LibraryResource[]>([]);

  // Notes tab state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteType, setNoteType] = useState<ResearchFindingType>("fact");
  const [notePinned, setNotePinned] = useState(false);
  const [noteSourceIds, setNoteSourceIds] = useState<string[]>([]);
  const [savingNote, setSavingNote] = useState(false);

  // Documents / Reports tab state
  const [docType, setDocType] = useState<ResearchDocumentType>("report");
  const [docTitle, setDocTitle] = useState("");
  const [generatingDoc, setGeneratingDoc] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);

  // Overview edit state
  const [editName, setEditName] = useState("");
  const [editObjective, setEditObjective] = useState("");
  const [editOverview, setEditOverview] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editInstructions, setEditInstructions] = useState("");
  const [editStatus, setEditStatus] = useState<ProjectStatus>("active");
  const [savingProject, setSavingProject] = useState(false);

  // Confirm delete dialog
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  const loadWorkspace = useCallback(
    async (opts: { silent?: boolean } = {}) => {
      if (!opts.silent) setLoading(true);
      setError("");
      try {
        const res = await workspaceRequest<ResearchDetailResponse>("research", {
          query: { id: projectId },
        });
        setData(res);
        setEditName(res.project.name);
        setEditObjective(res.project.objective);
        setEditOverview(res.project.overview);
        setEditDescription(res.project.description);
        setEditInstructions(res.project.projectInstructions);
        setEditStatus(res.project.status);
        setSelectedDocId((prev) => prev || res.documents[0]?.id || null);
      } catch (err: any) {
        setError(err?.message || "Could not load research project.");
      } finally {
        if (!opts.silent) setLoading(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(""), 4000);
  };

  const isSourceSaved = useCallback(
    (cand: { title?: string | null; url?: string | null; doi?: string | null }): boolean => {
      const saved = data?.sources || [];
      if (saved.length === 0) return false;
      const candDoi = normalizeDoiKey(cand.doi);
      const candUrl = normalizeUrlKey(cand.url);
      const candTitle = normalizeTitleKey(cand.title);
      return saved.some((s) => {
        if (candDoi && normalizeDoiKey(s.doi) === candDoi) return true;
        if (candUrl && normalizeUrlKey(s.url) === candUrl) return true;
        if (!candUrl && !candDoi && candTitle && normalizeTitleKey(s.title) === candTitle) {
          return true;
        }
        return false;
      });
    },
    [data?.sources]
  );

  const handleAsk = async (e?: React.FormEvent, overrideQ?: string) => {
    e?.preventDefault();
    const q = (overrideQ ?? question).trim();
    if (!q || asking) return;
    setAsking(true);
    setError("");
    if (!overrideQ) setQuestion("");
    try {
      const res = await workspaceRequest<{
        userMessage: ResearchMessage;
        assistantMessage: ResearchMessage;
        webCandidates: WebCandidate[];
        suggestedNextQueries: string[];
      }>("research", {
        method: "POST",
        body: {
          action: "ask",
          projectId,
          question: q,
          useWebSearch,
        },
      });

      setData((prev) =>
        prev
          ? {
              ...prev,
              messages: [...prev.messages, res.userMessage, res.assistantMessage],
            }
          : prev
      );
      setWebCandidates(res.webCandidates || []);
      setSuggestedQueries(res.suggestedNextQueries || []);
    } catch (err: any) {
      setError(err?.message || "Research AI request failed.");
      if (!overrideQ) setQuestion(q);
    } finally {
      setAsking(false);
    }
  };

  const handleSaveCandidateSource = async (cand: WebCandidate) => {
    const key = getCandidateKey(cand);
    if (savingCandidateKeys[key]) return;
    if (isSourceSaved(cand)) {
      showTempNotice(`Already saved: ${cand.title}`);
      return;
    }

    setError("");
    setSavingCandidateKeys((prev) => ({ ...prev, [key]: true }));
    try {
      const res = await workspaceRequest<{
        source: ResearchSource;
        project?: ResearchProject;
        deduplicated?: boolean;
      }>("research", {
        method: "POST",
        body: {
          action: "add_source",
          projectId,
          title: cand.title,
          type: cand.credibility === "peer_reviewed" ? "paper" : "web",
          url: cand.url,
          authors: cand.authors || undefined,
          publication: cand.publication || undefined,
          publishedAt: cand.publishedAt || undefined,
          doi: cand.doi || undefined,
          snippet: cand.snippet,
          credibility: cand.credibility || "web",
        },
      });
      setData((prev) => {
        if (!prev) return prev;
        const withoutDup = prev.sources.filter((s) => s.id !== res.source.id);
        const nextSources = [res.source, ...withoutDup];
        return {
          ...prev,
          project: res.project || { ...prev.project, sourceCount: nextSources.length },
          sources: nextSources,
        };
      });
      showTempNotice(
        res.deduplicated
          ? `Already in project sources: ${res.source.title}`
          : `Saved source: ${res.source.title}`
      );
    } catch (err: any) {
      setError(err?.message || "Could not save source.");
    } finally {
      setSavingCandidateKeys((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSaveAnswerAsNote = async (msg: ResearchMessage) => {
    try {
      const firstLine = msg.content.split("\n")[0].replace(/^#+\s*/, "").slice(0, 120);
      const res = await workspaceRequest<{ note: ResearchNote }>("research", {
        method: "POST",
        body: {
          action: "create_note",
          projectId,
          title: firstLine || "AI Research Finding",
          content: msg.content,
          findingType: "summary",
          linkedSourceIds: msg.citations
            .map((c) => c.sourceId)
            .filter((x): x is string => Boolean(x)),
        },
      });
      setData((prev) => (prev ? { ...prev, notes: [res.note, ...prev.notes] } : prev));
      showTempNotice("Saved finding to Research Notes & Library.");
    } catch (err: any) {
      setError(err?.message || "Could not save note.");
    }
  };

  const handleWebSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || searchingWeb) return;
    setSearchingWeb(true);
    setError("");
    try {
      const res = await workspaceRequest<{ results: WebCandidate[] }>("research", {
        method: "POST",
        body: {
          action: "web_search",
          query: searchQuery.trim(),
          academicPriority: true,
        },
      });
      setSearchResults(res.results || []);
    } catch (err: any) {
      setError(err?.message || "Search failed.");
    } finally {
      setSearchingWeb(false);
    }
  };

  const handleAddManualSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcTitle.trim() || savingSource) return;
    if (isSourceSaved({ title: srcTitle.trim(), url: srcUrl.trim() || null })) {
      setError("This source is already saved in the project.");
      return;
    }
    setSavingSource(true);
    setError("");
    try {
      const res = await workspaceRequest<{
        source: ResearchSource;
        project?: ResearchProject;
        deduplicated?: boolean;
      }>("research", {
        method: "POST",
        body: {
          action: "add_source",
          projectId,
          title: srcTitle.trim(),
          type: srcType,
          url: srcUrl.trim() || undefined,
          authors: srcAuthors.trim() || undefined,
          publication: srcPub.trim() || undefined,
          snippet: srcSnippet.trim(),
        },
      });
      setData((prev) => {
        if (!prev) return prev;
        const withoutDup = prev.sources.filter((s) => s.id !== res.source.id);
        const nextSources = [res.source, ...withoutDup];
        return {
          ...prev,
          project: res.project || { ...prev.project, sourceCount: nextSources.length },
          sources: nextSources,
        };
      });
      setSrcTitle("");
      setSrcUrl("");
      setSrcAuthors("");
      setSrcPub("");
      setSrcSnippet("");
      setShowAddSource(false);
      showTempNotice(
        res.deduplicated
          ? "Source already exists in project."
          : "Source added and linked to Library."
      );
    } catch (err: any) {
      setError(err?.message || "Failed to add source.");
    } finally {
      setSavingSource(false);
    }
  };

  const handleOpenLibraryPicker = async () => {
    setLibraryPickerOpen(true);
    try {
      const res = await workspaceRequest<{ resources: LibraryResource[] }>("library", {
        query: { limit: 40 },
      });
      setLibraryItems(res.resources || []);
    } catch (err: any) {
      setError(err?.message || "Could not load Library resources.");
    }
  };

  const handleLinkLibraryResource = async (resource: LibraryResource) => {
    if (!data || linkingResourceIds[resource.id]) return;
    setLinkingResourceIds((prev) => ({ ...prev, [resource.id]: true }));
    setError("");
    try {
      await workspaceRequest("library", {
        method: "POST",
        body: {
          action: "link_to_project",
          id: resource.id,
          workspace: "research",
          projectId,
          projectName: data.project.name,
        },
      });
      setLibraryPickerOpen(false);
      await loadWorkspace({ silent: true });
      showTempNotice(`Linked "${resource.title}" without duplicating files.`);
    } catch (err: any) {
      setError(err?.message || "Failed to link Library resource.");
    } finally {
      setLinkingResourceIds((prev) => {
        const next = { ...prev };
        delete next[resource.id];
        return next;
      });
    }
  };

  const handleFileUploadSource = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !data || uploadingSource) return;
    setUploadingSource(true);
    setError("");
    try {
      const prepared = await prepareAndUploadLibraryFile(file);

      const libRes = await workspaceRequest<{ resource: LibraryResource }>("library", {
        method: "POST",
        body: {
          action: "create_resource",
          title: file.name,
          resourceType: "uploaded_file",
          mimeType: prepared.mimeType,
          fileName: file.name,
          sizeBytes: prepared.sizeBytes,
          storagePath: prepared.storagePath,
          externalUrl: prepared.downloadUrl,
          textContent: prepared.textContent,
          folder: data.project.name,
        },
      });

      await workspaceRequest("library", {
        method: "POST",
        body: {
          action: "link_to_project",
          id: libRes.resource.id,
          workspace: "research",
          projectId,
          projectName: data.project.name,
        },
      });
      await loadWorkspace({ silent: true });
      showTempNotice(`Uploaded & linked "${file.name}".`);
    } catch (err: any) {
      setError(err?.message || "Upload failed.");
    } finally {
      setUploadingSource(false);
      e.target.value = "";
    }
  };

  const handleDeleteSource = async (sourceId: string) => {
    if (deletingSourceIds[sourceId]) return;
    setError("");
    setDeletingSourceIds((prev) => ({ ...prev, [sourceId]: true }));
    try {
      const res = await workspaceRequest<{
        ok: boolean;
        deleted: string;
        project?: ResearchProject;
      }>("research", {
        method: "POST",
        body: { action: "delete_source", projectId, sourceId },
      });
      setData((prev) => {
        if (!prev) return prev;
        const nextSources = prev.sources.filter((s) => s.id !== sourceId);
        return {
          ...prev,
          project: res.project || { ...prev.project, sourceCount: nextSources.length },
          sources: nextSources,
        };
      });
      setNoteSourceIds((prev) => prev.filter((id) => id !== sourceId));
      showTempNotice("Removed source from project.");
    } catch (err: any) {
      setError(err?.message || "Failed to delete source.");
    } finally {
      setDeletingSourceIds((prev) => {
        const next = { ...prev };
        delete next[sourceId];
        return next;
      });
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim() || savingNote) return;
    setSavingNote(true);
    try {
      const res = await workspaceRequest<{ note: ResearchNote }>("research", {
        method: "POST",
        body: {
          action: editingNoteId ? "update_note" : "create_note",
          projectId,
          noteId: editingNoteId || undefined,
          title: noteTitle.trim() || "Research Note",
          content: noteContent.trim(),
          findingType: noteType,
          pinned: notePinned,
          linkedSourceIds: noteSourceIds,
        },
      });
      setData((prev) => {
        if (!prev) return prev;
        const others = prev.notes.filter((n) => n.id !== res.note.id);
        return { ...prev, notes: [res.note, ...others] };
      });
      setEditingNoteId(null);
      setNoteTitle("");
      setNoteContent("");
      setNotePinned(false);
      setNoteSourceIds([]);
      showTempNotice("Note saved & synced to Library.");
    } catch (err: any) {
      setError(err?.message || "Could not save note.");
    } finally {
      setSavingNote(false);
    }
  };

  const handleEditNote = (note: ResearchNote) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNoteType(note.findingType);
    setNotePinned(note.pinned);
    setNoteSourceIds(note.linkedSourceIds || []);
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      await workspaceRequest("research", {
        method: "POST",
        body: { action: "delete_note", projectId, noteId },
      });
      setData((prev) =>
        prev ? { ...prev, notes: prev.notes.filter((n) => n.id !== noteId) } : prev
      );
    } catch (err: any) {
      setError(err?.message || "Failed to delete note.");
    }
  };

  const handleGenerateDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (generatingDoc) return;
    setGeneratingDoc(true);
    setError("");
    try {
      const res = await workspaceRequest<{ document: ResearchDocument }>("research", {
        method: "POST",
        body: {
          action: "generate_report",
          projectId,
          docType,
          title: docTitle.trim() || undefined,
        },
      });
      setData((prev) =>
        prev ? { ...prev, documents: [res.document, ...prev.documents] } : prev
      );
      setSelectedDocId(res.document.id);
      setDocTitle("");
      showTempNotice("Report generated & saved to Library.");
    } catch (err: any) {
      setError(err?.message || "Failed to generate research document.");
    } finally {
      setGeneratingDoc(false);
    }
  };

  const handleExportMarkdown = (docItem: ResearchDocument) => {
    const blob = new Blob([`# ${docItem.title}\n\n${docItem.content}`], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${docItem.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveProjectOverview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || savingProject) return;
    setSavingProject(true);
    try {
      const res = await workspaceRequest<{ project: ResearchProject }>("research", {
        method: "POST",
        body: {
          action: "update_project",
          projectId,
          name: editName.trim(),
          objective: editObjective.trim(),
          overview: editOverview.trim(),
          description: editDescription.trim(),
          projectInstructions: editInstructions.trim(),
          status: editStatus,
        },
      });
      setData((prev) => (prev ? { ...prev, project: res.project } : prev));
      showTempNotice("Project settings updated.");
    } catch (err: any) {
      setError(err?.message || "Could not update project.");
    } finally {
      setSavingProject(false);
    }
  };

  const handleDeleteProject = async () => {
    setDeletingProject(true);
    try {
      await workspaceRequest("research", {
        method: "POST",
        body: { action: "delete_project", projectId },
      });
      router.push("/research");
    } catch (err: any) {
      setError(err?.message || "Could not delete project.");
      setDeletingProject(false);
      setDeleteConfirmOpen(false);
    }
  };

  const handleConvertToPlan = async () => {
    if (!data) return;
    try {
      const res = await workspaceRequest<{ plan: { id: string } }>("planning", {
        method: "POST",
        body: {
          action: "create_plan",
          name: `${data.project.name} — Roadmap`,
          objective: data.project.objective || `Turn findings from ${data.project.name} into execution`,
          overview: data.project.overview,
          description: data.project.description,
          planType: "roadmap",
          category: "education",
          linkedResearchId: projectId,
        },
      });
      router.push(`/planning/${res.plan.id}`);
    } catch (err: any) {
      setError(err?.message || "Could not create linked plan.");
    }
  };

  if (loading && !data) {
    return (
      <div className="ws-shell">
        <WorkspaceTopbar
          breadcrumbs={[
            { label: "Dashboard", href: "/home" },
            { label: "Research", href: "/research" },
            { label: "Loading…" },
          ]}
        />
        <div className="ws-scroll">
          <div className="ws-container">
            <LoadingBlock rows={4} />
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="ws-shell">
        <WorkspaceTopbar
          breadcrumbs={[
            { label: "Dashboard", href: "/home" },
            { label: "Research", href: "/research" },
          ]}
        />
        <div className="ws-scroll">
          <div className="ws-container">
            <ErrorBanner message={error || "Research project not found."} onRetry={() => loadWorkspace()} />
          </div>
        </div>
      </div>
    );
  }

  const { project, sources, notes, documents, messages } = data;
  const activeDoc = documents.find((d) => d.id === selectedDocId) || documents[0] || null;

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Research", href: "/research" },
          { label: project.name },
        ]}
        actions={
          <>
            <StatusPill status={project.status} />
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              onClick={handleConvertToPlan}
              title="Create a linked Plan or Roadmap from this research"
            >
              Turn into Plan →
            </button>
          </>
        }
      />

      <div
        style={{
          padding: "14px 24px 0",
          borderBottom: "1px solid var(--border)",
          background: "var(--bg-base)",
        }}
      >
        <div className="ws-container">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap", marginBottom: 10 }}>
            <div>
              <h1 className="ws-h1" style={{ fontSize: 20 }}>
                {project.name}
              </h1>
              {project.objective ? (
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
                  {project.objective}
                </p>
              ) : null}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)", display: "flex", gap: 12, alignItems: "center" }}>
              <span>{sources.length} sources</span>
              <span>{notes.length} notes</span>
              <span>{documents.length} reports</span>
              <span>{project.progressPct}% depth</span>
            </div>
          </div>

          <div className="ws-tabs" role="tablist">
            {(
              [
                { id: "investigate", label: `Research AI (${messages.length})` },
                { id: "sources", label: `Sources (${sources.length})` },
                { id: "notes", label: `Notes (${notes.length})` },
                { id: "documents", label: `Documents & Reports (${documents.length})` },
                { id: "overview", label: "Overview & Instructions" },
              ] as { id: ResearchTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`ws-tab ${activeTab === tab.id ? "active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error || notice ? (
        <div
          style={{
            padding: "10px 24px 0",
            background: "var(--bg-base)",
          }}
        >
          <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {error ? <ErrorBanner message={error} onRetry={() => loadWorkspace({ silent: true })} /> : null}
            {notice ? (
              <div
                role="status"
                style={{
                  padding: "10px 14px",
                  borderRadius: 8,
                  background: "var(--green-soft)",
                  border: "1px solid color-mix(in srgb, var(--green) 35%, transparent)",
                  color: "var(--green)",
                  fontSize: 13,
                }}
              >
                {notice}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 16 }}>

          {/* ── TAB 1: RESEARCH AI ── */}
          {activeTab === "investigate" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {project.projectInstructions ? (
                <div className="ws-panel" style={{ padding: "10px 14px", fontSize: 12.5, color: "var(--text-secondary)" }}>
                  <strong style={{ color: "var(--text-primary)" }}>Active Project Instructions:</strong>{" "}
                  {project.projectInstructions}
                </div>
              ) : null}

              {messages.length === 0 ? (
                <EmptyState
                  title="Begin your research investigation"
                  description="Ask a research question. The Research AI retrieves your project instructions, saved sources, notes, and verified external references."
                />
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className="ws-panel"
                      style={{
                        background:
                          msg.role === "user" ? "var(--bg-elevated)" : "var(--bg-card)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 10 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span className={`ws-pill ${msg.role === "assistant" ? "ws-pill-accent" : ""}`}>
                            {msg.role === "user" ? "Researcher" : "Research AI"}
                          </span>
                          {msg.retrievedContextUsed ? (
                            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                              Memory: {msg.retrievedContextUsed.sourcesCount} sources ·{" "}
                              {msg.retrievedContextUsed.notesCount} notes ·{" "}
                              {msg.retrievedContextUsed.webResultsCount} web refs
                            </span>
                          ) : null}
                        </div>
                        {msg.role === "assistant" ? (
                          <button
                            type="button"
                            className="ws-btn ws-btn-sm"
                            onClick={() => handleSaveAnswerAsNote(msg)}
                          >
                            + Save as Note
                          </button>
                        ) : null}
                      </div>

                      <MarkdownView content={msg.content} />

                      {/* Epistemic Distinction: Facts vs Interpretations vs Hypotheses */}
                      {msg.epistemicSummary &&
                      (msg.epistemicSummary.establishedFacts?.length ||
                        msg.epistemicSummary.interpretations?.length ||
                        msg.epistemicSummary.hypothesesOrOpenQuestions?.length) ? (
                        <div
                          style={{
                            marginTop: 14,
                            paddingTop: 12,
                            borderTop: "1px solid var(--border)",
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                            gap: 10,
                            fontSize: 12,
                          }}
                        >
                          {msg.epistemicSummary.establishedFacts?.length ? (
                            <div className="ws-panel" style={{ padding: 10 }}>
                              <div className="ws-pill ws-pill-ok" style={{ marginBottom: 6 }}>
                                Established Findings
                              </div>
                              <ul style={{ margin: "0 0 0 16px", padding: 0, color: "var(--text-secondary)" }}>
                                {msg.epistemicSummary.establishedFacts.map((f, idx) => (
                                  <li key={idx}>{f}</li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                          {msg.epistemicSummary.interpretations?.length ? (
                            <div className="ws-panel" style={{ padding: 10 }}>
                              <div className="ws-pill ws-pill-accent" style={{ marginBottom: 6 }}>
                                Interpretations
                              </div>
                              <ul style={{ margin: "0 0 0 16px", padding: 0, color: "var(--text-secondary)" }}>
                                {msg.epistemicSummary.interpretations.map((f, idx) => (
                                  <li key={idx}>{f}</li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                          {msg.epistemicSummary.hypothesesOrOpenQuestions?.length ? (
                            <div className="ws-panel" style={{ padding: 10 }}>
                              <div className="ws-pill ws-pill-warn" style={{ marginBottom: 6 }}>
                                Hypotheses &amp; Open Questions
                              </div>
                              <ul style={{ margin: "0 0 0 16px", padding: 0, color: "var(--text-secondary)" }}>
                                {msg.epistemicSummary.hypothesesOrOpenQuestions.map((f, idx) => (
                                  <li key={idx}>{f}</li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      {/* Verified Citations */}
                      {msg.citations && msg.citations.length > 0 ? (
                        <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
                          <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-muted)", marginBottom: 6 }}>
                            VERIFIED CITATIONS
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                            {msg.citations.map((cit, cIdx) => (
                              <div
                                key={cIdx}
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  gap: 10,
                                  fontSize: 12,
                                  padding: "7px 10px",
                                  borderRadius: 6,
                                  background: "var(--bg-elevated)",
                                }}
                              >
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontWeight: 500 }}>
                                    {cit.url ? (
                                      <a href={cit.url} target="_blank" rel="noopener noreferrer">
                                        {cit.title}
                                      </a>
                                    ) : (
                                      cit.title
                                    )}
                                  </div>
                                  {cit.publication || cit.authors ? (
                                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                      {[cit.authors, cit.publication].filter(Boolean).join(" · ")}
                                    </div>
                                  ) : null}
                                </div>
                                {!cit.sourceId && cit.url ? (
                                  (() => {
                                    const citCand: WebCandidate = {
                                      title: cit.title,
                                      url: cit.url!,
                                      publication: cit.publication,
                                      authors: cit.authors,
                                      snippet: cit.snippet || "",
                                    };
                                    const key = getCandidateKey(citCand);
                                    const alreadySaved = isSourceSaved(citCand);
                                    const isSaving = Boolean(savingCandidateKeys[key]);
                                    return (
                                      <button
                                        type="button"
                                        className={`ws-btn ws-btn-sm ${alreadySaved ? "" : ""}`}
                                        disabled={alreadySaved || isSaving}
                                        onClick={() => handleSaveCandidateSource(citCand)}
                                      >
                                        {alreadySaved ? "Saved ✓" : isSaving ? "Saving…" : "+ Save Source"}
                                      </button>
                                    );
                                  })()
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}

              {/* Retrieved Web Candidates ready to save */}
              {webCandidates.length > 0 ? (
                <div className="ws-panel">
                  <div className="ws-section-head">
                    <h3 className="ws-section-title">Retrieved Sources from Latest Query</h3>
                    <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                      Save verified references directly to this project
                    </span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {webCandidates.map((wc, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 12,
                          padding: "8px 10px",
                          borderRadius: 8,
                          border: "1px solid var(--border)",
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <a
                            href={wc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ fontSize: 13, fontWeight: 600 }}
                          >
                            {wc.title}
                          </a>
                          <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                            {[wc.publication, wc.authors, wc.publishedAt, wc.doi ? `DOI: ${wc.doi}` : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                          {wc.snippet ? (
                            <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>
                              {wc.snippet}
                            </p>
                          ) : null}
                        </div>
                        {(() => {
                          const key = getCandidateKey(wc);
                          const alreadySaved = isSourceSaved(wc);
                          const isSaving = Boolean(savingCandidateKeys[key]);
                          return (
                            <button
                              type="button"
                              className={`ws-btn ws-btn-sm ${alreadySaved ? "" : "ws-btn-primary"}`}
                              disabled={alreadySaved || isSaving}
                              onClick={() => handleSaveCandidateSource(wc)}
                            >
                              {alreadySaved ? "Saved ✓" : isSaving ? "Saving…" : "+ Save"}
                            </button>
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {suggestedQueries.length > 0 ? (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {suggestedQueries.map((sq, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="ws-btn ws-btn-sm"
                      disabled={asking}
                      onClick={() => void handleAsk(undefined, sq)}
                    >
                      {sq}
                    </button>
                  ))}
                </div>
              ) : null}

              {/* Research Prompt Composer */}
              <form onSubmit={handleAsk} className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <textarea
                  className="ws-textarea"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a research question, analyze saved sources, or synthesize findings…"
                  rows={3}
                  disabled={asking}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleAsk();
                    }
                  }}
                />
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, color: "var(--text-secondary)", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={useWebSearch}
                      onChange={(e) => setUseWebSearch(e.target.checked)}
                    />
                    <span>Search live academic &amp; web sources</span>
                  </label>
                  <button
                    type="submit"
                    className="ws-btn ws-btn-primary"
                    disabled={asking || !question.trim()}
                  >
                    {asking ? "Investigating…" : "Investigate"}
                  </button>
                </div>
              </form>
            </div>
          ) : null}

          {/* ── TAB 2: SOURCES ── */}
          {activeTab === "sources" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="ws-panel">
                <div className="ws-section-head">
                  <h2 className="ws-section-title">Discover Verified Web &amp; Academic Sources</h2>
                </div>
                <form onSubmit={handleWebSearch} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input
                    type="text"
                    className="ws-input"
                    style={{ flex: "1 1 260px" }}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search peer-reviewed papers (Crossref), Wikipedia, or the web…"
                  />
                  <button type="submit" className="ws-btn ws-btn-primary" disabled={searchingWeb}>
                    {searchingWeb ? "Searching…" : "Search Sources"}
                  </button>
                  <button
                    type="button"
                    className="ws-btn"
                    onClick={() => setShowAddSource((v) => !v)}
                  >
                    + Add Manually
                  </button>
                  <button
                    type="button"
                    className="ws-btn"
                    onClick={handleOpenLibraryPicker}
                  >
                    Attach from Library
                  </button>
                  <label className="ws-btn" style={{ cursor: uploadingSource ? "wait" : "pointer", opacity: uploadingSource ? 0.7 : 1 }}>
                    {uploadingSource ? "Uploading…" : "Upload Document"}
                    <input
                      type="file"
                      accept=".txt,.md,.csv,.json,.pdf,.docx,.png,.jpg,.jpeg,.webp"
                      style={{ display: "none" }}
                      disabled={uploadingSource}
                      onChange={handleFileUploadSource}
                    />
                  </label>
                </form>

                {searchResults.length > 0 ? (
                  <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                    {searchResults.map((res, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 12,
                          padding: 10,
                          borderRadius: 8,
                          border: "1px solid var(--border)",
                          background: "var(--bg-elevated)",
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <a href={res.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13.5, fontWeight: 600 }}>
                            {res.title}
                          </a>
                          <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                            {[res.credibility, res.publication, res.authors, res.publishedAt].filter(Boolean).join(" · ")}
                          </div>
                          {res.snippet ? (
                            <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                              {res.snippet}
                            </p>
                          ) : null}
                        </div>
                        {(() => {
                          const key = getCandidateKey(res);
                          const alreadySaved = isSourceSaved(res);
                          const isSaving = Boolean(savingCandidateKeys[key]);
                          return (
                            <button
                              type="button"
                              className={`ws-btn ws-btn-sm ${alreadySaved ? "" : "ws-btn-primary"}`}
                              disabled={alreadySaved || isSaving}
                              onClick={() => handleSaveCandidateSource(res)}
                            >
                              {alreadySaved ? "Saved ✓" : isSaving ? "Saving…" : "Save Source"}
                            </button>
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {showAddSource ? (
                <form onSubmit={handleAddManualSource} className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <h3 className="ws-section-title">Add Source Reference</h3>
                  <div className="ws-grid-2">
                    <div className="ws-field-group">
                      <label className="ws-label">Title *</label>
                      <input
                        className="ws-input"
                        value={srcTitle}
                        onChange={(e) => setSrcTitle(e.target.value)}
                        required
                        placeholder="Paper, article, or book title"
                      />
                    </div>
                    <div className="ws-field-group">
                      <label className="ws-label">Source Type</label>
                      <select
                        className="ws-select"
                        value={srcType}
                        onChange={(e) => setSrcType(e.target.value as ResearchSourceType)}
                      >
                        <option value="paper">Research Paper</option>
                        <option value="web">Web Reference</option>
                        <option value="reference">Book / Reference</option>
                        <option value="upload">Document Excerpt</option>
                      </select>
                    </div>
                    <div className="ws-field-group">
                      <label className="ws-label">URL</label>
                      <input
                        className="ws-input"
                        type="url"
                        value={srcUrl}
                        onChange={(e) => setSrcUrl(e.target.value)}
                        placeholder="https://..."
                      />
                    </div>
                    <div className="ws-field-group">
                      <label className="ws-label">Authors / Publication</label>
                      <input
                        className="ws-input"
                        value={srcAuthors}
                        onChange={(e) => setSrcAuthors(e.target.value)}
                        placeholder="e.g. Kandel et al. · Nature"
                      />
                    </div>
                  </div>
                  <div className="ws-field-group">
                    <label className="ws-label">Key Excerpt / Findings</label>
                    <textarea
                      className="ws-textarea"
                      value={srcSnippet}
                      onChange={(e) => setSrcSnippet(e.target.value)}
                      placeholder="Paste key findings or abstract excerpt…"
                    />
                  </div>
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                    <button type="button" className="ws-btn" onClick={() => setShowAddSource(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="ws-btn ws-btn-primary" disabled={savingSource}>
                      {savingSource ? "Saving…" : "Save Source"}
                    </button>
                  </div>
                </form>
              ) : null}

              {sources.length === 0 ? (
                <EmptyState
                  title="No sources saved yet"
                  description="Search academic & web sources above, attach a document from Library, or add a reference manually."
                />
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {/* Evidence Strength Meter */}
                  {(() => {
                    const strongCount = sources.filter(
                      (s) =>
                        s.credibility === "peer_reviewed" ||
                        s.credibility === "authoritative" ||
                        s.type === "paper"
                    ).length;
                    const pct = Math.round((strongCount / sources.length) * 100);
                    return (
                      <div
                        className="ws-panel"
                        style={{
                          padding: "12px 14px",
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                          borderColor: pct >= 50 ? "rgba(16,185,129,0.32)" : "rgba(245,158,11,0.32)",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12.5 }}>
                          <strong>
                            Evidence Strength Meter: {strongCount}/{sources.length} strong source{sources.length === 1 ? "" : "s"} ({pct}%)
                          </strong>
                          <span style={{ color: pct >= 50 ? "#34d399" : "#fbbf24", fontWeight: 600 }}>
                            {strongCount < 2
                              ? "Add a counter-argument or peer-reviewed source"
                              : "Well-grounded evidence mix"}
                          </span>
                        </div>
                        <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
                          <div
                            style={{
                              width: `${pct}%`,
                              height: "100%",
                              background: pct >= 50 ? "#10b981" : "#f59e0b",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })()}
                  {sources.map((src) => (
                    <div key={src.id} className="ws-panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                          <span className="ws-pill">{src.type}</span>
                          <span className="ws-pill ws-pill-accent">{src.credibility.replace(/_/g, " ")}</span>
                          {src.libraryResourceId ? (
                            <span className="ws-pill">Linked in Library</span>
                          ) : null}
                        </div>
                        <div style={{ fontSize: 14.5, fontWeight: 600 }}>
                          {src.url ? (
                            <a href={src.url} target="_blank" rel="noopener noreferrer">
                              {src.title}
                            </a>
                          ) : (
                            src.title
                          )}
                        </div>
                        {src.authors || src.publication || src.publishedAt ? (
                          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                            {[src.authors, src.publication, src.publishedAt, src.doi ? `DOI: ${src.doi}` : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        ) : null}
                        {src.snippet ? (
                          <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
                            {src.snippet}
                          </p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm ws-btn-danger"
                        disabled={Boolean(deletingSourceIds[src.id])}
                        onClick={() => setPendingItemDelete({ kind: "source", id: src.id, title: src.title })}
                      >
                        {deletingSourceIds[src.id] ? "Removing…" : "Remove"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {/* ── TAB 3: NOTES ── */}
          {activeTab === "notes" ? (
            <div className="ws-grid-2" style={{ alignItems: "start" }}>
              <form onSubmit={handleSaveNote} className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <h2 className="ws-section-title">
                  {editingNoteId ? "Edit Research Note" : "New Research Note"}
                </h2>
                <div className="ws-field-group">
                  <label className="ws-label">Title</label>
                  <input
                    className="ws-input"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="e.g. Long-Term Potentiation Mechanism"
                  />
                </div>
                <div className="ws-grid-2">
                  <div className="ws-field-group">
                    <label className="ws-label">Finding Classification</label>
                    <select
                      className="ws-select"
                      value={noteType}
                      onChange={(e) => setNoteType(e.target.value as ResearchFindingType)}
                    >
                      <option value="fact">Established Fact</option>
                      <option value="interpretation">Interpretation</option>
                      <option value="hypothesis">Hypothesis</option>
                      <option value="question">Open Question</option>
                      <option value="summary">Summary</option>
                    </select>
                  </div>
                  <div className="ws-field-group" style={{ justifyContent: "flex-end" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer", paddingBottom: 8 }}>
                      <input
                        type="checkbox"
                        checked={notePinned}
                        onChange={(e) => setNotePinned(e.target.checked)}
                      />
                      <span>Pin to Research Memory</span>
                    </label>
                  </div>
                </div>
                <div className="ws-field-group">
                  <label className="ws-label">Note Content (Markdown supported) *</label>
                  <textarea
                    className="ws-textarea"
                    style={{ minHeight: 150 }}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Record evidence, observations, open questions, or key excerpts…"
                    required
                  />
                </div>
                {sources.length > 0 ? (
                  <div className="ws-field-group">
                    <label className="ws-label">Associate with Sources</label>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {sources.slice(0, 12).map((s) => {
                        const checked = noteSourceIds.includes(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            className={`ws-btn ws-btn-sm ${checked ? "ws-btn-accent" : ""}`}
                            onClick={() =>
                              setNoteSourceIds((prev) =>
                                checked ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                              )
                            }
                          >
                            {s.title.slice(0, 32)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                  {editingNoteId ? (
                    <button
                      type="button"
                      className="ws-btn"
                      onClick={() => {
                        setEditingNoteId(null);
                        setNoteTitle("");
                        setNoteContent("");
                      }}
                    >
                      Cancel Edit
                    </button>
                  ) : null}
                  <button type="submit" className="ws-btn ws-btn-primary" disabled={savingNote}>
                    {savingNote ? "Saving…" : editingNoteId ? "Update Note" : "Save Note"}
                  </button>
                </div>
              </form>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {notes.length === 0 ? (
                  <EmptyState
                    title="No research notes yet"
                    description="Create notes on the left or click Save as Note under any Research AI answer."
                  />
                ) : (
                  notes.map((n) => (
                    <div key={n.id} className="ws-panel">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 8 }}>
                        <div>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
                            <span className="ws-pill">{n.findingType}</span>
                            {n.pinned ? <span className="ws-pill ws-pill-accent">Pinned</span> : null}
                          </div>
                          <h3 style={{ margin: 0, fontSize: 14.5 }}>{n.title}</h3>
                        </div>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            type="button"
                            className="ws-btn ws-btn-sm"
                            onClick={() => handleEditNote(n)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="ws-btn ws-btn-sm ws-btn-danger"
                            onClick={() => setPendingItemDelete({ kind: "note", id: n.id, title: n.title })}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                      <MarkdownView content={n.content} />
                      {n.linkedSourceIds.length > 0 ? (
                        <div style={{ marginTop: 10, fontSize: 11.5, color: "var(--text-muted)" }}>
                          Linked sources:{" "}
                          {n.linkedSourceIds
                            .map((sid) => sources.find((s) => s.id === sid)?.title || sid)
                            .join(", ")}
                        </div>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}

          {/* ── TAB 4: DOCUMENTS & REPORTS ── */}
          {activeTab === "documents" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <form onSubmit={handleGenerateDocument} className="ws-panel" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
                <div className="ws-field-group" style={{ flex: "1 1 220px" }}>
                  <label className="ws-label">Document Title (optional)</label>
                  <input
                    className="ws-input"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder={`e.g. ${project.name} Synthesis`}
                  />
                </div>
                <div className="ws-field-group" style={{ flex: "0 1 200px", minWidth: 160, maxWidth: "100%" }}>
                  <label className="ws-label">Document Type</label>
                  <select
                    className="ws-select"
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as ResearchDocumentType)}
                  >
                    <option value="report">Research Report</option>
                    <option value="summary">Executive Summary</option>
                    <option value="literature_review">Literature Review</option>
                    <option value="brief">Research Brief</option>
                  </select>
                </div>
                <button type="submit" className="ws-btn ws-btn-primary" disabled={generatingDoc}>
                  {generatingDoc ? "Generating Report…" : "Generate Document"}
                </button>
              </form>

              {documents.length === 0 ? (
                <EmptyState
                  title="No generated reports yet"
                  description="Generate a structured report or literature review synthesized from your saved sources, notes, and investigation."
                />
              ) : (
                <div className="ws-doc-split">
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {documents.map((docItem) => (
                      <button
                        key={docItem.id}
                        type="button"
                        className="ws-panel-interactive"
                        style={{
                          textAlign: "left",
                          borderColor:
                            activeDoc?.id === docItem.id ? "var(--accent)" : undefined,
                        }}
                        onClick={() => setSelectedDocId(docItem.id)}
                      >
                        <div style={{ fontSize: 13.5, fontWeight: 600 }}>{docItem.title}</div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 4 }}>
                          {docItem.docType.replace(/_/g, " ")} · {formatRelativeDate(docItem.updatedAt)}
                        </div>
                      </button>
                    ))}
                  </div>

                  {activeDoc ? (
                    <div className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", borderBottom: "1px solid var(--border)", paddingBottom: 12 }}>
                        <div>
                          <h2 style={{ margin: 0, fontSize: 18 }}>{activeDoc.title}</h2>
                          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 3 }}>
                            {activeDoc.docType.replace(/_/g, " ")} · Synced to Library
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button
                            type="button"
                            className="ws-btn ws-btn-sm"
                            onClick={() => {
                              navigator.clipboard?.writeText(activeDoc.content);
                              showTempNotice("Copied report Markdown.");
                            }}
                          >
                            Copy Markdown
                          </button>
                          <button
                            type="button"
                            className="ws-btn ws-btn-sm ws-btn-primary"
                            onClick={() => handleExportMarkdown(activeDoc)}
                          >
                            Export .md
                          </button>
                        </div>
                      </div>
                      <MarkdownView content={activeDoc.content} />
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          ) : null}

          {/* ── TAB 5: OVERVIEW & INSTRUCTIONS ── */}
          {activeTab === "overview" ? (
            <form onSubmit={handleSaveProjectOverview} className="ws-panel ws-container--narrow" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <h2 className="ws-section-title" style={{ fontSize: 16 }}>
                  Project Configuration &amp; Instructions
                </h2>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  Created {formatRelativeDate(project.createdAt)} · Updated {formatRelativeDate(project.updatedAt)}
                </div>
              </div>

              <div className="ws-grid-2">
                <div className="ws-field-group">
                  <label className="ws-label">Research Name *</label>
                  <input
                    className="ws-input"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                  />
                </div>
                <div className="ws-field-group">
                  <label className="ws-label">Status</label>
                  <select
                    className="ws-select"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ProjectStatus)}
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="ws-field-group">
                <label className="ws-label">Research Objective</label>
                <input
                  className="ws-input"
                  value={editObjective}
                  onChange={(e) => setEditObjective(e.target.value)}
                />
              </div>

              <div className="ws-field-group">
                <label className="ws-label">Short Overview</label>
                <input
                  className="ws-input"
                  value={editOverview}
                  onChange={(e) => setEditOverview(e.target.value)}
                />
              </div>

              <div className="ws-field-group">
                <label className="ws-label">Detailed Description</label>
                <textarea
                  className="ws-textarea"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                />
              </div>

              <div className="ws-field-group">
                <label className="ws-label">Project Instructions (Context for Research AI)</label>
                <textarea
                  className="ws-textarea"
                  value={editInstructions}
                  onChange={(e) => setEditInstructions(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, paddingTop: 8, borderTop: "1px solid var(--border)" }}>
                <button
                  type="button"
                  className="ws-btn ws-btn-danger"
                  onClick={() => setDeleteConfirmOpen(true)}
                >
                  Delete Research Project
                </button>
                <button type="submit" className="ws-btn ws-btn-primary" disabled={savingProject}>
                  {savingProject ? "Saving…" : "Save Changes"}
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </div>

      {/* Attach from Library Modal */}
      {libraryPickerOpen ? (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLibraryPickerOpen(false);
          }}
        >
          <div className="ws-modal">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Attach from Knowledge Library</h3>
              <button type="button" className="ws-btn ws-btn-sm" onClick={() => setLibraryPickerOpen(false)}>
                Close
              </button>
            </div>
            {libraryItems.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                No documents in your Library yet.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {libraryItems.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      padding: 10,
                      borderRadius: 8,
                      border: "1px solid var(--border)",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 500 }}>{item.title}</div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                        {item.resourceType.replace(/_/g, " ")} · {item.folder}
                      </div>
                    </div>
                    {(() => {
                      const alreadyLinked =
                        sources.some((s) => s.libraryResourceId === item.id) ||
                        item.linkedProjectRefs.some(
                          (r) => r.workspace === "research" && r.projectId === projectId
                        );
                      const isLinking = Boolean(linkingResourceIds[item.id]);
                      return (
                        <button
                          type="button"
                          className={`ws-btn ws-btn-sm ${alreadyLinked ? "" : "ws-btn-primary"}`}
                          disabled={alreadyLinked || isLinking}
                          onClick={() => handleLinkLibraryResource(item)}
                        >
                          {alreadyLinked ? "Linked ✓" : isLinking ? "Attaching…" : "Attach"}
                        </button>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteConfirmOpen}
        title={`Delete "${project.name}"?`}
        description="This permanently removes this research project along with its saved sources, notes, documents, and conversation history. Linked Library resources remain in your Library."
        confirmLabel="Delete Project"
        busy={deletingProject}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDeleteProject}
      />

      <ConfirmDialog
        open={Boolean(pendingItemDelete)}
        title={`Remove ${pendingItemDelete?.kind === "note" ? "note" : "source"} "${pendingItemDelete?.title || ""}"?`}
        description={
          pendingItemDelete?.kind === "note"
            ? "This permanently deletes this note from the research project."
            : "This removes this source from the project. Linked Library resources stay in your Library."
        }
        confirmLabel={pendingItemDelete?.kind === "note" ? "Delete Note" : "Remove Source"}
        onCancel={() => setPendingItemDelete(null)}
        onConfirm={async () => {
          const target = pendingItemDelete;
          setPendingItemDelete(null);
          if (!target) return;
          if (target.kind === "note") await handleDeleteNote(target.id);
          else await handleDeleteSource(target.id);
        }}
      />
    </div>
  );
}
