"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AI_MODEL_OPTIONS,
  EXECUTION_MODES,
  type AiModelOption,
  type ExecutionMode,
  type ModelLogoKind,
} from "@/lib/ai/tool-intent";

/* ── Crisp Inline SVG Icons & Brand Logos (Zero Emojis) ── */

export function TurboBoltIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M13 2 4 14h7l-1 8 10-12h-7l0-8Z" />
    </svg>
  );
}

export function AutoModeIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
      <path d="M19 3v4M21 5h-4" />
    </svg>
  );
}

export function ReviewShieldIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function StudyModeIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z" />
      <path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z" />
      <path d="M12 5v13" />
    </svg>
  );
}

export function ExecutionModeIcon({
  mode,
  size = 13,
}: {
  mode: ExecutionMode;
  size?: number;
}) {
  if (mode === "turbo") return <TurboBoltIcon size={size} />;
  if (mode === "review") return <ReviewShieldIcon size={size} />;
  return <AutoModeIcon size={size} />;
}

export function ModelBrandLogo({
  kind,
  size = 14,
}: {
  kind: ModelLogoKind;
  size?: number;
}) {
  if (kind === "gemini") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="la-gemini-grad-1" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4285F4" />
            <stop offset="52%" stopColor="#9B72CB" />
            <stop offset="100%" stopColor="#D96570" />
          </linearGradient>
        </defs>
        <path
          d="M12 2C12.3 7.5 16.5 11.7 22 12C16.5 12.3 12.3 16.5 12 22C11.7 16.5 7.5 12.3 2 12C7.5 11.7 11.7 7.5 12 2Z"
          fill="url(#la-gemini-grad-1)"
        />
      </svg>
    );
  }
  if (kind === "gemini-alt") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="la-gemini-grad-2" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#A855F7" />
          </linearGradient>
        </defs>
        <path
          d="M12 2C12.3 7.5 16.5 11.7 22 12C16.5 12.3 12.3 16.5 12 22C11.7 16.5 7.5 12.3 2 12C7.5 11.7 11.7 7.5 12 2Z"
          fill="url(#la-gemini-grad-2)"
        />
      </svg>
    );
  }
  if (kind === "nvidia") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="2" y="4" width="20" height="16" rx="4" fill="#76B900" fillOpacity="0.18" stroke="#76B900" strokeWidth="1.6" />
        <path
          d="M6.5 12c1.4-2.3 3.4-3.5 5.6-3.5 2.4 0 4.4 1.3 5.4 3.5-1 2.2-3 3.5-5.4 3.5-1.5 0-2.8-.5-3.9-1.5"
          stroke="#76B900"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <circle cx="12" cy="12" r="1.6" fill="#76B900" />
      </svg>
    );
  }
  if (kind === "openai") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3a4.5 4.5 0 0 1 3.9 2.3A4.5 4.5 0 0 1 20 10.6a4.5 4.5 0 0 1-1.9 5A4.5 4.5 0 0 1 12 21a4.5 4.5 0 0 1-3.9-2.3A4.5 4.5 0 0 1 4 13.4a4.5 4.5 0 0 1 1.9-5A4.5 4.5 0 0 1 12 3Z" />
        <path d="m12 8.2 3.3 1.9v3.8L12 15.8l-3.3-1.9v-3.8L12 8.2Z" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
    </svg>
  );
}

function ChevronDownIcon({ size = 12 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function CheckIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/* ── Antigravity-Style Execution Mode Selector (Turbo / Auto / Request Review) ── */

export function ExecutionModeSelector({
  value,
  onChange,
  onOpenTurboPanel,
}: {
  value: ExecutionMode;
  onChange: (next: ExecutionMode) => void;
  onOpenTurboPanel?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = EXECUTION_MODES.find((m) => m.id === value) || EXECUTION_MODES[1];

  return (
    <div ref={rootRef} className="la-ag-select-wrap">
      <button
        type="button"
        className={`la-ag-pill la-ag-mode-pill is-${value} ${open ? "is-open" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Execution mode: ${current.label}`}
        title={`${current.label}: ${current.description}`}
        onClick={() => setOpen((v) => !v)}
      >
        <ExecutionModeIcon mode={value} size={13} />
        <span className="la-ag-pill-label">{current.shortLabel}</span>
        <ChevronDownIcon size={11} />
      </button>

      {open && (
        <div role="menu" aria-label="Select execution mode" className="la-ag-popover">
          <div className="la-ag-popover-title">Execution Policy</div>
          {EXECUTION_MODES.map((opt) => {
            const active = opt.id === value;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`la-ag-popover-item is-${opt.id} ${active ? "is-active" : ""}`}
                onClick={() => {
                  onChange(opt.id);
                  setOpen(false);
                }}
              >
                <span className={`la-ag-item-icon is-${opt.id}`}>
                  <ExecutionModeIcon mode={opt.id} size={14} />
                </span>
                <span className="la-ag-item-copy">
                  <span className="la-ag-item-title">{opt.label}</span>
                  <span className="la-ag-item-desc">{opt.description}</span>
                </span>
                <span className="la-ag-item-check">{active ? <CheckIcon size={13} /> : null}</span>
              </button>
            );
          })}
          {onOpenTurboPanel && (
            <>
              <div className="la-ag-popover-sep" />
              <button
                type="button"
                role="menuitem"
                className="la-ag-popover-footer-btn"
                onClick={() => {
                  setOpen(false);
                  onOpenTurboPanel();
                }}
              >
                <TurboBoltIcon size={13} />
                <span>Manage Turbo goals &amp; approvals</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Antigravity-Style Model Selector with Brand Logos ── */

export function ModelSelectorPopover({
  value,
  onChange,
}: {
  value: string;
  onChange: (modelId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current: AiModelOption =
    AI_MODEL_OPTIONS.find((m) => m.id === value) || AI_MODEL_OPTIONS[0];

  return (
    <div ref={rootRef} className="la-ag-select-wrap">
      <button
        type="button"
        className={`la-ag-pill la-ag-model-pill ${open ? "is-open" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Select AI Model: ${current.label}`}
        title={`Model: ${current.label}`}
        onClick={() => setOpen((v) => !v)}
      >
        <ModelBrandLogo kind={current.logo} size={14} />
        <span className="la-ag-pill-label">{current.shortLabel}</span>
        <ChevronDownIcon size={11} />
      </button>

      {open && (
        <div role="menu" aria-label="Select AI Model" className="la-ag-popover is-models">
          <div className="la-ag-popover-title">Model</div>
          {AI_MODEL_OPTIONS.map((opt) => {
            const active = opt.id === value;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`la-ag-popover-item ${active ? "is-active" : ""}`}
                onClick={() => {
                  onChange(opt.id);
                  setOpen(false);
                }}
              >
                <span className="la-ag-item-icon is-logo">
                  <ModelBrandLogo kind={opt.logo} size={15} />
                </span>
                <span className="la-ag-item-copy">
                  <span className="la-ag-item-title">
                    {opt.label}
                    {opt.badge ? <span className="la-ag-badge">{opt.badge}</span> : null}
                  </span>
                  <span className="la-ag-item-desc">{opt.subtitle}</span>
                </span>
                <span className="la-ag-item-check">{active ? <CheckIcon size={13} /> : null}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
