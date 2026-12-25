"use client";

import React, { useEffect, useState } from "react";

/**
 * Single seasonal feature flag — flip `enabled: false` after Christmas
 * to cleanly remove all seasonal visuals without touching core design tokens.
 */
export const SEASONAL_CONFIG = {
  enabled: true,
  label: "Winter Edition",
  storageKey: "la-seasonal-snow-enabled",
};

interface Flake {
  id: number;
  left: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  opacity: number;
}

const FLAKES: Flake[] = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  left: ((i * 4.3 + (i % 5) * 1.7) % 100),
  size: 2 + (i % 3),
  duration: 14 + (i % 7) * 3.2,
  delay: -(i * 1.9),
  drift: (i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 8),
  opacity: 0.18 + (i % 4) * 0.08,
}));

export function ChristmasTreeIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 32"
      fill="none"
      aria-hidden="true"
      className="la-seasonal-tree"
    >
      <path d="M14 2.2 15.1 4.6 17.7 4.9 15.8 6.7 16.3 9.2 14 7.9 11.7 9.2 12.2 6.7 10.3 4.9 12.9 4.6Z" fill="#D4A853" />
      <path d="M14 7.5 6.8 16.5H10.2L5.5 23.2H9.6L4.2 28.2H23.8L18.4 23.2H22.5L17.8 16.5H21.2Z" fill="#1F5E43" stroke="rgba(255,255,255,0.16)" strokeWidth="0.6" strokeLinejoin="round" />
      <rect x="12.1" y="28.2" width="3.8" height="3.2" rx="0.8" fill="#6E4E34" />
      <circle cx="11.5" cy="18.2" r="1.05" fill="#E8E4DC" />
      <circle cx="16.5" cy="21.4" r="1.05" fill="#C94A4A" />
      <circle cx="10.2" cy="25.2" r="1.05" fill="#D4A853" />
      <circle cx="17.8" cy="25.8" r="0.95" fill="#E8E4DC" />
    </svg>
  );
}

export function SeasonalAtmosphere() {
  const [mounted, setMounted] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof window === "undefined") return;
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    setReducedMotion(Boolean(mq?.matches));
    const onMqChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq?.addEventListener?.("change", onMqChange);

    try {
      const saved = window.localStorage.getItem(SEASONAL_CONFIG.storageKey);
      if (saved === "0") setEnabled(false);
    } catch {}

    const onToggle = (e: Event) => {
      const detail = (e as CustomEvent<{ enabled?: boolean }>).detail;
      if (typeof detail?.enabled === "boolean") {
        setEnabled(detail.enabled);
      } else {
        setEnabled((prev) => {
          const next = !prev;
          try {
            window.localStorage.setItem(SEASONAL_CONFIG.storageKey, next ? "1" : "0");
          } catch {}
          return next;
        });
      }
    };
    window.addEventListener("la:toggle-seasonal", onToggle);
    return () => {
      mq?.removeEventListener?.("change", onMqChange);
      window.removeEventListener("la:toggle-seasonal", onToggle);
    };
  }, []);

  if (!SEASONAL_CONFIG.enabled || !mounted) return null;

  const showSnow = enabled && !reducedMotion;

  return (
    <>
      {showSnow ? (
        <div className="la-snow-layer" aria-hidden="true">
          {FLAKES.map((f) => (
            <span
              key={f.id}
              className="la-snowflake"
              style={{
                left: `${f.left}%`,
                width: `${f.size}px`,
                height: `${f.size}px`,
                opacity: f.opacity,
                animationDuration: `${f.duration}s`,
                animationDelay: `${f.delay}s`,
                ["--la-snow-drift" as any]: `${f.drift}px`,
              }}
            />
          ))}
        </div>
      ) : null}

      <button
        type="button"
        className="la-seasonal-toggle"
        onClick={() => {
          setEnabled((prev) => {
            const next = !prev;
            try {
              window.localStorage.setItem(SEASONAL_CONFIG.storageKey, next ? "1" : "0");
            } catch {}
            return next;
          });
        }}
        title={enabled ? "Pause seasonal snow" : "Enable seasonal snow"}
        aria-label={enabled ? "Pause seasonal snow" : "Enable seasonal snow"}
        aria-pressed={enabled}
      >
        <ChristmasTreeIcon size={15} />
        <span className="la-seasonal-toggle-label">{enabled ? "Snow On" : "Snow Off"}</span>
      </button>
    </>
  );
}
