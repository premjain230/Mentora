"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import { prepareAndUploadLibraryFile } from "@/lib/workspace/storage-upload";
import type {
  LibraryResource,
  LibraryResourceType,
  ResearchProject,
} from "@/lib/workspace/types";
import { MarkdownView } from "./MarkdownView";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";
import { IconDigest, IconNotePlus, IconUpload } from "./WorkspaceSvgs";

const RESOURCE_TYPES: { id: string; label: string }[] = [
  { id: "all", label: "All Resources" },
  { id: "uploaded_file", label: "Uploaded Files" },
  { id: "research_document", label: "Research Documents" },
  { id: "research_note", label: "Research Notes" },
  { id: "generated_report", label: "Generated Reports" },
  { id: "saved_reference", label: "Saved References" },
  { id: "document", label: "Notes & Docs" },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function LibraryView() {
  const searchParams = useSearchParams();
  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [quota, setQuota] = useState<{ usedBytes: number; limitBytes: number; plan: string }>({
    usedBytes: 0,
    limitBytes: 10 * 1024 * 1024,
    plan: "free",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState(false);
  const noticeTimerRef = useRef<number | null>(null);
  const [typeFilter, setTypeFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const [selected, setSelected] = useState<LibraryResource | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editFolder, setEditFolder] = useState("");
  const [editContent, setEditContent] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState<LibraryResourceType>("document");
  const [newFolder, setNewFolder] = useState("General");
  const [newUrl, setNewUrl] = useState("");
  const [newTags, setNewTags] = useState("");
  const [newText, setNewText] = useState("");
  const [creating, setCreating] = useState(false);

  // Link to Research modal
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [researchProjects, setResearchProjects] = useState<ResearchProject[]>([]);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<LibraryResource | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await workspaceRequest<{
        resources: LibraryResource[];
        quota: { usedBytes: number; limitBytes: number; plan: string };
      }>("library", {
        query: {
          type: typeFilter !== "all" ? typeFilter : undefined,
          q: searchQuery.trim() || undefined,
          archived: showArchived ? "true" : "false",
          limit: 60,
        },
      });
      setResources(res.resources || []);
      if (res.quota) setQuota(res.quota);
    } catch (err: any) {
      setError(err?.message || "Failed to load Library.");
    } finally {
      setLoading(false);
    }
  }, [typeFilter, searchQuery, showArchived]);

  const openResource = useCallback(async (id: string) => {
    try {
      const res = await workspaceRequest<{ resource: LibraryResource }>("library", {
        query: { id },
      });
      setSelected(res.resource);
      setEditTitle(res.resource.title);
      setEditFolder(res.resource.folder);
      setEditContent(res.resource.textContent);
    } catch (err: any) {
      setError(err?.message || "Could not load resource details.");
    }
  }, []);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  useEffect(() => {
    const idParam = searchParams?.get("id");
    if (idParam) void openResource(idParam);
  }, [searchParams, openResource]);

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

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || uploading) return;

    setUploading(true);
    setError("");
    try {
      const prepared = await prepareAndUploadLibraryFile(file);

      const res = await workspaceRequest<{ resource: LibraryResource }>("library", {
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
          folder: "Uploads",
        },
      });
      await loadLibrary();
      await openResource(res.resource.id);
      showTempNotice(`Uploaded "${file.name}" to Library.`);
    } catch (err: any) {
      setError(err?.message || "Upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || creating) return;
    setCreating(true);
    setError("");
    try {
      const res = await workspaceRequest<{ resource: LibraryResource }>("library", {
        method: "POST",
        body: {
          action: "create_resource",
          title: newTitle.trim(),
          resourceType: newType,
          mimeType: "text/markdown",
          folder: newFolder.trim() || "General",
          externalUrl: newUrl.trim() || undefined,
          tags: newTags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          textContent: newText,
        },
      });
      setCreateOpen(false);
      setNewTitle("");
      setNewUrl("");
      setNewTags("");
      setNewText("");
      await loadLibrary();
      await openResource(res.resource.id);
      showTempNotice("Saved to Library.");
    } catch (err: any) {
      setError(err?.message || "Could not create resource.");
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await workspaceRequest<{ resource: LibraryResource }>("library", {
        method: "POST",
        body: {
          action: "update_resource",
          id: selected.id,
          title: editTitle.trim(),
          folder: editFolder.trim() || "General",
          textContent: editContent,
        },
      });
      setSelected(res.resource);
      await loadLibrary();
      showTempNotice("Resource updated.");
    } catch (err: any) {
      setError(err?.message || "Could not update resource.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenLinkModal = async () => {
    setLinkModalOpen(true);
    try {
      const res = await workspaceRequest<{ projects: ResearchProject[] }>("research");
      setResearchProjects(res.projects || []);
    } catch (err: any) {
      setError(err?.message || "Could not load research projects.");
    }
  };

  const handleLinkToResearch = async (proj: ResearchProject) => {
    if (!selected) return;
    try {
      const res = await workspaceRequest<{ resource: LibraryResource }>("library", {
        method: "POST",
        body: {
          action: "link_to_project",
          id: selected.id,
          workspace: "research",
          projectId: proj.id,
          projectName: proj.name,
        },
      });
      setSelected(res.resource);
      setLinkModalOpen(false);
      showTempNotice(`Connected to "${proj.name}" without duplicating the file.`);
    } catch (err: any) {
      setError(err?.message || "Could not link resource.");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await workspaceRequest("library", {
        method: "POST",
        body: { action: "delete_resource", id: deleteTarget.id },
      });
      if (selected?.id === deleteTarget.id) setSelected(null);
      setDeleteTarget(null);
      await loadLibrary();
    } catch (err: any) {
      setError(err?.message || "Could not delete resource.");
    } finally {
      setDeleting(false);
    }
  };

  const quotaPct = Math.min(100, Math.round((quota.usedBytes / Math.max(1, quota.limitBytes)) * 100));

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Workspace", href: "/home" },
          { label: "Library" },
        ]}
        actions={
          <>
            <Link
              href="/action-digest"
              className="ws-btn ws-btn-sm"
              aria-label="Action Digest"
              title="Action Digest"
            >
              <IconDigest size={14} />
              <span className="ws-btn-label">Action Digest</span>
            </Link>
            <label
              className="ws-btn ws-btn-sm"
              aria-label="Upload File"
              title="Upload File"
              style={{ cursor: uploading ? "wait" : "pointer", opacity: uploading ? 0.7 : 1 }}
            >
              <IconUpload size={14} />
              <span className="ws-btn-label">{uploading ? "Uploading…" : "Upload File"}</span>
              <input
                type="file"
                accept=".txt,.md,.csv,.json,.pdf,.docx,.png,.jpg,.jpeg,.webp"
                style={{ display: "none" }}
                disabled={uploading}
                onChange={handleFileUpload}
              />
            </label>
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              aria-label="New Note or Reference"
              title="New Note or Reference"
              onClick={() => setCreateOpen(true)}
            >
              <IconNotePlus size={14} />
              <span className="ws-btn-label">New Note / Ref</span>
            </button>
          </>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="ws-page-head" style={{ marginBottom: 0 }}>
            <div>
              <h1 className="ws-h1">Knowledge Library</h1>
              <p className="ws-subtitle">
                Central repository for uploaded files, research documents, notes, generated reports, and saved references — connected across workspaces without duplication.
              </p>
            </div>

            <div className="ws-panel" style={{ padding: "10px 14px", flex: "1 1 220px", minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5, gap: 8 }}>
                <span style={{ color: "var(--text-muted)" }}>Storage ({quota.plan === "pro" ? "Pro" : "Free"})</span>
                <strong>
                  {formatBytes(quota.usedBytes)} / {formatBytes(quota.limitBytes)}
                </strong>
              </div>
              <div className="ws-progress-track">
                <div
                  className="ws-progress-fill"
                  style={{
                    width: `${quotaPct}%`,
                    background: quotaPct >= 90 ? "var(--rose, #ef4444)" : undefined,
                  }}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-muted)", marginTop: 6, gap: 8 }}>
                <span>{formatBytes(Math.max(0, quota.limitBytes - quota.usedBytes))} remaining</span>
                {quota.plan !== "pro" ? (
                  <Link href="/subscription" style={{ color: "var(--text-primary)", textDecoration: "underline" }}>
                    Upgrade for 50 MB
                  </Link>
                ) : (
                  <span>50 MB Pro allowance</span>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <input
              type="search"
              className="ws-input"
              style={{ flex: "1 1 240px", maxWidth: 340 }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, summaries, tags…"
            />
            <select
              className="ws-select"
              style={{ width: "min(200px, 100%)", flex: "1 1 160px" }}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by resource type"
            >
              {RESOURCE_TYPES.map((rt) => (
                <option key={rt.id} value={rt.id}>
                  {rt.label}
                </option>
              ))}
            </select>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--text-secondary)", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
              />
              <span>Show archived</span>
            </label>
          </div>

          {error ? <ErrorBanner message={error} onRetry={loadLibrary} /> : null}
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

          {loading ? (
            <LoadingBlock rows={4} />
          ) : resources.length === 0 ? (
            <EmptyState
              title="Your Library is ready"
              description="Upload documents, create standalone notes, or save references. Research reports and notes also appear here automatically."
              action={
                <button
                  type="button"
                  className="ws-btn ws-btn-primary"
                  onClick={() => setCreateOpen(true)}
                >
                  + Add Knowledge Resource
                </button>
              }
            />
          ) : (
            <div className={selected ? "ws-grid-2" : ""} style={{ alignItems: "start" }}>
              <div
                className={selected ? "ws-mobile-hidden" : ""}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                {resources.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="ws-panel-interactive"
                    style={{
                      textAlign: "left",
                      borderColor: selected?.id === item.id ? "var(--accent)" : undefined,
                    }}
                    onClick={() => openResource(item.id)}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <strong style={{ fontSize: 14 }}>{item.title}</strong>
                      <span className="ws-pill">{item.resourceType.replace(/_/g, " ")}</span>
                    </div>
                    {item.summary ? (
                      <p
                        style={{
                          margin: "0 0 8px",
                          fontSize: 12.5,
                          color: "var(--text-secondary)",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {item.summary}
                      </p>
                    ) : null}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 11.5, color: "var(--text-muted)" }}>
                      <span>
                        {item.folder} · {formatBytes(item.sizeBytes)}
                        {item.linkedProjectRefs.length > 0
                          ? ` · ${item.linkedProjectRefs.length} linked project(s)`
                          : ""}
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        {(() => {
                          const ageDays = item.updatedAt
                            ? Math.floor((Date.now() - new Date(item.updatedAt).getTime()) / 86400000)
                            : 0;
                          if (ageDays >= 14 && item.linkedProjectRefs.length === 0) {
                            return (
                              <span
                                className="ws-pill"
                                title="Saved over 14 days ago with no linked project — open and distill into 3 bullets!"
                                style={{ fontSize: 10, padding: "1px 6px", color: "#fbbf24", borderColor: "rgba(245,158,11,0.35)" }}
                              >
                                {ageDays}d · Distill
                              </span>
                            );
                          }
                          return null;
                        })()}
                        <span>{formatRelativeDate(item.updatedAt)}</span>
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Resource Inspector & Editor */}
              {selected ? (
                <div className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, borderBottom: "1px solid var(--border)", paddingBottom: 10 }}>
                    <div>
                      <span className="ws-pill ws-pill-accent" style={{ marginBottom: 6 }}>
                        {selected.resourceType.replace(/_/g, " ")}
                      </span>
                      <h2 style={{ margin: 0, fontSize: 17 }}>{selected.title}</h2>
                    </div>
                    <button
                      type="button"
                      className="ws-btn ws-btn-sm"
                      onClick={() => setSelected(null)}
                    >
                      <span className="ws-mobile-only">← Back</span>
                      <span className="ws-desktop-only">Close</span>
                    </button>
                  </div>

                  {selected.externalUrl || selected.storagePath ? (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, fontSize: 12.5 }}>
                      {selected.externalUrl ? (
                        <a
                          href={selected.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ws-btn ws-btn-sm"
                        >
                          Open / Download File →
                        </a>
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>Stored privately in workspace</span>
                      )}
                      {selected.storagePath ? (
                        <span className="ws-pill">Cloud Storage</span>
                      ) : null}
                    </div>
                  ) : null}

                  {selected.linkedProjectRefs.length > 0 ? (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {selected.linkedProjectRefs.map((ref, idx) => (
                        <span key={idx} className="ws-pill">
                          Linked: {ref.workspace} — {ref.projectName}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <form onSubmit={handleSaveEdit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div className="ws-grid-2">
                      <div className="ws-field-group">
                        <label className="ws-label">Title</label>
                        <input
                          className="ws-input"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          required
                        />
                      </div>
                      <div className="ws-field-group">
                        <label className="ws-label">Folder</label>
                        <input
                          className="ws-input"
                          value={editFolder}
                          onChange={(e) => setEditFolder(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="ws-field-group">
                      <label className="ws-label">Content / Notes</label>
                      <textarea
                        className="ws-textarea"
                        style={{ minHeight: 160 }}
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                      />
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          className="ws-btn ws-btn-sm"
                          onClick={handleOpenLinkModal}
                        >
                          Connect to Research
                        </button>
                        <button
                          type="button"
                          className="ws-btn ws-btn-sm ws-btn-danger"
                          onClick={() => setDeleteTarget(selected)}
                        >
                          Delete
                        </button>
                      </div>
                      <button type="submit" className="ws-btn ws-btn-sm ws-btn-primary" disabled={savingEdit}>
                        {savingEdit ? "Saving…" : "Save Changes"}
                      </button>
                    </div>
                  </form>

                  {editContent ? (
                    <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-muted)", marginBottom: 6 }}>
                        PREVIEW
                      </div>
                      <MarkdownView content={editContent.slice(0, 6000)} />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Create Resource Modal */}
      {createOpen ? (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !creating) setCreateOpen(false);
          }}
        >
          <div className="ws-modal">
            <h2 style={{ margin: "0 0 14px", fontSize: 18 }}>Save Knowledge Resource</h2>
            <form onSubmit={handleCreateResource} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="ws-field-group">
                <label className="ws-label">Title *</label>
                <input
                  className="ws-input"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Document or reference title"
                  required
                />
              </div>
              <div className="ws-grid-2">
                <div className="ws-field-group">
                  <label className="ws-label">Resource Type</label>
                  <select
                    className="ws-select"
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as LibraryResourceType)}
                  >
                    <option value="document">Document / Note</option>
                    <option value="research_document">Research Document</option>
                    <option value="saved_reference">Saved Reference / Link</option>
                  </select>
                </div>
                <div className="ws-field-group">
                  <label className="ws-label">Folder</label>
                  <input
                    className="ws-input"
                    value={newFolder}
                    onChange={(e) => setNewFolder(e.target.value)}
                  />
                </div>
              </div>
              <div className="ws-grid-2">
                <div className="ws-field-group">
                  <label className="ws-label">External URL (optional)</label>
                  <input
                    type="url"
                    className="ws-input"
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
                <div className="ws-field-group">
                  <label className="ws-label">Tags (comma-separated)</label>
                  <input
                    className="ws-input"
                    value={newTags}
                    onChange={(e) => setNewTags(e.target.value)}
                    placeholder="neuroscience, summary, draft"
                  />
                </div>
              </div>
              <div className="ws-field-group">
                <label className="ws-label">Content (Markdown)</label>
                <textarea
                  className="ws-textarea"
                  style={{ minHeight: 140 }}
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  placeholder="Paste text, notes, or key takeaways…"
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="ws-btn" onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="ws-btn ws-btn-primary" disabled={creating}>
                  {creating ? "Saving…" : "Save to Library"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Connect to Research Modal */}
      {linkModalOpen ? (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLinkModalOpen(false);
          }}
        >
          <div className="ws-modal">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Connect to Research Project</h3>
              <button type="button" className="ws-btn ws-btn-sm" onClick={() => setLinkModalOpen(false)}>
                Close
              </button>
            </div>
            {researchProjects.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                Create a Research project first to link this document.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {researchProjects.map((proj) => (
                  <div
                    key={proj.id}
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
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 500 }}>{proj.name}</div>
                      {proj.objective ? (
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{proj.objective}</div>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="ws-btn ws-btn-sm ws-btn-primary"
                      onClick={() => handleLinkToResearch(proj)}
                    >
                      Connect
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Delete "${deleteTarget?.title}"?`}
        description="This permanently removes this resource from your Library."
        confirmLabel="Delete Resource"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
