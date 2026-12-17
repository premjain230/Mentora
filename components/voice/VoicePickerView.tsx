"use client";

import React, { useState } from "react";
import { VoiceSessionOrb } from "./VoiceSessionOrb";

export type GeminiVoiceName = "Puck" | "Charon" | "Kore" | "Fenrir" | "Aoede";

export const VOICE_CATALOG: Array<{
  id: GeminiVoiceName;
  label: string;
  tagline: string;
  hue: number;
}> = [
  { id: "Puck", label: "Puck", tagline: "Balanced and clear", hue: 0 },
  { id: "Charon", label: "Charon", tagline: "Composed and direct", hue: -14 },
  { id: "Kore", label: "Kore", tagline: "Warm and encouraging", hue: 14 },
  { id: "Fenrir", label: "Fenrir", tagline: "Crisp and energetic", hue: 24 },
  { id: "Aoede", label: "Aoede", tagline: "Bright and expressive", hue: -24 },
];

export function VoicePickerView({
  initialVoice = "Puck",
  primaryLabel = "Start voice",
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

  const total = VOICE_CATALOG.length;
  const prevIdx = (index - 1 + total) % total;
  const nextIdx = (index + 1) % total;
  const current = VOICE_CATALOG[index];
  const prev = VOICE_CATALOG[prevIdx];
  const next = VOICE_CATALOG[nextIdx];

  return (
    <div className="la-vp-wrap" role="region" aria-label="Choose a voice">
      <h2 className="la-vp-title">Choose a voice</h2>

      <VoiceSessionOrb state="listening" audioLevel={0.22} size={146} accentHue={current.hue} />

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
          className="la-vs-round-btn"
          aria-label="Previous voice"
          onClick={() => setIndex(prevIdx)}
        >
          ‹
        </button>

        <div className="la-vp-center-voice">
          <div className="la-vp-voice-name">{current.label}</div>
          <div className="la-vp-voice-desc">{current.tagline}</div>
        </div>

        <button
          type="button"
          className="la-vs-round-btn"
          aria-label="Next voice"
          onClick={() => setIndex(nextIdx)}
        >
          ›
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
