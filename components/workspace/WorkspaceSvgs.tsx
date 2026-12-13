"use client";

import React, { useState } from "react";

/* ── Crisp Inline SVG Icons ───────────────────────────────────────────────── */

export function IconPlus({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 3.25v9.5M3.25 8h9.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function IconSearch({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="7.25" cy="7.25" r="4.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10.75 10.75L13.75 13.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function IconSend({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M13.5 2.5L7.25 8.75M13.5 2.5L9.5 13.5L7.25 8.75L2.5 6.5L13.5 2.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconMic({ size = 15, active = false }: { size?: number; active?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect
        x="5.75"
        y="2"
        width="4.5"
        height="7.5"
        rx="2.25"
        fill={active ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M3.5 7.5a4.5 4.5 0 009 0M8 12v2.25M5.75 14.25h4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconVolume({ size = 15, muted = false }: { size?: number; muted?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3 6.25h2.4l3.35-2.75v9L5.4 9.75H3a.75.75 0 01-.75-.75V7A.75.75 0 013 6.25z"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      {muted ? (
        <path d="M11 6l3 4M14 6l-3 4" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
      ) : (
        <path
          d="M11.2 5.3a4 4 0 010 5.4M13 3.7a6.2 6.2 0 010 8.6"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function IconArrowUpRight({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4.75 11.25L11.25 4.75M6 4.75h5.25V10"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconPanelLeft({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="2.5" width="12" height="11" rx="2.2" stroke="currentColor" strokeWidth="1.45" />
      <path d="M6 2.5v11" stroke="currentColor" strokeWidth="1.45" />
    </svg>
  );
}

export function IconStructure({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <rect x="2.5" y="3" width="5" height="4" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
      <rect x="10.5" y="3" width="5" height="4" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
      <rect x="6.5" y="11" width="5" height="4" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5 7v2h8V7M9 9v2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function IconQuestion({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="6.75" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M7.25 7a1.85 1.85 0 013.5.65c0 1.15-1.75 1.45-1.75 2.6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="9" cy="12.75" r="0.8" fill="currentColor" />
    </svg>
  );
}

export function IconHuman({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="9" cy="6" r="2.75" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M3.75 14.75a5.25 5.25 0 0110.5 0"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconTarget({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="6.5" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="9" cy="9" r="3.5" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="9" cy="9" r="1.2" fill="currentColor" />
    </svg>
  );
}

export function IconLayers({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M9 2.75L15.5 6 9 9.25 2.5 6 9 2.75z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M2.5 9.25L9 12.5l6.5-3.25" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2.5 12.5L9 15.75l6.5-3.25" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ── Live Practice Persona Orb SVG ───────────────────────────────────────── */

export function LivePracticeOrbSvg({
  active = false,
  size = 54,
}: {
  active?: boolean;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={active ? "la-orb-svg is-pulsing" : "la-orb-svg"}
    >
      <defs>
        <radialGradient id="laOrbGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="var(--accent-strong)" stopOpacity="0.95" />
          <stop offset="55%" stopColor="var(--accent)" stopOpacity="0.65" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.08" />
        </radialGradient>
        <linearGradient id="laOrbRing" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--accent-strong)" stopOpacity="0.85" />
          <stop offset="100%" stopColor="var(--green)" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="28" fill="url(#laOrbGrad)" opacity="0.28" />
      <circle cx="32" cy="32" r="21" fill="url(#laOrbGrad)" stroke="url(#laOrbRing)" strokeWidth="1.5" />
      <ellipse
        cx="32"
        cy="32"
        rx="25"
        ry="10"
        transform="rotate(-24 32 32)"
        stroke="var(--accent-strong)"
        strokeWidth="1.15"
        strokeOpacity="0.55"
      />
      <ellipse
        cx="32"
        cy="32"
        rx="25"
        ry="10"
        transform="rotate(28 32 32)"
        stroke="var(--text-primary)"
        strokeWidth="0.9"
        strokeOpacity="0.22"
      />
      <circle cx="26" cy="25" r="4" fill="#FFFFFF" fillOpacity="0.45" />
    </svg>
  );
}

/* ── Dashboard Bento: Dual Wave / Area SVG Chart ─────────────────────────── */

export interface MomentumPoint {
  label: string;
  dateKey: string;
  primary: number; // e.g., activity events
  secondary: number; // e.g., items updated
}

function buildSmoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export function MomentumWaveChart({ points }: { points: MomentumPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 440;
  const h = 152;
  const padL = 22;
  const padR = 12;
  const padT = 18;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxVal = Math.max(
    2,
    ...points.map((p) => Math.max(p.primary, p.secondary))
  );

  const primaryCoords = points.map((p, i) => ({
    x: padL + (points.length <= 1 ? plotW / 2 : (i / (points.length - 1)) * plotW),
    y: padT + plotH - (p.primary / maxVal) * plotH,
  }));

  const secondaryCoords = points.map((p, i) => ({
    x: padL + (points.length <= 1 ? plotW / 2 : (i / (points.length - 1)) * plotW),
    y: padT + plotH - (p.secondary / maxVal) * plotH,
  }));

  const primaryPath = buildSmoothPath(primaryCoords);
  const secondaryPath = buildSmoothPath(secondaryCoords);
  const areaPath =
    primaryCoords.length > 0
      ? `${primaryPath} L ${primaryCoords[primaryCoords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${primaryCoords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : "";

  const activeIdx = hoverIdx !== null ? hoverIdx : Math.max(0, points.length - 1);
  const activePoint = points[activeIdx];
  const activeCoord = primaryCoords[activeIdx];
  const activeSecCoord = secondaryCoords[activeIdx];

  const yTicks = [0, Math.ceil(maxVal / 2), maxVal];
  const labelStep = Math.max(1, Math.floor(points.length / 5));

  return (
    <div style={{ position: "relative", width: "100%" }}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}
        role="img"
        aria-label="Workspace activity momentum over time"
      >
        <defs>
          <linearGradient id="laMomentumFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines & Y ticks */}
        {yTicks.map((tick, idx) => {
          const y = padT + plotH - (tick / maxVal) * plotH;
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="2 4"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="9.5"
                fill="var(--text-muted)"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Area & curves */}
        {areaPath ? <path d={areaPath} fill="url(#laMomentumFill)" /> : null}
        {secondaryPath ? (
          <path
            d={secondaryPath}
            fill="none"
            stroke="var(--amber)"
            strokeWidth="1.75"
            strokeOpacity="0.85"
            strokeLinecap="round"
          />
        ) : null}
        {primaryPath ? (
          <path
            d={primaryPath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        ) : null}

        {/* Vertical dashed cursor & active points */}
        {activeCoord ? (
          <g>
            <line
              x1={activeCoord.x}
              y1={padT - 4}
              x2={activeCoord.x}
              y2={padT + plotH}
              stroke="var(--text-muted)"
              strokeDasharray="3 3"
              strokeOpacity="0.65"
            />
            {activeSecCoord ? (
              <circle
                cx={activeSecCoord.x}
                cy={activeSecCoord.y}
                r="3.2"
                fill="var(--bg-card)"
                stroke="var(--amber)"
                strokeWidth="2"
              />
            ) : null}
            <circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r="4"
              fill="var(--bg-card)"
              stroke="var(--accent)"
              strokeWidth="2.2"
            />
          </g>
        ) : null}

        {/* X labels */}
        {points.map((p, i) => {
          const show = i === 0 || i === points.length - 1 || i % labelStep === 0;
          if (!show) return null;
          return (
            <text
              key={p.dateKey}
              x={primaryCoords[i]?.x || 0}
              y={h - 5}
              textAnchor="middle"
              fontSize="9.5"
              fill="var(--text-muted)"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {p.label}
            </text>
          );
        })}

        {/* Hover hit targets */}
        {points.map((p, i) => {
          const sliceW = plotW / Math.max(1, points.length);
          const x = (primaryCoords[i]?.x || padL) - sliceW / 2;
          return (
            <rect
              key={p.dateKey}
              x={Math.max(padL, x)}
              y={padT}
              width={sliceW}
              height={plotH}
              fill="transparent"
              style={{ cursor: "crosshair" }}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          );
        })}
      </svg>

      {activePoint ? (
        <div className="la-chart-tooltip">
          <span style={{ color: "var(--text-muted)" }}>{activePoint.label}:</span>
          <span style={{ color: "var(--accent-strong)", fontWeight: 600 }}>
            {activePoint.primary} activity
          </span>
          <span style={{ color: "var(--amber)", fontWeight: 600 }}>
            {activePoint.secondary} updated
          </span>
        </div>
      ) : null}
    </div>
  );
}

/* ── Dashboard Bento: Rounded Bar Chart with Diagonal Hatch Tracks ──────── */

export interface VelocityBarItem {
  id: string;
  label: string;
  value: number; // 0..100
  href: string;
}

export function VelocityBarChart({ items }: { items: VelocityBarItem[] }) {
  const slots = items.slice(0, 6);
  const w = 320;
  const h = 152;
  const barW = 30;
  const trackTop = 10;
  const trackH = 112;
  const gap = slots.length > 1 ? (w - 24 - slots.length * barW) / (slots.length - 1) : 0;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{ width: "100%", height: "auto", display: "block" }}
      role="img"
      aria-label="Progress across active plans and studios"
    >
      <defs>
        <pattern
          id="laDiagonalHatch"
          width="6"
          height="6"
          patternTransform="rotate(45 0 0)"
          patternUnits="userSpaceOnUse"
        >
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--border-strong)" strokeWidth="1.4" />
        </pattern>
      </defs>

      {slots.map((item, idx) => {
        const x = 12 + idx * (barW + gap);
        const pct = Math.max(0, Math.min(100, item.value));
        const fillH = Math.max(pct > 0 ? 18 : 0, (pct / 100) * trackH);
        const fillY = trackTop + trackH - fillH;
        const isTop = pct >= 70;
        const shortLabel = item.label.length > 6 ? `${item.label.slice(0, 5)}…` : item.label;

        return (
          <g key={item.id}>
            {/* Hatched track */}
            <rect
              x={x}
              y={trackTop}
              width={barW}
              height={trackH}
              rx="8"
              fill="url(#laDiagonalHatch)"
              stroke="var(--border)"
              strokeWidth="1"
            />
            {/* Filled bar */}
            {fillH > 0 ? (
              <rect
                x={x}
                y={fillY}
                width={barW}
                height={fillH}
                rx="8"
                fill={isTop ? "var(--accent)" : "var(--amber)"}
                fillOpacity={isTop ? 0.9 : 0.85}
              />
            ) : null}
            {/* Value badge */}
            <text
              x={x + barW / 2}
              y={Math.max(trackTop + 14, fillY + 14)}
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="700"
              fill={fillH > 20 ? "#09090D" : "var(--text-primary)"}
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {pct}%
            </text>
            {/* Bottom label */}
            <text
              x={x + barW / 2}
              y={h - 6}
              textAnchor="middle"
              fontSize="9.5"
              fill="var(--text-muted)"
            >
              {shortLabel}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ── Dashboard Bento: Proportional Bubble Cluster SVG ───────────────────── */

export interface DistributionSlice {
  id: string;
  label: string;
  count: number;
  color: string;
  href: string;
}

export function DistributionBubbleChart({ slices }: { slices: DistributionSlice[] }) {
  const total = slices.reduce((sum, s) => sum + s.count, 0);
  const sorted = [...slices].sort((a, b) => b.count - a.count).slice(0, 3);

  const positions = [
    { cx: 88, cy: 102, rMax: 52 },
    { cx: 162, cy: 122, rMax: 40 },
    { cx: 132, cy: 52, rMax: 30 },
  ];

  return (
    <svg
      viewBox="0 0 220 172"
      style={{ width: "100%", maxWidth: 240, height: "auto", display: "block", margin: "0 auto" }}
      role="img"
      aria-label="Workspace item distribution"
    >
      {sorted.map((slice, idx) => {
        const pos = positions[idx] || positions[2];
        const pct = total > 0 ? Math.round((slice.count / total) * 100) : 0;
        const r = total > 0 ? Math.max(22, Math.min(pos.rMax, 22 + (pct / 100) * 34)) : pos.rMax - 6;

        return (
          <g key={slice.id}>
            <circle
              cx={pos.cx}
              cy={pos.cy}
              r={r}
              fill={slice.color}
              fillOpacity="0.88"
              stroke="var(--bg-card)"
              strokeWidth="2.5"
            />
            <text
              x={pos.cx}
              y={pos.cy - 1}
              textAnchor="middle"
              fontSize={r > 38 ? "15" : "12"}
              fontWeight="700"
              fill="#09090D"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {total > 0 ? `${pct}%` : "0"}
            </text>
            <text
              x={pos.cx}
              y={pos.cy + 12}
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="600"
              fill="#09090D"
              fillOpacity="0.82"
            >
              {slice.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ── Dashboard Bento: Workspace Topology SVG ────────────────────────────── */

export function WorkspaceTopologySvg({
  chats,
  plans,
  research,
  library,
}: {
  chats: number;
  plans: number;
  research: number;
  library: number;
}) {
  const nodes = [
    { x: 54, y: 42, label: "Chats", val: chats, color: "var(--accent)" },
    { x: 176, y: 38, label: "Plans", val: plans, color: "var(--amber)" },
    { x: 54, y: 118, label: "Research", val: research, color: "var(--green)" },
    { x: 176, y: 122, label: "Library", val: library, color: "var(--text-secondary)" },
  ];

  return (
    <svg
      viewBox="0 0 230 160"
      style={{ width: "100%", height: "auto", display: "block" }}
      role="img"
      aria-label="Connected workspace nodes"
    >
      {/* Subtle dot grid */}
      {[28, 60, 92, 124].map((y) =>
        [24, 62, 100, 138, 176, 208].map((x) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="1" fill="var(--border-strong)" />
        ))
      )}

      {/* Connecting lines to center hub */}
      {nodes.map((n) => (
        <line
          key={n.label}
          x1="115"
          y1="80"
          x2={n.x}
          y2={n.y}
          stroke="var(--border-strong)"
          strokeWidth="1.3"
          strokeDasharray="3 3"
        />
      ))}

      {/* Center hub */}
      <circle cx="115" cy="80" r="22" fill="var(--bg-elevated)" stroke="var(--accent)" strokeWidth="1.6" />
      <text
        x="115"
        y="78"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="700"
        fill="var(--text-primary)"
      >
        CORE
      </text>
      <text
        x="115"
        y="89"
        textAnchor="middle"
        fontSize="8"
        fill="var(--accent-strong)"
        style={{ fontFamily: "var(--font-mono)" }}
      >
        {chats + plans + research + library}
      </text>

      {/* Outer nodes */}
      {nodes.map((n) => (
        <g key={n.label}>
          <rect
            x={n.x - 32}
            y={n.y - 16}
            width="64"
            height="32"
            rx="9"
            fill="var(--bg-card)"
            stroke="var(--border-strong)"
            strokeWidth="1.2"
          />
          <circle cx={n.x - 19} cy={n.y} r="3.5" fill={n.color} />
          <text x={n.x - 11} y={n.y - 2} fontSize="8.5" fontWeight="600" fill="var(--text-primary)">
            {n.label}
          </text>
          <text
            x={n.x - 11}
            y={n.y + 8}
            fontSize="8"
            fill="var(--text-muted)"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {n.val} items
          </text>
        </g>
      ))}
    </svg>
  );
}

/* ── Topbar Action SVG Icons ──────────────────────────────────────────────── */

export function IconLivePractice({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2 8h2l1.5-3.5L8 12l2-5.5L11.5 8H14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconStudy({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2.25 4.25A1.5 1.5 0 013.75 2.75H7.5v10.5H3.75a1.5 1.5 0 00-1.5 1.5V4.25z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M13.75 4.25a1.5 1.5 0 00-1.5-1.5H8.5v10.5h3.75a1.5 1.5 0 011.5 1.5V4.25z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

export function IconCompass({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.4" />
      <path d="M10.4 5.6L9 9l-3.4 1.4L7 7l3.4-1.4z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
    </svg>
  );
}

export function IconPortfolio({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2.25" y="4.75" width="11.5" height="8.5" rx="1.75" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5.75 4.75V3.5A1.25 1.25 0 017 2.25h2a1.25 1.25 0 011.25 1.25v1.25" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function IconCode({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M5.5 4.75L2.25 8l3.25 3.25M10.5 4.75L13.75 8l-3.25 3.25M9 3.5l-2 9" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconDigest({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 2l1.35 3.65L13 7l-3.65 1.35L8 12l-1.35-3.65L3 7l3.65-1.35L8 2z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M12.5 11.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4z" fill="currentColor" />
    </svg>
  );
}

export function IconUpload({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 10.5V2.75M5 5.5L8 2.5l3 3" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2.5 10.75v1.5a1.5 1.5 0 001.5 1.5h8a1.5 1.5 0 001.5-1.5v-1.5" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
    </svg>
  );
}

export function IconNotePlus({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.25 2.75h6.5l3 3v7.5a1 1 0 01-1 1h-8.5a1 1 0 01-1-1v-9.5a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M8 7v4M6 9h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function IconMemory({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 2.5v1.5M8 12v1.5M2.5 8H4M12 8h1.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
