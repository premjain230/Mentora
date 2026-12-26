"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { NotebookWorkspace } from "@/components/workspace/NotebookWorkspace";
import { MentalModelView } from "@/components/workspace/MentalModelView";
import { CrucibleView } from "@/components/workspace/CrucibleView";

export type IntegratedToolId = "notebook" | "mental-model" | "live-practice" | null;

export function IntegratedToolsDrawer({
  tool,
  onClose,
}: {
  tool: IntegratedToolId;
  onClose: () => void;
}) {
  if (!tool) return null;

  const title =
    tool === "notebook"
      ? "Notebook Workspace"
      : tool === "mental-model"
      ? "Mental Model Builder"
      : "Live Practice";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 125,
        background: "rgba(0,0,0,0.48)",
        backdropFilter: "blur(4px)",
        display: "flex",
        justifyContent: "flex-end",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: "min(96vw, 960px)",
          height: "100%",
          background: "var(--bg-base)",
          borderLeft: "1px solid var(--border-strong)",
          display: "flex",
          flexDirection: "column",
          boxShadow: "var(--shadow-lg)",
        }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div
          style={{
            padding: "12px 16px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
          }}
        >
          <strong style={{ fontSize: 14 }}>{title}</strong>
          <div style={{ display: "flex", gap: 8 }}>
            {tool === "notebook" ? (
              <Link href="/notebook" className="ws-btn ws-btn-sm" onClick={onClose}>
                Full View ↗
              </Link>
            ) : null}
            <button type="button" className="ws-btn ws-btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
          {tool === "notebook" ? (
            <Suspense fallback={<div style={{ padding: 24, color: "var(--text-muted)" }}>Loading Notebook…</div>}>
              <NotebookWorkspace compact />
            </Suspense>
          ) : tool === "mental-model" ? (
            <Suspense fallback={<div style={{ padding: 24, color: "var(--text-muted)" }}>Loading Mental Model Builder…</div>}>
              <MentalModelView />
            </Suspense>
          ) : (
            <Suspense fallback={<div style={{ padding: 24, color: "var(--text-muted)" }}>Loading Live Practice…</div>}>
              <CrucibleView />
            </Suspense>
          )}
        </div>
      </div>
    </div>
  );
}
