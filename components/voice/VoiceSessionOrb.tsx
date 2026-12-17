"use client";

import React from "react";

export type OrbVoiceState =
  | "idle"
  | "connecting"
  | "listening"
  | "processing"
  | "speaking"
  | "interrupted"
  | "paused"
  | "muted"
  | "error";

export function VoiceSessionOrb({
  state,
  audioLevel = 0,
  size = 112,
  accentHue = 0,
}: {
  state: OrbVoiceState;
  audioLevel?: number;
  size?: number;
  accentHue?: number;
}) {
  const boost =
    state === "speaking"
      ? 1 + Math.min(0.14, Math.max(0.03, audioLevel * 0.16))
      : state === "listening"
      ? 1 + Math.min(0.1, audioLevel * 0.12)
      : state === "connecting" || state === "processing"
      ? 1.03
      : 1;

  const haloScale =
    state === "speaking"
      ? 1.08 + Math.min(0.24, audioLevel * 0.28)
      : state === "listening"
      ? 1.04 + Math.min(0.18, audioLevel * 0.22)
      : 0.96;

  return (
    <div
      className={`la-luminous-orb-outer is-${state}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Voice session status: ${state}`}
    >
      <div
        className="la-luminous-orb-halo"
        style={{
          transform: `scale(${haloScale})`,
          opacity: state === "idle" || state === "paused" || state === "muted" ? 0.35 : 0.95,
        }}
      />
      <div
        className="la-luminous-orb-sphere"
        style={{
          transform: `scale(${boost})`,
          filter: accentHue ? `hue-rotate(${accentHue}deg)` : undefined,
        }}
      >
        <div className="la-luminous-orb-cloud" />
      </div>
    </div>
  );
}
