"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import type { ActionDigestRecord, DigestCollection } from "@/lib/workspace/types";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";

interface DigestResourceItem {
  id: string;
  title: string;
  resourceType: string;
  externalUrl: string | null;
  folder: string;
  summary: string;
  tags: string[];
  digestExtraction: {
    sourceUrl?: string | null;
    sourceType?: string;
    collection?: string;
    mainIdeas: string[];
    importantFindings: string[];
    keyFacts: string[];
    usefulExamples: string[];
    importantQuestions: string[];
    connectionsToExisting: Array<{
      relatedResourceId: string;
      relatedTitle: string;
      connection: string;
    }>;
  } | null;
  updatedAt: string | null;
}

const DEFAULT_COLLECTIONS = [
  "Startup Research",
  "Programming",
  "Exam Preparation",
  "Business Ideas",
  "Personal Learning",
  "Technology Trends",
];

export function ActionDigestView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [collections, setCollections] = useState<DigestCollection[]>([]);
  const [resources, setResources] = useState<DigestResourceItem[]>([]);
  const [digests, setDigests] = useState<ActionDigestRecord[]>([]);
  const [activeDigest, setActiveDigest] = useState<ActionDigestRecord | null>(null);
  const [selectedResource, setSelectedResource] = useState<DigestResourceItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Ingest state
  const [ingestMode, setIngestMode] = useState<"url" | "text">("url");
  const [urlInput, setUrlInput] = useState("");
  const [textTitle, setTextTitle] = useState("");
  const [textInput, setTextInput] = useState("");
  const [collectionInput, setCollectionInput] = useState("Startup Research");
  const [ingesting, setIngesting] = useState(false);

  // New collection
  const [newColName, setNewColName] = useState("");
  const [creatingCol, setCreatingCol] = useState(false);

  // Digest synthesis state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [goalInput, setGoalInput] = useState("");
  const [synthesizing, setSynthesizing] = useState(false);
  const [filterCollection, setFilterCollection] = useState("all");

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<ActionDigestRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await workspaceRequest<{
        collections: DigestCollection[];
        resources: DigestResourceItem[];
        digests: ActionDigestRecord[];
      }>("action-digest");
      setCollections(res.collections || []);
      setResources(res.resources || []);
      setDigests(res.digests || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load Action Digest.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const id = searchParams?.get("id");
    if (!id) return;
    const found = digests.find((d) => d.id === id);
    if (found) setActiveDigest(found);
  }, [searchParams, digests]);

  const allCollectionNames = useMemo(() => {
    const set = new Set<string>(DEFAULT_COLLECTIONS);
    collections.forEach((c) => set.add(c.name));
    resources.forEach((r) => {
      if (r.folder) set.add(r.folder);
    });
    return Array.from(set);
  }, [collections, resources]);

  const filteredResources = useMemo(() => {
    if (filterCollection === "all") return resources;
    return resources.filter((r) => (r.folder || "General") === filterCollection);
  }, [resources, filterCollection]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const isBinaryDoc = /\.(pdf|docx)$/i.test(file.name);
      let text = "";
      if (isBinaryDoc) {
        if (file.size > 5 * 1024 * 1024) {
          setError("PDF/DOCX upload limit is 5 MB.");
          return;
        }
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = "";
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const base64 = btoa(bin);
        const res = await workspaceRequest<{ text: string }>("action-digest", {
          method: "POST",
          body: { action: "extract_document", fileName: file.name, base64 },
        });
        text = res.text || "";
      } else {
        text = await file.text();
      }
      if (!text || text.trim().length < 20) {
        setError("Could not read sufficient text from this file. For scanned PDFs, paste the text directly.");
        return;
      }
      setIngestMode("text");
      setTextTitle(file.name.replace(/\.[^.]+$/, ""));
      setTextInput(text.slice(0, 35000));
    } catch (err: any) {
      setError(err?.message || "Could not read this file. Please upload a supported document or paste content.");
    } finally {
      e.target.value = "";
    }
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ingesting) return;
    setError("");
    setIngesting(true);
    try {
      const res = await workspaceRequest<{ resource: DigestResourceItem }>("action-digest", {
        method: "POST",
        body: {
          action: "ingest",
          collection: collectionInput,
          url: ingestMode === "url" ? urlInput.trim() : undefined,
          title: ingestMode === "text" ? textTitle.trim() : undefined,
          text: ingestMode === "text" ? textInput.trim() : undefined,
        },
      });
      setResources((prev) => [res.resource, ...prev.filter((r) => r.id !== res.resource.id)]);
      setSelectedResource(res.resource);
      setSelectedIds((prev) => Array.from(new Set([res.resource.id, ...prev])));
      setUrlInput("");
      setTextTitle("");
      setTextInput("");
      setNotice(`Saved "${res.resource.title}" to your Knowledge Library and extracted key insights.`);
      setTimeout(() => setNotice(""), 4000);
    } catch (err: any) {
      setError(err?.message || "Failed to analyze resource.");
    } finally {
      setIngesting(false);
    }
  };

  const handleAnalyzeExisting = async (resourceId: string) => {
    if (ingesting) return;
    setError("");
    setIngesting(true);
    try {
      const res = await workspaceRequest<{ resource: DigestResourceItem }>("action-digest", {
        method: "POST",
        body: {
          action: "ingest",
          libraryResourceId: resourceId,
          collection: collectionInput,
        },
      });
      setResources((prev) => prev.map((r) => (r.id === res.resource.id ? res.resource : r)));
      setSelectedResource(res.resource);
    } catch (err: any) {
      setError(err?.message || "Failed to analyze Library resource.");
    } finally {
      setIngesting(false);
    }
  };

  const handleCreateCollection = async () => {
    if (!newColName.trim() || creatingCol) return;
    setCreatingCol(true);
    try {
      const res = await workspaceRequest<{ collection: DigestCollection }>("action-digest", {
        method: "POST",
        body: { action: "create_collection", name: newColName.trim() },
      });
      setCollections((prev) => [res.collection, ...prev]);
      setCollectionInput(res.collection.name);
      setNewColName("");
    } catch (err: any) {
      setError(err?.message || "Could not create collection.");
    } finally {
      setCreatingCol(false);
    }
  };

  const handleGenerateDigest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (synthesizing || !selectedIds.length || !goalInput.trim()) return;
    setSynthesizing(true);
    setError("");
    try {
      const res = await workspaceRequest<{ digest: ActionDigestRecord }>("action-digest", {
        method: "POST",
        body: {
          action: "generate_digest",
          userGoal: goalInput.trim(),
          collection: filterCollection === "all" ? collectionInput : filterCollection,
          resourceIds: selectedIds,
        },
      });
      setDigests((prev) => [res.digest, ...prev]);
      setActiveDigest(res.digest);
      router.replace(`/action-digest?id=${res.digest.id}`);
    } catch (err: any) {
      setError(err?.message || "Failed to generate Action Digest.");
    } finally {
      setSynthesizing(false);
    }
  };

  const handleDeleteDigest = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await workspaceRequest("action-digest", {
        method: "POST",
        body: { action: "delete_digest", digestId: deleteTarget.id },
      });
      setDigests((prev) => prev.filter((d) => d.id !== deleteTarget.id));
      if (activeDigest?.id === deleteTarget.id) setActiveDigest(null);
      setDeleteTarget(null);
    } catch (err: any) {
      setError(err?.message || "Failed to delete digest.");
    } finally {
      setDeleting(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 10)
    );
  };

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Workspace", href: "/home" },
          { label: "Action Digest" },
        ]}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "nowrap" }}>
            <Link href="/library" className="ws-btn ws-btn-sm" aria-label="Open Knowledge Library" title="Open Knowledge Library">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19v20H6.5a2.5 2.5 0 0 1 0-5H19" />
              </svg>
              <span className="ws-btn-label">Open Knowledge Library</span>
            </Link>
            {activeDigest ? (
              <>
                <Link
                  href={`/mental-model?fromDigest=${activeDigest.id}`}
                  className="ws-btn ws-btn-sm ws-btn-primary"
                  aria-label="Build Mental Model"
                  title="Build Mental Model"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="5" r="3" />
                    <circle cx="5" cy="19" r="3" />
                    <circle cx="19" cy="19" r="3" />
                    <path d="M12 8v4l-5 4M12 12l5 4" />
                  </svg>
                  <span className="ws-btn-label">Build Mental Model</span>
                </Link>
                <Link
                  href={`/crucible?fromDigest=${activeDigest.id}`}
                  className="ws-btn ws-btn-sm"
                  aria-label="Practice in Live Practice"
                  title="Practice in Live Practice"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 2 4 6v6c0 5.2 3.4 9.7 8 11 4.6-1.3 8-5.8 8-11V6l-8-4z" />
                    <path d="M9.5 12.5 11.5 14.5 15 10" />
                  </svg>
                  <span className="ws-btn-label">Practice in Live Practice</span>
                </Link>
              </>
            ) : null}
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container">
          <div className="ws-page-head">
            <div>
              <h1 className="ws-page-title">Action Digest</h1>
              <p className="ws-page-subtitle">
                Collect URLs, notes, and Library resources, uncover cross-source connections, and turn information into concrete next actions.
              </p>
            </div>
          </div>

          {error ? <ErrorBanner message={error} onRetry={loadAll} /> : null}
          {notice ? (
            <div
              className="ws-panel"
              style={{
                padding: "10px 14px",
                marginBottom: 14,
                borderColor: "rgba(6, 182, 212, 0.45)",
                fontSize: 13,
              }}
            >
              {notice}
            </div>
          ) : null}

          <div className="la-suite-grid">
            {/* Main Column */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Step 1: Add & Understand Resource */}
              <form onSubmit={handleIngest} className="ws-panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <strong style={{ fontSize: 14.5 }}>1. Add Resource to Knowledge Library</strong>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className={`la-tab-btn ${ingestMode === "url" ? "active" : ""}`}
                      onClick={() => setIngestMode("url")}
                    >
                      Public URL
                    </button>
                    <button
                      type="button"
                      className={`la-tab-btn ${ingestMode === "text" ? "active" : ""}`}
                      onClick={() => setIngestMode("text")}
                    >
                      Paste Text / Upload
                    </button>
                  </div>
                </div>

                <div className="la-split-2">
                  <div>
                    <label className="ws-label" htmlFor="ad-col">Collection</label>
                    <select
                      id="ad-col"
                      className="ws-input"
                      value={collectionInput}
                      onChange={(e) => setCollectionInput(e.target.value)}
                    >
                      {allCollectionNames.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="ws-label" htmlFor="ad-newcol">New Collection (optional)</label>
                    <div style={{ display: "flex", gap: 6 }}>
                      <input
                        id="ad-newcol"
                        className="ws-input"
                        placeholder="e.g. AI Agents"
                        value={newColName}
                        onChange={(e) => setNewColName(e.target.value)}
                      />
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm"
                        onClick={handleCreateCollection}
                        disabled={creatingCol || !newColName.trim()}
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                {ingestMode === "url" ? (
                  <div>
                    <label className="ws-label" htmlFor="ad-url">Article or Research URL</label>
                    <input
                      id="ad-url"
                      type="url"
                      className="ws-input"
                      placeholder="https://..."
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      required
                    />
                  </div>
                ) : (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <input
                        className="ws-input"
                        style={{ flex: "1 1 240px" }}
                        placeholder="Resource Title"
                        value={textTitle}
                        onChange={(e) => setTextTitle(e.target.value)}
                      />
                      <label className="ws-btn ws-btn-sm" style={{ cursor: "pointer" }}>
                        Upload PDF / DOCX / Text
                        <input
                          type="file"
                          accept=".pdf,.docx,.txt,.md,.markdown,.csv,.json"
                          onChange={handleFileUpload}
                          style={{ display: "none" }}
                        />
                      </label>
                    </div>
                    <textarea
                      className="ws-textarea"
                      rows={5}
                      placeholder="Paste notes, research text, or excerpts here..."
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      required
                    />
                  </>
                )}

                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button type="submit" className="ws-btn ws-btn-primary" disabled={ingesting}>
                    {ingesting ? "Reading & Extracting..." : "Save & Extract Insights"}
                  </button>
                </div>
              </form>

              {/* Resource Extraction Detail */}
              {selectedResource ? (
                <div className="ws-panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}>
                    <div>
                      <span style={{ fontSize: 11, color: "#06b6d4", fontWeight: 600, textTransform: "uppercase" }}>
                        {selectedResource.folder}
                      </span>
                      <h3 style={{ margin: "2px 0 0", fontSize: 16 }}>{selectedResource.title}</h3>
                      {selectedResource.externalUrl ? (
                        <a
                          href={selectedResource.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{ fontSize: 12, color: "#06b6d4" }}
                        >
                          {selectedResource.externalUrl}
                        </a>
                      ) : null}
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <Link
                        href={`/mental-model?fromLibrary=${selectedResource.id}`}
                        className="ws-btn ws-btn-sm"
                      >
                        Build Mental Model
                      </Link>
                      {!selectedResource.digestExtraction ? (
                        <button
                          type="button"
                          className="ws-btn ws-btn-sm ws-btn-primary"
                          onClick={() => handleAnalyzeExisting(selectedResource.id)}
                          disabled={ingesting}
                        >
                          Extract Insights
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {selectedResource.digestExtraction ? (
                    <div className="la-split-2">
                      <div>
                        <strong style={{ fontSize: 12.5 }}>Main Ideas</strong>
                        <ul style={{ margin: "4px 0 10px", paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)" }}>
                          {selectedResource.digestExtraction.mainIdeas.map((m, i) => <li key={i}>{m}</li>)}
                        </ul>
                        <strong style={{ fontSize: 12.5 }}>Key Facts</strong>
                        <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)" }}>
                          {selectedResource.digestExtraction.keyFacts.map((f, i) => <li key={i}>{f}</li>)}
                        </ul>
                      </div>
                      <div>
                        <strong style={{ fontSize: 12.5 }}>Important Questions</strong>
                        <ul style={{ margin: "4px 0 10px", paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)" }}>
                          {selectedResource.digestExtraction.importantQuestions.map((q, i) => <li key={i}>{q}</li>)}
                        </ul>
                        {selectedResource.digestExtraction.connectionsToExisting.length > 0 ? (
                          <>
                            <strong style={{ fontSize: 12.5 }}>Connections to Your Library</strong>
                            <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)" }}>
                              {selectedResource.digestExtraction.connectionsToExisting.map((c, i) => (
                                <li key={i}>
                                  <strong>{c.relatedTitle}:</strong> {c.connection}
                                </li>
                              ))}
                            </ul>
                          </>
                        ) : null}
                        <div style={{ marginTop: 10 }}>
                          <Link
                            href={`/chat?prompt=${encodeURIComponent(
                              `Contradiction Detector: Compare the main ideas from "${selectedResource.title}" below against common counter-arguments or risks of echo-chamber bias. Highlight the top 3 blind spots or disagreements.\n\nMain ideas:\n${selectedResource.digestExtraction.mainIdeas.map((m) => `- ${m}`).join("\n")}`
                            )}`}
                            className="ws-btn ws-btn-sm"
                          >
                            ⚡ Check Contradictions in Chat →
                          </Link>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
                      {selectedResource.summary || "Click 'Extract Insights' to analyze this Knowledge Library item."}
                    </p>
                  )}
                </div>
              ) : null}

              {/* Step 2: Generate Goal-Driven Digest */}
              <form onSubmit={handleGenerateDigest} className="ws-panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
                <strong style={{ fontSize: 14.5 }}>
                  2. Synthesize Action Digest ({selectedIds.length} resource{selectedIds.length === 1 ? "" : "s"} selected)
                </strong>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input
                    className="ws-input"
                    style={{ flex: "1 1 280px" }}
                    placeholder="What is your goal? (e.g. Launch an AI B2B SaaS MVP in 30 days)"
                    value={goalInput}
                    onChange={(e) => setGoalInput(e.target.value)}
                    required
                  />
                  <button
                    type="submit"
                    className="ws-btn ws-btn-primary"
                    disabled={synthesizing || selectedIds.length === 0 || !goalInput.trim()}
                  >
                    {synthesizing ? "Synthesizing..." : "Generate Action Digest"}
                  </button>
                </div>
              </form>

              {/* Active Digest Output */}
              {activeDigest ? (
                <div className="ws-panel" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                    <div>
                      <span style={{ fontSize: 11, textTransform: "uppercase", color: "#06b6d4", fontWeight: 600 }}>
                        {activeDigest.collection} • Goal: {activeDigest.userGoal}
                      </span>
                      <h2 style={{ margin: "4px 0 0", fontSize: 18.5 }}>{activeDigest.title}</h2>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <Link href={`/mental-model?fromDigest=${activeDigest.id}`} className="ws-btn ws-btn-sm ws-btn-primary">
                        Build Mental Model
                      </Link>
                      <Link href={`/crucible?fromDigest=${activeDigest.id}`} className="ws-btn ws-btn-sm">
                        Simulate in Live Practice
                      </Link>
                    </div>
                  </div>

                  <div className="la-split-2">
                    <div className="ws-panel" style={{ padding: 14 }}>
                      <strong style={{ fontSize: 13 }}>What Matters</strong>
                      <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                        {activeDigest.whatMatters}
                      </p>
                    </div>
                    <div className="ws-panel" style={{ padding: 14 }}>
                      <strong style={{ fontSize: 13 }}>Why It Matters</strong>
                      <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                        {activeDigest.whyItMatters}
                      </p>
                    </div>
                  </div>

                  <div>
                    <strong style={{ fontSize: 13.5 }}>What You Should Understand</strong>
                    <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                      {activeDigest.whatToUnderstand.map((u, i) => <li key={i}>{u}</li>)}
                    </ul>
                  </div>

                  <div className="la-split-3">
                    <div className="ws-panel" style={{ padding: 12 }}>
                      <strong style={{ fontSize: 12.5 }}>Common Themes</strong>
                      <ul style={{ margin: "6px 0 0", paddingLeft: 16, fontSize: 12.5, color: "var(--text-secondary)" }}>
                        {activeDigest.crossResourceConnections.commonThemes.map((t, i) => <li key={i}>{t}</li>)}
                      </ul>
                    </div>
                    <div className="ws-panel" style={{ padding: 12 }}>
                      <strong style={{ fontSize: 12.5 }}>Disagreements &amp; Tensions</strong>
                      <ul style={{ margin: "6px 0 0", paddingLeft: 16, fontSize: 12.5, color: "var(--text-secondary)" }}>
                        {activeDigest.crossResourceConnections.disagreements.map((d, i) => <li key={i}>{d}</li>)}
                      </ul>
                    </div>
                    <div className="ws-panel" style={{ padding: 12 }}>
                      <strong style={{ fontSize: 12.5 }}>Unanswered Questions</strong>
                      <ul style={{ margin: "6px 0 0", paddingLeft: 16, fontSize: 12.5, color: "var(--text-secondary)" }}>
                        {activeDigest.crossResourceConnections.unansweredQuestions.map((q, i) => <li key={i}>{q}</li>)}
                      </ul>
                    </div>
                  </div>

                  <div>
                    <strong style={{ fontSize: 13.5 }}>Potential Actions</strong>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                      {activeDigest.potentialActions.map((a, i) => (
                        <div key={i} className="ws-panel" style={{ padding: "10px 12px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                            <strong style={{ fontSize: 13 }}>{a.action}</strong>
                            <span style={{ fontSize: 11, textTransform: "uppercase", color: a.priority === "high" ? "#06b6d4" : "var(--text-muted)" }}>
                              {a.priority}
                            </span>
                          </div>
                          <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                            {a.rationale}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <strong style={{ fontSize: 13.5 }}>Suggested Follow-Up Research</strong>
                    <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)" }}>
                      {activeDigest.suggestedFollowUpResearch.map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>

                  <div style={{ fontSize: 12, color: "var(--text-muted)", borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                    <strong>Sources ({activeDigest.sourceReferences.length}):</strong>{" "}
                    {activeDigest.sourceReferences.map((s) => s.title).join(" • ")}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Right Sidebar: Library Resources & Past Digests */}
            <aside style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="ws-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Saved Resources</h3>
                  <select
                    aria-label="Filter by collection"
                    className="ws-input"
                    style={{ width: "auto", padding: "4px 8px", fontSize: 12 }}
                    value={filterCollection}
                    onChange={(e) => setFilterCollection(e.target.value)}
                  >
                    <option value="all">All</option>
                    {allCollectionNames.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>

                {loading ? (
                  <LoadingBlock rows={3} />
                ) : filteredResources.length === 0 ? (
                  <EmptyState
                    title="No resources yet"
                    description="Add a URL or paste notes above to start building your Knowledge Library."
                  />
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 340, overflowY: "auto" }}>
                    {filteredResources.map((r) => {
                      const checked = selectedIds.includes(r.id);
                      return (
                        <div
                          key={r.id}
                          className={`la-node-card ${selectedResource?.id === r.id ? "is-selected" : ""}`}
                          onClick={() => setSelectedResource(r)}
                        >
                          <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                            <input
                              type="checkbox"
                              aria-label={`Select ${r.title} for digest`}
                              checked={checked}
                              onChange={(e) => {
                                e.stopPropagation();
                                toggleSelect(r.id);
                              }}
                              onClick={(e) => e.stopPropagation()}
                              style={{ marginTop: 3 }}
                            />
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontSize: 13, fontWeight: 600 }}>{r.title}</div>
                              <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                                {r.folder} {r.digestExtraction ? "• Analyzed" : ""}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="ws-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Generated Digests</h3>
                {digests.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-muted)" }}>
                    Select 1+ resources and click &ldquo;Generate Action Digest&rdquo;.
                  </p>
                ) : (
                  digests.map((d) => (
                    <div
                      key={d.id}
                      className={`la-node-card ${activeDigest?.id === d.id ? "is-selected" : ""}`}
                      onClick={() => {
                        setActiveDigest(d);
                        router.replace(`/action-digest?id=${d.id}`);
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                        <strong style={{ fontSize: 13 }}>{d.title}</strong>
                        <button
                          type="button"
                          aria-label={`Delete ${d.title}`}
                          className="ws-btn ws-btn-sm"
                          style={{ padding: "2px 6px", fontSize: 11 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(d);
                          }}
                        >
                          ×
                        </button>
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 4 }}>
                        {d.resourceIds.length} sources • {formatRelativeDate(d.updatedAt)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </aside>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Action Digest?"
        description={`Delete "${deleteTarget?.title || ""}"? Saved Library resources will remain intact.`}
        confirmLabel={deleting ? "Deleting..." : "Delete"}
        danger
        busy={deleting}
        onConfirm={handleDeleteDigest}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
