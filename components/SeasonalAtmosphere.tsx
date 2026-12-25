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

/**
 * Tasteful architectural Christmas tree for the landing page hero corner.
 * Respects SEASONAL_CONFIG.enabled and prefers-reduced-motion automatically.
 */
export function LandingChristmasTree({ className = "" }: { className?: string }) {
  if (!SEASONAL_CONFIG.enabled) return null;
  return (
    <div className={`la-hero-tree ${className}`} aria-hidden="true">
      <svg viewBox="0 0 180 230" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="90" cy="216" rx="54" ry="8" fill="rgba(15, 23, 42, 0.14)" />
        {/* Warm glow halo behind star */}
        <circle cx="90" cy="22" r="20" fill="url(#laTreeStarGlow)" />
        {/* Trunk */}
        <rect x="78" y="182" width="24" height="32" rx="4" fill="#6B4C35" />
        {/* Minimal gifts */}
        <rect x="40" y="196" width="26" height="20" rx="3" fill="#B93838" />
        <rect x="51" y="196" width="4" height="20" fill="#E6C27A" />
        <rect x="112" y="199" width="28" height="17" rx="3" fill="#1F4F66" />
        <rect x="124" y="199" width="4" height="17" fill="#E8E4DC" />
        {/* Layered geometric pine tiers */}
        <path d="M90 120L24 188H156L90 120Z" fill="#174736" />
        <path d="M90 120L156 188H90V120Z" fill="#123A2C" />
        <path d="M90 78L38 142H142L90 78Z" fill="#1E5B45" />
        <path d="M90 78L142 142H90V78Z" fill="#184C39" />
        <path d="M90 34L52 96H128L90 34Z" fill="#256E53" />
        <path d="M90 34L128 96H90V34Z" fill="#1E5D46" />
        {/* Delicate garland drapes */}
        <path d="M64 82Q90 96 116 82" stroke="rgba(246, 224, 158, 0.72)" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        <path d="M50 126Q90 144 130 126" stroke="rgba(246, 224, 158, 0.65)" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <path d="M36 168Q90 190 144 168" stroke="rgba(246, 224, 158, 0.58)" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        {/* Subtle snow dusting */}
        <path d="M77 56Q90 48 103 56" stroke="rgba(255,255,255,0.68)" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M62 114Q74 106 84 114" stroke="rgba(255,255,255,0.52)" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M104 156Q118 149 130 156" stroke="rgba(255,255,255,0.46)" strokeWidth="2.4" strokeLinecap="round" />
        {/* Restrained warm ornaments */}
        <circle cx="80" cy="72" r="4" fill="#E8C574" className="la-tree-light" />
        <circle cx="102" cy="84" r="3.6" fill="#C94A4A" />
        <circle cx="68" cy="122" r="4.2" fill="#E8E4DC" />
        <circle cx="96" cy="116" r="4" fill="#E8C574" className="la-tree-light la-tree-light-b" />
        <circle cx="116" cy="130" r="3.6" fill="#C94A4A" />
        <circle cx="56" cy="164" r="4.4" fill="#C94A4A" />
        <circle cx="86" cy="160" r="4.2" fill="#E8E4DC" />
        <circle cx="122" cy="168" r="4.4" fill="#E8C574" className="la-tree-light" />
        <circle cx="72" cy="176" r="3.4" fill="#E8C574" className="la-tree-light la-tree-light-b" />
        <circle cx="108" cy="178" r="3.4" fill="#E8E4DC" />
        {/* Star topper */}
        <path
          d="M90 8L93.4 17.5L103.5 18L95.6 24.3L98.3 34L90 28.4L81.7 34L84.4 24.3L76.5 18L86.6 17.5L90 8Z"
          fill="#E8C15D"
          stroke="#FFF4CC"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        <defs>
          <radialGradient id="laTreeStarGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(90 22) rotate(90) scale(20)">
            <stop stopColor="#F5D376" stopOpacity="0.58" />
            <stop offset="1" stopColor="#F5D376" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>
    </div>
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
