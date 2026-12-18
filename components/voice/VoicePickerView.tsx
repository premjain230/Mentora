"use client";

import React, { useRef, useState } from "react";
import { VoiceSessionOrb } from "./VoiceSessionOrb";

export type GeminiVoiceName =
  | "Sulafat"
  | "Zephyr"
  | "Leda"
  | "Achird"
  | "Aoede"
  | "Kore"
  | "Puck"
  | "Charon"
  | "Fenrir";

export const VOICE_CATALOG: Array<{
  id: GeminiVoiceName;
  label: string;
  tagline: string;
  hue: number;
}> = [
  { id: "Sulafat", label: "Sulafat", tagline: "Warm and natural", hue: 14 },
  { id: "Zephyr", label: "Zephyr", tagline: "Bright and conversational", hue: 0 },
  { id: "Leda", label: "Leda", tagline: "Youthful and friendly", hue: 24 },
  { id: "Achird", label: "Achird", tagline: "Calm and approachable", hue: -14 },
  { id: "Aoede", label: "Aoede", tagline: "Clear and expressive", hue: -24 },
];

export function VoicePickerView({
  initialVoice = "Sulafat",
  primaryLabel = "Get Started",
  onConfirm,
  onCancel,
}: {
  initialVoice?: GeminiVoiceName;
  primaryLabel?: string;
  onConfirm: (voice: GeminiVoiceName) => void;
  onCancel: () => void;
}) {
  const initialIdx = Math.max(0, VOICE_CATALOG.findIndex((v) => v.id === initialVoice));
  const [index, setIndex] = useState(initialIdx);
  const touchStartXRef = useRef<number | null>(null);

  const total = VOICE_CATALOG.length;
  const prevIdx = (index - 1 + total) % total;
  const nextIdx = (index + 1) % total;
  const current = VOICE_CATALOG[index];
  const prev = VOICE_CATALOG[prevIdx];
  const next = VOICE_CATALOG[nextIdx];

  return (
    <div
      className="la-vp-wrap"
      role="region"
      aria-label="Choose a voice"
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const startX = touchStartXRef.current;
        touchStartXRef.current = null;
        if (startX === null) return;
        const endX = e.changedTouches[0]?.clientX ?? startX;
        const dx = endX - startX;
        if (dx > 40) setIndex(prevIdx);
        else if (dx < -40) setIndex(nextIdx);
      }}
    >
      <h2 className="la-vp-title">Choose a voice</h2>

      <div className="la-vp-orb-box">
        <VoiceSessionOrb state="listening" audioLevel={0.22} size={160} accentHue={current.hue} />
      </div>

      <div className="la-vp-carousel">
        <div
          className="la-vp-side-voice"
          role="button"
          tabIndex={0}
          onClick={() => setIndex(prevIdx)}
          onKeyDown={(e) => e.key === "Enter" && setIndex(prevIdx)}
        >
          <div style={{ fontWeight: 500 }}>{prev.label}</div>
          <div style={{ fontSize: 11 }}>{prev.tagline}</div>
        </div>

        <button
          type="button"
          className="la-vs-round-btn la-vp-nav-arrow"
          aria-label="Previous voice"
          onClick={() => setIndex(prevIdx)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>

        <div className="la-vp-center-voice">
          <div className="la-vp-voice-name">{current.label}</div>
          <div className="la-vp-voice-desc">{current.tagline}</div>
        </div>

        <button
          type="button"
          className="la-vs-round-btn la-vp-nav-arrow"
          aria-label="Next voice"
          onClick={() => setIndex(nextIdx)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>

        <div
          className="la-vp-side-voice"
          role="button"
          tabIndex={0}
          onClick={() => setIndex(nextIdx)}
          onKeyDown={(e) => e.key === "Enter" && setIndex(nextIdx)}
        >
          <div style={{ fontWeight: 500 }}>{next.label}</div>
          <div style={{ fontSize: 11 }}>{next.tagline}</div>
        </div>
      </div>

      <div className="la-vp-dots">
        {VOICE_CATALOG.map((v, idx) => (
          <button
            key={v.id}
            type="button"
            className={`la-vp-dot ${idx === index ? "is-active" : ""}`}
            aria-label={`Select ${v.label}`}
            onClick={() => setIndex(idx)}
          />
        ))}
      </div>

      <div className="la-vp-actions">
        <button type="button" className="la-vp-primary-btn" onClick={() => onConfirm(current.id)}>
          {primaryLabel}
        </button>
        <button type="button" className="la-vp-cancel-btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
