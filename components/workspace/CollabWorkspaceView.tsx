"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { workspaceRequest } from "@/lib/workspace/client";
import { ErrorBanner, LoadingBlock, WorkspaceTopbar, formatRelativeDate } from "./UiPrimitives";
import {
  IconCheck,
  IconFolderPlus,
  IconLink,
  IconMessageCircle,
  IconSearch,
  IconShield,
  IconSparkles,
  IconUsers,
} from "./SocialSvgs";
import { CollabDashboardView } from "./collab/CollabDashboardView";
import { CollabAiChatView } from "./collab/CollabAiChatView";
import { CollabWarRoomBrief } from "./collab/CollabWarRoomBrief";
import {
  CollabActivityView,
  CollabLibraryView,
  CollabMembersView,
  CollabPlanningView,
  CollabProjectsView,
  CollabResearchView,
  CollabSettingsView,
} from "./collab/CollabSectionsView";
import type { CollabOverviewPayload, CollabSection } from "./collab/types";

const VALID_SECTIONS = new Set<CollabSection>([
  "overview",
  "dashboard",
  "chat",
  "research",
  "planning",
  "library",
  "projects",
  "activity",
  "members",
  "settings",
]);

const NAV_ITEMS: { id: CollabSection; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "dashboard", label: "Dashboard" },
  { id: "chat", label: "AI Chat" },
  { id: "projects", label: "Projects" },
  { id: "research", label: "Research" },
  { id: "planning", label: "Planning" },
  { id: "library", label: "Library" },
  { id: "activity", label: "Activity" },
  { id: "members", label: "Members" },
  { id: "settings", label: "Settings" },
];

export function CollabWorkspaceView({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const urlView = searchParams?.get("view") as CollabSection | null;
  const [section, setSection] = useState<CollabSection>(
    urlView && VALID_SECTIONS.has(urlView) ? urlView : "overview"
  );
  const [overview, setOverview] = useState<CollabOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await workspaceRequest<CollabOverviewPayload>(
        `collab?action=overview&workspaceId=${encodeURIComponent(workspaceId)}`
      );
      setOverview(res);
    } catch (err: any) {
      setError(err?.message || "Could not load Shared Space.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    if (!authLoading && user) void loadOverview();
    else if (!authLoading && !user) setLoading(false);
  }, [authLoading, user, loadOverview]);

  const navigateSection = (next: CollabSection) => {
    setSection(next);
    router.replace(`/collab/${encodeURIComponent(workspaceId)}?view=${next}`, { scroll: false });
  };

  const handleLeaveOrDelete = async () => {
    if (!overview) return;
    const isOwner = overview.myRole === "owner";
    await workspaceRequest("collab", {
      method: "POST",
      body: {
        action: isOwner ? "delete_workspace" : "leave_workspace",
        workspaceId,
      },
    });
    router.push("/collab");
  };

  return (
    <div className="ws-shell" style={{ height: "100%", overflow: "hidden" }}>
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Shared Spaces", href: "/collab" },
          { label: overview?.workspace.name || "Workspace" },
        ]}
        actions={
          overview ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="ws-pill">{overview.myRole}</span>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {overview.members.length} member{overview.members.length === 1 ? "" : "s"}
              </span>
            </div>
          ) : null
        }
      />

      {/* Independent Shared Space Navigation Bar */}
      {overview ? (
        <nav className="la-collab-subnav" aria-label="Shared Space sections">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`la-collab-subnav-btn ${section === item.id ? "is-active" : ""}`}
              onClick={() => navigateSection(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      ) : null}

      {error ? (
        <div style={{ padding: "12px 20px" }}>
          <ErrorBanner message={error} onRetry={loadOverview} />
        </div>
      ) : null}

      {loading ? (
        <div className="ws-scroll">
          <div className="ws-container">
            <LoadingBlock rows={5} />
          </div>
        </div>
      ) : overview && user ? (
        section === "chat" ? (
          <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
            <CollabAiChatView
              workspaceId={workspaceId}
              workspaceName={overview.workspace.name}
            />
          </div>
        ) : (
          <div className="ws-scroll" style={{ flex: 1, minHeight: 0 }}>
            <div className="ws-container">
              {section === "overview" ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  {/* Space Hero Summary */}
                  <section className="ws-panel" style={{ padding: 22 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 14 }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{overview.workspace.name}</h1>
                          {overview.workspace.topic ? <span className="ws-pill">{overview.workspace.topic}</span> : null}
                        </div>
                        <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "var(--text-secondary)", maxWidth: 640 }}>
                          {overview.workspace.description || "Collaborative Shared Space for projects, roadmaps, research, and AI tutoring."}
                        </p>
                      </div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button type="button" className="ws-btn ws-btn-sm ws-btn-primary" onClick={() => navigateSection("chat")}>
                          <IconSparkles size={14} />
                          <span>Open AI Chat</span>
                        </button>
                        <button type="button" className="ws-btn ws-btn-sm" onClick={() => navigateSection("dashboard")}>
                          <span>Space Dashboard</span>
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Lightweight War Room Brief: open action items, questions & decision doc */}
                  <CollabWarRoomBrief overview={overview} onNavigate={navigateSection} />

                  {/* Quick Summary Grid */}
                  <div className="la-pub-grid la-pub-grid-3">
                    <button type="button" className="ws-panel la-collab-card" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => navigateSection("projects")}>
                      <div className="la-collab-card-top">
                        <IconFolderPlus size={16} />
                        <span className="ws-pill ws-pill-accent">{overview.projects.length}</span>
                      </div>
                      <h3 className="la-collab-card-title">Shared Projects</h3>
                      <p className="la-collab-card-desc">Track collaborative tasks, deadlines, and team discussions.</p>
                    </button>

                    <button type="button" className="ws-panel la-collab-card" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => navigateSection("research")}>
                      <div className="la-collab-card-top">
                        <IconSearch size={16} />
                        <span className="ws-pill">{overview.research.length}</span>
                      </div>
                      <h3 className="la-collab-card-title">Research Workspace</h3>
                      <p className="la-collab-card-desc">Synthesize topics together and collect verified findings.</p>
                    </button>

                    <button type="button" className="ws-panel la-collab-card" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => navigateSection("planning")}>
                      <div className="la-collab-card-top">
                        <IconCheck size={16} />
                        <span className="ws-pill">{overview.plans.length}</span>
                      </div>
                      <h3 className="la-collab-card-title">Shared Planning</h3>
                      <p className="la-collab-card-desc">Build and complete structured learning roadmaps together.</p>
                    </button>

                    <button type="button" className="ws-panel la-collab-card" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => navigateSection("library")}>
                      <div className="la-collab-card-top">
                        <IconLink size={16} />
                        <span className="ws-pill">{overview.library.length}</span>
                      </div>
                      <h3 className="la-collab-card-title">Knowledge Library</h3>
                      <p className="la-collab-card-desc">Shared notes, links, and snippets scoped to this space.</p>
                    </button>

                    <button type="button" className="ws-panel la-collab-card" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => navigateSection("members")}>
                      <div className="la-collab-card-top">
                        <IconUsers size={16} />
                        <span className="ws-pill">{overview.members.length}</span>
                      </div>
                      <h3 className="la-collab-card-title">Members &amp; Roles</h3>
                      <p className="la-collab-card-desc">Manage roles, granular permissions, and invitations.</p>
                    </button>

                    <button type="button" className="ws-panel la-collab-card" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => navigateSection("settings")}>
                      <div className="la-collab-card-top">
                        <IconShield size={16} />
                        <span className="ws-pill">{overview.myPrivacy.dashboardVisibility}</span>
                      </div>
                      <h3 className="la-collab-card-title">Privacy &amp; Settings</h3>
                      <p className="la-collab-card-desc">Control who can see your dashboard, projects, and activity.</p>
                    </button>
                  </div>

                  {/* Recent Activity */}
                  <CollabActivityView activity={overview.activity.slice(0, 8)} />
                </div>
              ) : null}

              {section === "dashboard" ? (
                <CollabDashboardView
                  workspaceId={workspaceId}
                  workspaceName={overview.workspace.name}
                  members={overview.members}
                  currentUid={user.uid}
                  onNavigate={navigateSection}
                />
              ) : null}

              {section === "projects" ? (
                <CollabProjectsView
                  workspaceId={workspaceId}
                  projects={overview.projects}
                  canEdit={overview.myPermissions.editProjects}
                  onReload={loadOverview}
                />
              ) : null}

              {section === "research" ? (
                <CollabResearchView
                  workspaceId={workspaceId}
                  research={overview.research}
                  canAccess={overview.myPermissions.accessResearch}
                  onReload={loadOverview}
                />
              ) : null}

              {section === "planning" ? (
                <CollabPlanningView
                  workspaceId={workspaceId}
                  plans={overview.plans}
                  onReload={loadOverview}
                />
              ) : null}

              {section === "library" ? (
                <CollabLibraryView
                  workspaceId={workspaceId}
                  items={overview.library}
                  canAccess={overview.myPermissions.accessResources}
                  onReload={loadOverview}
                />
              ) : null}

              {section === "activity" ? (
                <CollabActivityView activity={overview.activity} />
              ) : null}

              {section === "members" ? (
                <CollabMembersView
                  overview={overview}
                  currentUid={user.uid}
                  onReload={loadOverview}
                />
              ) : null}

              {section === "settings" ? (
                <CollabSettingsView
                  overview={overview}
                  currentUid={user.uid}
                  onReload={loadOverview}
                  onLeaveOrDelete={handleLeaveOrDelete}
                />
              ) : null}
            </div>
          </div>
        )
      ) : null}
    </div>
  );
}
