"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  NODE_HEADER_SWATCHES,
  NODE_TYPE_META,
  makeNbId,
  type CanvasGridStyle,
  type NotebookEdge,
  type NotebookEdgeStyle,
  type NotebookNode,
  type NotebookNodeShape,
  type NotebookNodeType,
} from "./types";

const DEFAULT_W = 192;
const DEFAULT_H = 88;
const DIAMOND_SIZE = 132;

function getNodeBox(n: NotebookNode) {
  const shape = n.shape || NODE_TYPE_META[n.type]?.defaultShape || "card";
  const w = n.width || (shape === "diamond" ? DIAMOND_SIZE : shape === "rounded" ? 168 : DEFAULT_W);
  const h = n.height || (shape === "diamond" ? DIAMOND_SIZE : shape === "rounded" ? 50 : DEFAULT_H);
  return { w, h, cx: n.x + w / 2, cy: n.y + h / 2, shape };
}

function buildConnectorPath(
  from: NotebookNode,
  to: NotebookNode,
  style: NotebookEdgeStyle = "solid"
): { d: string; mx: number; my: number } {
  const a = getNodeBox(from);
  const b = getNodeBox(to);
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;

  let x1 = a.cx;
  let y1 = a.cy;
  let x2 = b.cx;
  let y2 = b.cy;

  if (Math.abs(dy) >= Math.abs(dx) * 0.65) {
    // Vertical flow
    if (dy >= 0) {
      y1 = from.y + a.h;
      y2 = to.y;
    } else {
      y1 = from.y;
      y2 = to.y + b.h;
    }
    const midY = (y1 + y2) / 2;
    if (style === "stepped") {
      return {
        d: `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`,
        mx: (x1 + x2) / 2,
        my: midY,
      };
    }
    const cOffset = Math.max(36, Math.abs(y2 - y1) * 0.45) * (dy >= 0 ? 1 : -1);
    return {
      d: `M ${x1} ${y1} C ${x1} ${y1 + cOffset}, ${x2} ${y2 - cOffset}, ${x2} ${y2}`,
      mx: (x1 + x2) / 2,
      my: midY,
    };
  }

  // Horizontal flow
  if (dx >= 0) {
    x1 = from.x + a.w;
    x2 = to.x;
  } else {
    x1 = from.x;
    x2 = to.x + b.w;
  }
  const midX = (x1 + x2) / 2;
  if (style === "stepped") {
    return {
      d: `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`,
      mx: midX,
      my: (y1 + y2) / 2,
    };
  }
  const cOffset = Math.max(36, Math.abs(x2 - x1) * 0.45) * (dx >= 0 ? 1 : -1);
  return {
    d: `M ${x1} ${y1} C ${x1 + cOffset} ${y1}, ${x2 - cOffset} ${y2}, ${x2} ${y2}`,
    mx: midX,
    my: (y1 + y2) / 2,
  };
}

export function NotebookCanvas({
  nodes,
  edges,
  viewport,
  selectedNodeId,
  onSelectNode,
  onChangeNodes,
  onChangeEdges,
  onChangeViewport,
  onCommitHistory,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onAskAiForNode,
  onExportSvg,
}: {
  nodes: NotebookNode[];
  edges: NotebookEdge[];
  viewport: { x: number; y: number; zoom: number };
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
  onChangeNodes: (next: NotebookNode[]) => void;
  onChangeEdges: (next: NotebookEdge[]) => void;
  onChangeViewport: (next: { x: number; y: number; zoom: number }) => void;
  onCommitHistory: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onAskAiForNode: (node: NotebookNode) => void;
  onExportSvg: () => void;
}) {
  const [tool, setTool] = useState<"select" | "pan" | "connect">("select");
  const [gridStyle, setGridStyle] = useState<CanvasGridStyle>("dots");
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);

  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    kind: "node" | "resize" | "pan";
    nodeId?: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) || null,
    [edges, selectedEdgeId]
  );

  const spawnNode = (type: NotebookNodeType, shape?: NotebookNodeShape) => {
    onCommitHistory();
    const meta = NODE_TYPE_META[type];
    const idx = nodes.length;
    const baseOffsetX = Math.round(-viewport.x / viewport.zoom + 120 + (idx % 3) * 225);
    const baseOffsetY = Math.round(-viewport.y / viewport.zoom + 90 + Math.floor(idx / 3) * 126);
    const newNode: NotebookNode = {
      id: makeNbId("nd"),
      type,
      shape: shape || meta.defaultShape,
      label: type === "decision" ? "Condition?" : `New ${meta.label}`,
      detail: type === "note" ? "Jot a quick thought or link…" : "Double-click to edit details.",
      x: baseOffsetX,
      y: baseOffsetY,
      color: meta.headerColor,
    };
    onChangeNodes([...nodes, newNode]);
    onSelectNode(newNode.id);
    setSelectedEdgeId(null);
    setTool("select");
  };

  const autoLayout = () => {
    if (nodes.length === 0) return;
    onCommitHistory();
    const inDeg = new Map<string, number>();
    const children = new Map<string, string[]>();
    nodes.forEach((n) => {
      inDeg.set(n.id, 0);
      children.set(n.id, []);
    });
    edges.forEach((e) => {
      if (inDeg.has(e.to) && children.has(e.from)) {
        inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1);
        children.get(e.from)!.push(e.to);
      }
    });

    const levels = new Map<string, number>();
    const queue = nodes.filter((n) => (inDeg.get(n.id) || 0) === 0).map((n) => n.id);
    if (queue.length === 0) queue.push(nodes[0].id);
    queue.forEach((id) => levels.set(id, 0));

    let head = 0;
    while (head < queue.length) {
      const id = queue[head++];
      const lvl = levels.get(id) || 0;
      for (const next of children.get(id) || []) {
        const nextLvl = lvl + 1;
        if (!levels.has(next) || (levels.get(next) || 0) < nextLvl) {
          levels.set(next, nextLvl);
          if (queue.length < nodes.length * 3) queue.push(next);
        }
      }
    }

    const byLevel = new Map<number, NotebookNode[]>();
    nodes.forEach((n) => {
      const l = levels.has(n.id) ? levels.get(n.id)! : 0;
      if (!byLevel.has(l)) byLevel.set(l, []);
      byLevel.get(l)!.push(n);
    });

    const laid = new Map<string, { x: number; y: number }>();
    const maxRowCount = Math.max(...Array.from(byLevel.values()).map((arr) => arr.length), 1);
    const totalW = maxRowCount * 232;

    Array.from(byLevel.keys())
      .sort((a, b) => a - b)
      .forEach((lvl) => {
        const row = byLevel.get(lvl)!;
        const rowW = row.length * 232;
        const startX = Math.max(40, Math.round((totalW - rowW) / 2 + 40));
        row.forEach((node, i) => {
          laid.set(node.id, { x: startX + i * 232, y: 48 + lvl * 148 });
        });
      });

    onChangeNodes(
      nodes.map((n) => {
        const pos = laid.get(n.id);
        return pos ? { ...n, x: pos.x, y: pos.y } : n;
      })
    );
    onChangeViewport({ x: 24, y: 16, zoom: 0.95 });
  };

  const updateNode = (id: string, patch: Partial<NotebookNode>) => {
    onChangeNodes(nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  };

  const duplicateSelected = () => {
    if (!selectedNode) return;
    onCommitHistory();
    const copy: NotebookNode = {
      ...selectedNode,
      id: makeNbId("nd"),
      x: selectedNode.x + 28,
      y: selectedNode.y + 28,
      label: `${selectedNode.label} (Copy)`,
    };
    onChangeNodes([...nodes, copy]);
    onSelectNode(copy.id);
  };

  const deleteSelected = () => {
    if (selectedNodeId) {
      onCommitHistory();
      onChangeNodes(nodes.filter((n) => n.id !== selectedNodeId));
      onChangeEdges(edges.filter((e) => e.from !== selectedNodeId && e.to !== selectedNodeId));
      onSelectNode(null);
      setConnectFromId(null);
      return;
    }
    if (selectedEdgeId) {
      onCommitHistory();
      onChangeEdges(edges.filter((e) => e.id !== selectedEdgeId));
      setSelectedEdgeId(null);
    }
  };

  const finishConnect = (targetId: string) => {
    if (!connectFromId || connectFromId === targetId) {
      setConnectFromId(null);
      return;
    }
    if (!edges.some((e) => e.from === connectFromId && e.to === targetId)) {
      onCommitHistory();
      onChangeEdges([
        ...edges,
        { id: makeNbId("ed"), from: connectFromId, to: targetId, label: "", style: "solid" },
      ]);
    }
    setConnectFromId(null);
    setTool("select");
  };

  const onCanvasPointerDown = (e: React.PointerEvent) => {
    const isBg = e.target === e.currentTarget || Boolean((e.target as HTMLElement).dataset?.canvasBg);
    if (!isBg && tool !== "pan") return;
    onSelectNode(null);
    setSelectedEdgeId(null);
    setEditingNodeId(null);
    if (connectFromId) setConnectFromId(null);
    dragRef.current = {
      kind: "pan",
      startX: e.clientX,
      startY: e.clientY,
      origX: viewport.x,
      origY: viewport.y,
      moved: false,
    };
  };

  const onNodePointerDown = (e: React.PointerEvent, node: NotebookNode) => {
    if (tool === "pan") return;
    e.stopPropagation();
    if (tool === "connect" || connectFromId) {
      if (!connectFromId) {
        setConnectFromId(node.id);
      } else {
        finishConnect(node.id);
      }
      return;
    }
    if (editingNodeId === node.id) return;
    onSelectNode(node.id);
    setSelectedEdgeId(null);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = {
      kind: "node",
      nodeId: node.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: node.x,
      origY: node.y,
      moved: false,
    };
  };

  const onResizePointerDown = (e: React.PointerEvent, node: NotebookNode) => {
    e.stopPropagation();
    e.preventDefault();
    const box = getNodeBox(node);
    onSelectNode(node.id);
    dragRef.current = {
      kind: "resize",
      nodeId: node.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: box.w,
      origY: box.h,
      moved: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const rawDx = e.clientX - drag.startX;
    const rawDy = e.clientY - drag.startY;
    if (Math.abs(rawDx) > 3 || Math.abs(rawDy) > 3) drag.moved = true;

    if (drag.kind === "pan") {
      onChangeViewport({
        ...viewport,
        x: Math.round(drag.origX + rawDx),
        y: Math.round(drag.origY + rawDy),
      });
    } else if (drag.kind === "node" && drag.nodeId) {
      const dx = rawDx / viewport.zoom;
      const dy = rawDy / viewport.zoom;
      onChangeNodes(
        nodes.map((n) =>
          n.id === drag.nodeId
            ? {
                ...n,
                x: Math.max(-1800, Math.min(2200, Math.round(drag.origX + dx))),
                y: Math.max(-1400, Math.min(1800, Math.round(drag.origY + dy))),
              }
            : n
        )
      );
    } else if (drag.kind === "resize" && drag.nodeId) {
      const dx = rawDx / viewport.zoom;
      const dy = rawDy / viewport.zoom;
      onChangeNodes(
        nodes.map((n) =>
          n.id === drag.nodeId
            ? {
                ...n,
                width: Math.max(120, Math.min(480, Math.round(drag.origX + dx))),
                height: Math.max(52, Math.min(340, Math.round(drag.origY + dy))),
              }
            : n
        )
      );
    }
  };

  const onPointerUp = () => {
    if (dragRef.current?.moved && dragRef.current.kind !== "pan") {
      onCommitHistory();
    }
    dragRef.current = null;
  };

  const onWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    const nextZoom = Math.max(0.45, Math.min(2.0, Number((viewport.zoom + delta).toFixed(2))));
    onChangeViewport({ ...viewport, zoom: nextZoom });
  };

  const cycleGrid = () => {
    setGridStyle((g) => (g === "dots" ? "grid" : g === "grid" ? "plain" : "dots"));
  };

  return (
    <div className="nbs-canvas-wrap">
      {connectFromId ? (
        <div
          style={{
            position: "absolute",
            top: 12,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 24,
            padding: "6px 14px",
            borderRadius: 999,
            background: "var(--bg-elevated)",
            border: "1px solid #10B981",
            color: "var(--text-primary)",
            fontSize: 12,
            display: "flex",
            alignItems: "center",
            gap: 10,
            boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
          }}
        >
          <span>Click any target node to connect</span>
          <button
            type="button"
            className="nbs-tool-btn"
            onClick={() => {
              setConnectFromId(null);
              setTool("select");
            }}
          >
            Cancel
          </button>
        </div>
      ) : null}

      <div
        ref={surfaceRef}
        data-canvas-bg="1"
        className={`nbs-canvas-surface nbs-canvas-${gridStyle} ${tool === "connect" ? "is-tool-connect" : ""}`}
        onPointerDown={onCanvasPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onWheel={onWheel}
      >
        <div
          data-canvas-bg="1"
          style={{
            position: "absolute",
            inset: 0,
            transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            transformOrigin: "0 0",
          }}
        >
          {/* SVG Connectors */}
          <svg
            width="2800"
            height="1800"
            style={{ position: "absolute", top: 0, left: 0, overflow: "visible", pointerEvents: "none" }}
          >
            <defs>
              <marker id="nbs-arrow" markerWidth="9" markerHeight="9" refX="7.5" refY="4.5" orient="auto">
                <path d="M0,0.8 L8,4.5 L0,8.2 Z" fill="var(--nb-edge)" />
              </marker>
              <marker id="nbs-arrow-active" markerWidth="9" markerHeight="9" refX="7.5" refY="4.5" orient="auto">
                <path d="M0,0.8 L8,4.5 L0,8.2 Z" fill="#3B82F6" />
              </marker>
            </defs>
            {edges.map((edge) => {
              const from = nodes.find((n) => n.id === edge.from);
              const to = nodes.find((n) => n.id === edge.to);
              if (!from || !to) return null;
              const { d, mx, my } = buildConnectorPath(from, to, edge.style || "solid");
              const isSelected = edge.id === selectedEdgeId;
              return (
                <g key={edge.id} style={{ pointerEvents: "auto", cursor: "pointer" }} onClick={(e) => {
                  e.stopPropagation();
                  setSelectedEdgeId(edge.id);
                  onSelectNode(null);
                }}>
                  <path d={d} fill="none" stroke="transparent" strokeWidth="14" />
                  <path
                    d={d}
                    fill="none"
                    stroke={isSelected ? "#3B82F6" : "var(--nb-edge)"}
                    strokeWidth={isSelected ? 2.4 : 1.75}
                    strokeDasharray={edge.style === "dashed" ? "6 5" : undefined}
                    markerEnd={isSelected ? "url(#nbs-arrow-active)" : "url(#nbs-arrow)"}
                  />
                  {edge.label ? (
                    <g>
                      <rect
                        x={mx - Math.max(24, edge.label.length * 3.6 + 10)}
                        y={my - 11}
                        width={Math.max(48, edge.label.length * 7.2 + 20)}
                        height={20}
                        rx={6}
                        fill="var(--bg-card)"
                        stroke={isSelected ? "#3B82F6" : "var(--border-strong)"}
                        strokeWidth="1"
                      />
                      <text
                        x={mx}
                        y={my + 3}
                        fontSize="11"
                        fontWeight="500"
                        fill="var(--text-secondary)"
                        textAnchor="middle"
                      >
                        {edge.label}
                      </text>
                    </g>
                  ) : null}
                </g>
              );
            })}
          </svg>

          {/* Canvas Nodes */}
          {nodes.map((node) => {
            const meta = NODE_TYPE_META[node.type] || NODE_TYPE_META.concept;
            const { w, h, shape } = getNodeBox(node);
            const isSelected = node.id === selectedNodeId;
            const isConnectSrc = node.id === connectFromId;
            const headerBg = node.color || meta.headerColor;
            const isEditing = editingNodeId === node.id;

            if (shape === "diamond") {
              return (
                <div
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  onPointerDown={(e) => onNodePointerDown(e, node)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingNodeId(node.id);
                  }}
                  className={`nbs-node shape-diamond-wrap ${isSelected ? "is-selected" : ""} ${isConnectSrc ? "is-connect-src" : ""}`}
                  style={{ left: node.x, top: node.y, width: w, height: h }}
                >
                  <div className="nbs-diamond-poly" style={{ borderColor: headerBg }} />
                  <div className="nbs-diamond-content">
                    {isEditing ? (
                      <input
                        autoFocus
                        value={node.label}
                        onChange={(e) => updateNode(node.id, { label: e.target.value })}
                        onBlur={() => setEditingNodeId(null)}
                        onKeyDown={(e) => { if (e.key === "Enter") setEditingNodeId(null); }}
                        style={{
                          width: "100%",
                          textAlign: "center",
                          background: "transparent",
                          border: "none",
                          outline: "none",
                          color: "var(--text-primary)",
                          fontWeight: 700,
                          fontSize: 12,
                        }}
                      />
                    ) : (
                      node.label
                    )}
                  </div>
                  <div className="nbs-node-port nbs-port-top" onPointerDown={(e) => { e.stopPropagation(); setConnectFromId(node.id); }} />
                  <div className="nbs-node-port nbs-port-right" onPointerDown={(e) => { e.stopPropagation(); setConnectFromId(node.id); }} />
                  <div className="nbs-node-port nbs-port-bottom" onPointerDown={(e) => { e.stopPropagation(); setConnectFromId(node.id); }} />
                  <div className="nbs-node-port nbs-port-left" onPointerDown={(e) => { e.stopPropagation(); setConnectFromId(node.id); }} />
                </div>
              );
            }

            if (shape === "note") {
              return (
                <div
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  onPointerDown={(e) => onNodePointerDown(e, node)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingNodeId(node.id);
                  }}
                  className={`nbs-node shape-note ${isSelected ? "is-selected" : ""} ${isConnectSrc ? "is-connect-src" : ""}`}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: w,
                    minHeight: h,
                    background: node.color || "#FEF3C7",
                    padding: "10px 12px",
                  }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "#1C1917", marginBottom: 4 }}>
                    {node.label}
                  </div>
                  {node.detail ? (
                    <div className="nbs-node-body" style={{ padding: 0, color: "#44403C" }}>
                      {node.detail}
                    </div>
                  ) : null}
                  <div className="nbs-node-port nbs-port-right" onPointerDown={(e) => { e.stopPropagation(); setConnectFromId(node.id); }} />
                  <div className="nbs-node-port nbs-port-bottom" onPointerDown={(e) => { e.stopPropagation(); setConnectFromId(node.id); }} />
                  {isSelected ? (
                    <div className="nbs-resize-handle" onPointerDown={(e) => onResizePointerDown(e, node)} />
                  ) : null}
                </div>
              );
            }

            return (
              <div
                key={node.id}
                role="button"
                tabIndex={0}
                onPointerDown={(e) => onNodePointerDown(e, node)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingNodeId(node.id);
                }}
                className={`nbs-node shape-${shape} ${isSelected ? "is-selected" : ""} ${isConnectSrc ? "is-connect-src" : ""}`}
                style={{ left: node.x, top: node.y, width: w, minHeight: h }}
              >
                <div className="nbs-node-header is-dark-text" style={{ background: headerBg }}>
                  {isEditing ? (
                    <input
                      autoFocus
                      value={node.label}
                      onChange={(e) => updateNode(node.id, { label: e.target.value })}
                      onBlur={() => setEditingNodeId(null)}
                      onKeyDown={(e) => { if (e.key === "Enter") setEditingNodeId(null); }}
                      style={{
                        width: "100%",
                        background: "rgba(255,255,255,0.45)",
                        border: "none",
                        borderRadius: 4,
                        padding: "1px 4px",
                        outline: "none",
                        color: "#111318",
                        fontWeight: 700,
                        fontSize: 12.5,
                      }}
                    />
                  ) : (
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {node.label}
                    </span>
                  )}
                  {shape !== "rounded" ? <span className="nbs-node-type-pill">{meta.short}</span> : null}
                </div>
                {shape !== "rounded" && (node.detail || shape === "code") ? (
                  <div
                    className="nbs-node-body"
                    style={shape === "code" ? { fontFamily: "var(--font-mono)", fontSize: 11 } : undefined}
                  >
                    {node.detail}
                  </div>
                ) : null}

                {/* Connection Ports */}
                <div className="nbs-node-port nbs-port-top" title="Connect" onPointerDown={(e) => { e.stopPropagation(); setConnectFromId(node.id); }} />
                <div className="nbs-node-port nbs-port-right" title="Connect" onPointerDown={(e) => { e.stopPropagation(); setConnectFromId(node.id); }} />
                <div className="nbs-node-port nbs-port-bottom" title="Connect" onPointerDown={(e) => { e.stopPropagation(); setConnectFromId(node.id); }} />
                <div className="nbs-node-port nbs-port-left" title="Connect" onPointerDown={(e) => { e.stopPropagation(); setConnectFromId(node.id); }} />
                {isSelected && shape !== "rounded" ? (
                  <div className="nbs-resize-handle" title="Resize node" onPointerDown={(e) => onResizePointerDown(e, node)} />
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Empty Canvas Guidance */}
        {nodes.length === 0 ? (
          <div
            data-canvas-bg="1"
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              pointerEvents: "none",
            }}
          >
            <div style={{ textAlign: "center", padding: 24, maxWidth: 340 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                Your visual thinking canvas
              </div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.5 }}>
                Use the dock below to add concepts, decisions, sticky notes, or ask Notebook AI to generate an editable flowchart.
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Floating Inspector for Selected Node */}
      {selectedNode ? (
        <div className="nbs-inspector" role="region" aria-label="Node properties">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--text-muted)" }}>
              Node Inspector
            </span>
            <button type="button" className="nbs-icon-btn" style={{ width: 22, height: 22 }} onClick={() => onSelectNode(null)} aria-label="Close inspector">
              ×
            </button>
          </div>
          <input
            className="nbs-concept-input"
            value={selectedNode.label}
            onChange={(e) => updateNode(selectedNode.id, { label: e.target.value })}
            placeholder="Title"
          />
          <textarea
            className="nbs-concept-textarea"
            value={selectedNode.detail}
            onChange={(e) => updateNode(selectedNode.id, { detail: e.target.value })}
            placeholder="Explanation, code snippet, or note…"
            rows={2}
          />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <select
              className="nbs-concept-input"
              value={selectedNode.type}
              onChange={(e) => updateNode(selectedNode.id, { type: e.target.value as NotebookNodeType })}
              aria-label="Node type"
            >
              {(Object.keys(NODE_TYPE_META) as NotebookNodeType[]).map((t) => (
                <option key={t} value={t}>{NODE_TYPE_META[t].label}</option>
              ))}
            </select>
            <select
              className="nbs-concept-input"
              value={selectedNode.shape || NODE_TYPE_META[selectedNode.type]?.defaultShape || "card"}
              onChange={(e) => updateNode(selectedNode.id, { shape: e.target.value as NotebookNodeShape })}
              aria-label="Node shape"
            >
              <option value="card">Header Card</option>
              <option value="rounded">Pill / Start</option>
              <option value="diamond">Diamond</option>
              <option value="note">Sticky Note</option>
              <option value="code">Code Card</option>
            </select>
          </div>
          <div className="nbs-swatch-row">
            {NODE_HEADER_SWATCHES.map((sw) => (
              <button
                key={sw.color}
                type="button"
                className={`nbs-swatch ${selectedNode.color === sw.color ? "is-active" : ""}`}
                style={{ background: sw.color }}
                title={sw.label}
                aria-label={`Set color ${sw.label}`}
                onClick={() => updateNode(selectedNode.id, { color: sw.color })}
              />
            ))}
          </div>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", paddingTop: 2 }}>
            <button type="button" className="ws-btn ws-btn-sm" onClick={() => setConnectFromId(selectedNode.id)}>
              Connect →
            </button>
            <button type="button" className="ws-btn ws-btn-sm" onClick={() => onAskAiForNode(selectedNode)}>
              Ask AI
            </button>
            <button type="button" className="ws-btn ws-btn-sm" onClick={duplicateSelected}>
              Copy
            </button>
            <button type="button" className="ws-btn ws-btn-sm ws-btn-danger" onClick={deleteSelected}>
              Delete
            </button>
          </div>
        </div>
      ) : null}

      {/* Floating Inspector for Selected Edge */}
      {selectedEdge ? (
        <div className="nbs-inspector" role="region" aria-label="Connection properties">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--text-muted)" }}>
              Connection
            </span>
            <button type="button" className="nbs-icon-btn" style={{ width: 22, height: 22 }} onClick={() => setSelectedEdgeId(null)}>×</button>
          </div>
          <input
            className="nbs-concept-input"
            value={selectedEdge.label || ""}
            onChange={(e) => onChangeEdges(edges.map((ed) => (ed.id === selectedEdge.id ? { ...ed, label: e.target.value } : ed)))}
            placeholder="Label (e.g. Yes, leads to)"
          />
          <select
            className="nbs-concept-input"
            value={selectedEdge.style || "solid"}
            onChange={(e) => onChangeEdges(edges.map((ed) => (ed.id === selectedEdge.id ? { ...ed, style: e.target.value as NotebookEdgeStyle } : ed)))}
          >
            <option value="solid">Smooth Solid</option>
            <option value="dashed">Smooth Dashed</option>
            <option value="stepped">Stepped Orthogonal</option>
          </select>
          <button type="button" className="ws-btn ws-btn-sm ws-btn-danger" onClick={deleteSelected}>
            Remove Connection
          </button>
        </div>
      ) : null}

      {/* Bottom-Left Zoom & Grid Pill */}
      <div className="nbs-zoom-pill" aria-label="Canvas zoom and grid controls">
        <button
          type="button"
          className="nbs-tool-btn"
          style={{ width: 26, padding: 0 }}
          aria-label="Zoom out"
          onClick={() => onChangeViewport({ ...viewport, zoom: Math.max(0.45, Number((viewport.zoom - 0.1).toFixed(2))) })}
        >
          −
        </button>
        <button
          type="button"
          className="nbs-tool-btn"
          style={{ minWidth: 44, padding: "0 4px", fontSize: 11.5 }}
          title="Reset zoom and pan"
          onClick={() => onChangeViewport({ x: 0, y: 0, zoom: 1 })}
        >
          {Math.round(viewport.zoom * 100)}%
        </button>
        <button
          type="button"
          className="nbs-tool-btn"
          style={{ width: 26, padding: 0 }}
          aria-label="Zoom in"
          onClick={() => onChangeViewport({ ...viewport, zoom: Math.min(2.0, Number((viewport.zoom + 0.1).toFixed(2))) })}
        >
          +
        </button>
        <span className="nbs-sep" />
        <button
          type="button"
          className="nbs-tool-btn"
          title={`Background: ${gridStyle} (click to cycle)`}
          aria-label="Toggle canvas grid style"
          onClick={cycleGrid}
        >
          {gridStyle === "dots" ? "⋯" : gridStyle === "grid" ? "⊞" : "□"}
        </button>
      </div>

      {/* Sleek Floating Bottom Tool Dock */}
      <div className="nbs-tool-dock" role="toolbar" aria-label="Canvas tools">
        <button
          type="button"
          className={`nbs-dock-btn ${tool === "select" ? "is-active" : ""}`}
          title="Select & Move"
          aria-label="Select and move"
          onClick={() => { setTool("select"); setConnectFromId(null); }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="m4 4 7 16 2.5-6.5L20 11Z" /></svg>
        </button>
        <button
          type="button"
          className={`nbs-dock-btn ${tool === "pan" ? "is-active" : ""}`}
          title="Pan Canvas"
          aria-label="Pan canvas"
          onClick={() => { setTool("pan"); setConnectFromId(null); }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8" /><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.3L3.3 17" /></svg>
        </button>
        <span className="nbs-sep" />
        <button type="button" className="nbs-dock-btn" title="Add Concept Card" aria-label="Add concept card" onClick={() => spawnNode("concept", "card")}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M3 10h18" /></svg>
        </button>
        <button type="button" className="nbs-dock-btn" title="Add Process Step" aria-label="Add process step" onClick={() => spawnNode("process", "card")}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="6" width="16" height="12" rx="6" /></svg>
        </button>
        <button type="button" className="nbs-dock-btn" title="Add Decision Diamond" aria-label="Add decision branch" onClick={() => spawnNode("decision", "diamond")}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 21 12 12 21 3 12Z" /></svg>
        </button>
        <button type="button" className="nbs-dock-btn" title="Add Sticky Note" aria-label="Add sticky note" onClick={() => spawnNode("note", "note")}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5Z" /><path d="M15 3v6h6" /></svg>
        </button>
        <button type="button" className="nbs-dock-btn" title="Add Code Reference Card" aria-label="Add code card" onClick={() => spawnNode("process", "code")}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="m8 7-5 5 5 5M16 7l5 5-5 5" /></svg>
        </button>
        <button
          type="button"
          className={`nbs-dock-btn ${tool === "connect" ? "is-active" : ""}`}
          title="Connect Nodes"
          aria-label="Connect nodes"
          onClick={() => {
            setTool((t) => (t === "connect" ? "select" : "connect"));
            setConnectFromId(null);
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="5" cy="18" r="2.5" /><circle cx="19" cy="6" r="2.5" /><path d="M7.5 17C12 17 12 7 16.5 7" /></svg>
        </button>
        <span className="nbs-sep" />
        <button type="button" className="nbs-dock-btn" title="Auto-Arrange Flowchart" aria-label="Auto arrange nodes" onClick={autoLayout}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="5" rx="1" /><rect x="3" y="16" width="6" height="5" rx="1" /><rect x="15" y="16" width="6" height="5" rx="1" /><path d="M12 8v4M6 16v-4h12v4" /></svg>
        </button>
        <button type="button" className="nbs-dock-btn" title="Undo" aria-label="Undo" disabled={!canUndo} onClick={onUndo}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" /></svg>
        </button>
        <button type="button" className="nbs-dock-btn" title="Redo" aria-label="Redo" disabled={!canRedo} onClick={onRedo}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M21 7v6h-6" /><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13" /></svg>
        </button>
        <button type="button" className="nbs-dock-btn" title="Export Diagram as SVG" aria-label="Export SVG" onClick={onExportSvg}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
        </button>
      </div>
    </div>
  );
}
