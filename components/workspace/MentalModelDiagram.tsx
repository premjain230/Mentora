"use client";

import React, { useMemo, useState } from "react";
import type { MentalModelDiagramEdge, MentalModelDiagramNode } from "@/lib/workspace/types";

const CATEGORY_COLORS: Record<string, string> = {
  core: "#06b6d4",
  input: "#2563eb",
  process: "#0284c7",
  output: "#10b981",
  risk: "#f59e0b",
  external: "#8b5cf6",
};

export function MentalModelDiagram({
  title,
  type,
  nodes,
  edges,
  affectedNodeIds = [],
}: {
  title: string;
  type: string;
  nodes: MentalModelDiagramNode[];
  edges: MentalModelDiagramEdge[];
  affectedNodeIds?: string[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(nodes[0]?.id || null);

  const affectedSet = useMemo(() => new Set(affectedNodeIds), [affectedNodeIds]);

  const layout = useMemo(() => {
    const layers = new Map<number, MentalModelDiagramNode[]>();
    nodes.forEach((n, idx) => {
      const layer = typeof n.layer === "number" ? n.layer : idx % 3;
      if (!layers.has(layer)) layers.set(layer, []);
      layers.get(layer)!.push(n);
    });

    const sortedLayers = Array.from(layers.keys()).sort((a, b) => a - b);
    const colWidth = 220;
    const rowHeight = 104;
    const padX = 24;
    const padY = 24;

    const positions = new Map<string, { x: number; y: number }>();
    let maxRows = 1;

    sortedLayers.forEach((layerKey, colIdx) => {
      const group = layers.get(layerKey) || [];
      maxRows = Math.max(maxRows, group.length);
      group.forEach((node, rowIdx) => {
        positions.set(node.id, {
          x: padX + colIdx * colWidth,
          y: padY + rowIdx * rowHeight,
        });
      });
    });

    const width = Math.max(560, sortedLayers.length * colWidth + padX * 2);
    const height = Math.max(240, maxRows * rowHeight + padY * 2);

    return { positions, width, height };
  }, [nodes]);

  const selectedNode = nodes.find((n) => n.id === selectedId) || nodes[0] || null;
  const nodeW = 168;
  const nodeH = 66;

  if (!nodes.length) {
    return (
      <div className="ws-panel" style={{ padding: 20, fontSize: 13, color: "var(--text-secondary)" }}>
        No structured diagram nodes were generated for this material.
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <div>
          <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text-primary)" }}>{title}</span>
          <span
            style={{
              marginLeft: 8,
              fontSize: 11,
              padding: "2px 8px",
              borderRadius: 999,
              border: "1px solid var(--border)",
              color: "var(--text-secondary)",
              textTransform: "uppercase",
            }}
          >
            {type.replace("_", " ")}
          </span>
        </div>
        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
          Tap any node to inspect · Swipe diagram ↔ on small screens
        </span>
      </div>

      <div className="la-diagram-canvas">
        <svg
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          role="img"
          aria-label={title}
          style={{ display: "block", minWidth: layout.width }}
        >
          <defs>
            <marker
              id="la-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0,1 L7,4 L0,7 Z" fill="#06b6d4" opacity="0.85" />
            </marker>
          </defs>

          {edges.map((edge, i) => {
            const p1 = layout.positions.get(edge.from);
            const p2 = layout.positions.get(edge.to);
            if (!p1 || !p2) return null;

            const x1 = p1.x + nodeW;
            const y1 = p1.y + nodeH / 2;
            const x2 = p2.x;
            const y2 = p2.y + nodeH / 2;
            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2 - 8;
            const d =
              x2 >= x1
                ? `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`
                : `M ${p1.x + nodeW / 2} ${p1.y + nodeH} Q ${(p1.x + p2.x + nodeW) / 2} ${
                    Math.max(p1.y, p2.y) + nodeH + 34
                  } ${p2.x + nodeW / 2} ${p2.y + nodeH}`;

            const highlighted =
              selectedId === edge.from ||
              selectedId === edge.to ||
              affectedSet.has(edge.from) ||
              affectedSet.has(edge.to);

            return (
              <g key={`${edge.from}-${edge.to}-${i}`}>
                <path
                  d={d}
                  fill="none"
                  stroke={highlighted ? "#06b6d4" : "currentColor"}
                  strokeOpacity={highlighted ? 0.9 : 0.25}
                  strokeWidth={highlighted ? 2 : 1.3}
                  markerEnd="url(#la-arrow)"
                />
                {edge.label ? (
                  <text
                    x={x2 >= x1 ? midX : (p1.x + p2.x + nodeW) / 2}
                    y={x2 >= x1 ? midY : Math.max(p1.y, p2.y) + nodeH + 28}
                    textAnchor="middle"
                    fontSize="10.5"
                    fill="currentColor"
                    opacity={highlighted ? 0.9 : 0.55}
                  >
                    {edge.label.slice(0, 24)}
                  </text>
                ) : null}
              </g>
            );
          })}

          {nodes.map((node) => {
            const pos = layout.positions.get(node.id);
            if (!pos) return null;
            const isSelected = selectedNode?.id === node.id;
            const isAffected = affectedSet.has(node.id);
            const accent = isAffected
              ? "#f59e0b"
              : CATEGORY_COLORS[node.category] || "#06b6d4";

            return (
              <g
                key={node.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                onClick={() => setSelectedId(node.id)}
                style={{ cursor: "pointer" }}
              >
                <rect
                  width={nodeW}
                  height={nodeH}
                  rx={10}
                  fill="var(--bg-elevated)"
                  stroke={isSelected || isAffected ? accent : "var(--border)"}
                  strokeWidth={isSelected || isAffected ? 2 : 1}
                />
                <rect width={4} height={nodeH - 16} x={6} y={8} rx={2} fill={accent} />
                <text
                  x={18}
                  y={25}
                  fontSize="10"
                  fontWeight="600"
                  fill={accent}
                  style={{ textTransform: "uppercase" }}
                >
                  {node.category}
                </text>
                <text
                  x={18}
                  y={45}
                  fontSize="12.5"
                  fontWeight="600"
                  fill="var(--text-primary)"
                >
                  {node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {selectedNode ? (
        <div
          className="ws-panel"
          style={{
            padding: "12px 16px",
            display: "flex",
            flexDirection: "column",
            gap: 4,
            borderColor: affectedSet.has(selectedNode.id) ? "rgba(245, 158, 11, 0.5)" : undefined,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 13.5, color: "var(--text-primary)" }}>{selectedNode.label}</strong>
            <span style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase" }}>
              {selectedNode.category}
            </span>
            {affectedSet.has(selectedNode.id) ? (
              <span style={{ fontSize: 11, color: "#f59e0b", fontWeight: 600 }}>
                Impacted by What-If
              </span>
            ) : null}
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>
            {selectedNode.description || "Core component in this mental model."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
