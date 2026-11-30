"use client";

import React from "react";
import Link from "next/link";

export function WorkspaceTopbar({
  breadcrumbs,
  actions,
}: {
  breadcrumbs: { label: string; href?: string }[];
  actions?: React.ReactNode;
}) {
  return (
    <header className="ws-topbar">
      <div className="ws-topbar-left">
        <nav className="ws-breadcrumb" aria-label="Breadcrumb">
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={`${crumb.label}-${idx}`}>
              {idx > 0 && <span aria-hidden="true">/</span>}
              {crumb.href ? (
                <Link href={crumb.href}>{crumb.label}</Link>
              ) : (
                <span className="ws-breadcrumb-current">{crumb.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      </div>
      {actions ? <div className="ws-topbar-actions">{actions}</div> : null}
    </header>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      className="ws-panel"
      style={{
        padding: "40px 24px",
        textAlign: "center",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "10px",
      }}
    >
      {icon ? (
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 10,
            display: "grid",
            placeItems: "center",
            background: "var(--bg-elevated)",
            border: "1px solid var(--border)",
            color: "var(--text-secondary)",
          }}
        >
          {icon}
        </div>
      ) : null}
      <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 600, color: "var(--text-primary)" }}>
        {title}
      </h3>
      <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", maxWidth: 440 }}>
        {description}
      </p>
      {action ? <div style={{ marginTop: 6 }}>{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      style={{
        padding: "12px 16px",
        borderRadius: 8,
        border: "1px solid rgba(239, 68, 68, 0.35)",
        background: "rgba(239, 68, 68, 0.08)",
        color: "#ef4444",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        fontSize: 13,
      }}
    >
      <span>{message}</span>
      {onRetry ? (
        <button type="button" className="ws-btn ws-btn-sm" onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="skeleton"
          style={{
            height: i === 0 ? 58 : 72,
            borderRadius: 10,
            border: "1px solid var(--border)",
          }}
        />
      ))}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  danger = true,
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="ws-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ws-confirm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="ws-modal ws-modal--sm">
        <h3 id="ws-confirm-title" style={{ margin: "0 0 8px", fontSize: 16 }}>
          {title}
        </h3>
        <p style={{ margin: "0 0 18px", fontSize: 13, color: "var(--text-secondary)" }}>
          {description}
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="ws-btn" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className={`ws-btn ${danger ? "ws-btn-danger" : "ws-btn-primary"}`}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const tone =
    status === "completed"
      ? "ws-pill-ok"
      : status === "active" || status === "in_progress"
      ? "ws-pill-accent"
      : status === "blocked"
      ? "ws-pill-danger"
      : status === "paused"
      ? "ws-pill-warn"
      : "";
  return <span className={`ws-pill ${tone}`}>{status.replace(/_/g, " ")}</span>;
}

export function PriorityPill({ priority }: { priority: string }) {
  const tone =
    priority === "urgent"
      ? "ws-pill-danger"
      : priority === "high"
      ? "ws-pill-warn"
      : priority === "medium"
      ? "ws-pill-accent"
      : "";
  return <span className={`ws-pill ${tone}`}>{priority}</span>;
}

export function formatRelativeDate(iso?: string | null): string {
  if (!iso) return "—";
  try {
    const date = new Date(iso);
    const diffMs = Date.now() - date.getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "—";
  }
}
