"use client";

import React from "react";
import type { JarvisVoiceState } from "@/lib/jarvis/client";

const BAR_WEIGHTS = [0.42, 0.72, 1.0, 0.85, 0.6, 0.92, 0.68, 0.45];

export function JarvisVoiceOrb({
  state,
  audioLevel,
}: {
  state: JarvisVoiceState;
  audioLevel: number;
}) {
  const activeLevel =
    state === "listening"
      ? Math.max(0.18, audioLevel)
      : state === "speaking"
      ? Math.max(0.32, audioLevel || 0.45)
      : state === "connecting" || state === "processing"
      ? 0.28
      : 0.12;

  return (
    <div className="jarvis-orb-wrap">
      <div
        className={`jarvis-orb is-${state}`}
        role="img"
        aria-label={`JARVIS voice status: ${state}`}
      >
        <div className="jarvis-orb-ring" />
        <div className="jarvis-wave-bars" aria-hidden="true">
          {BAR_WEIGHTS.map((weight, idx) => {
            const h = Math.round(8 + activeLevel * weight * 34);
            return (
              <span
                key={idx}
                className="jarvis-wave-bar"
                style={{ height: `${Math.min(42, Math.max(6, h))}px` }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
