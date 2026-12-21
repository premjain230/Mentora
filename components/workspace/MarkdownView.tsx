"use client";

import React, { useMemo } from "react";
import katex from "katex";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface MarkdownWebSource {
  title: string;
  url: string;
  source?: string;
  snippet?: string;
  credibility?: string;
  fetched?: boolean;
  entityMatch?: string;
  image?: string | null;
  favicon?: string | null;
}

function getSafeDomainLabel(urlStr?: string, fallbackSource?: string): string {
  if (fallbackSource && !/^https?:\/\//i.test(fallbackSource)) {
    return fallbackSource.replace(/^www\./i, "").slice(0, 28);
  }
  if (!urlStr) return "";
  try {
    return new URL(urlStr).hostname.replace(/^www\./i, "").slice(0, 28);
  } catch {
    return "";
  }
}

function formatInline(raw: string, webSources?: MarkdownWebSource[]): string {
  const codeSegments: string[] = [];
  let text = raw.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeSegments.length;
    codeSegments.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  const imageSegments: string[] = [];
  text = text.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, (_, alt, url) => {
    const idx = imageSegments.length;
    const safeAlt = escapeHtml((alt || "").trim());
    const safeUrl = escapeHtml(url.trim());
    imageSegments.push(
      `<figure class="ws-md-figure" style="margin:14px 0;border-radius:14px;overflow:hidden;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.03)"><img src="${safeUrl}" alt="${safeAlt}" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest('figure').style.display='none'" style="display:block;width:100%;max-height:420px;object-fit:cover" />${
        safeAlt
          ? `<figcaption style="padding:8px 12px;font-size:12px;opacity:0.7;line-height:1.4">${safeAlt}</figcaption>`
          : ""
      }</figure>`
    );
    return `\u0000IMG${idx}\u0000`;
  });

  const linkSegments: string[] = [];
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
    const idx = linkSegments.length;
    linkSegments.push(
      `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`
    );
    return `\u0000LINK${idx}\u0000`;
  });

  const mathSegments: string[] = [];
  text = text.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g, (_, dExpr, bExpr) => {
    const expr = (dExpr ?? bExpr ?? "").trim();
    const idx = mathSegments.length;
    try {
      mathSegments.push(
        `<span class="ws-math-block">${katex.renderToString(expr, {
          displayMode: true,
          throwOnError: false,
        })}</span>`
      );
    } catch {
      mathSegments.push(escapeHtml(`$$${expr}$$`));
    }
    return `\u0000MATH${idx}\u0000`;
  });

  text = text.replace(/(?<!\$)\$(?!\$)([^$\n]+?)(?<!\$)\$(?!\$)|\\\((.+?)\\\)/g, (_, iExpr, pExpr) => {
    const expr = (iExpr ?? pExpr ?? "").trim();
    const idx = mathSegments.length;
    try {
      mathSegments.push(
        `<span class="ws-math-inline" style="margin:0 0.12em">${katex.renderToString(expr, {
          displayMode: false,
          throwOnError: false,
        })}</span>`
      );
    } catch {
      mathSegments.push(escapeHtml(`$${expr}$`));
    }
    return `\u0000MATH${idx}\u0000`;
  });

  text = escapeHtml(text);
  text = text.replace(/&lt;br\s*\/?&gt;/gi, "<br />");
  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*([^*]+)\*/g, "<em>$1</em>");

  text = text.replace(/(?:\[|【)([SW]\d+)(?:\]|】)/g, (_, tag) => {
    if (tag.startsWith("W") && Array.isArray(webSources) && webSources.length > 0) {
      const idx = Number(tag.slice(1)) - 1;
      const src = webSources[idx];
      if (src?.url && /^https?:\/\//i.test(src.url)) {
        const domain = getSafeDomainLabel(src.url, src.source) || tag;
        const safeUrl = escapeHtml(src.url);
        const safeTitle = escapeHtml(src.title || domain);
        const faviconUrl =
          src.favicon && /^https?:\/\//i.test(src.favicon)
            ? escapeHtml(src.favicon)
            : `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`;
        return `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" title="${safeTitle}" class="ws-citation-pill" style="display:inline-flex;align-items:center;gap:4px;margin:0 2px;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:500;text-decoration:none;vertical-align:middle;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:inherit;line-height:1.45"><img src="${faviconUrl}" alt="" width="12" height="12" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'" style="border-radius:3px;flex-shrink:0" /><span>${escapeHtml(domain)}</span></a>`;
      }
    }
    return `<span class="ws-pill ws-pill-accent" style="padding:0 5px;font-size:10.5px;vertical-align:baseline">[${tag}]</span>`;
  });

  text = text.replace(/\u0000MATH(\d+)\u0000/g, (_, idx) => mathSegments[Number(idx)] || "");
  text = text.replace(/\u0000IMG(\d+)\u0000/g, (_, idx) => imageSegments[Number(idx)] || "");
  text = text.replace(/\u0000LINK(\d+)\u0000/g, (_, idx) => linkSegments[Number(idx)] || "");
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSegments[Number(idx)] || "");
  return text;
}

function splitMarkdownTableRow(rowLine: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inBacktick = false;
  let inDollarMath = false;
  let inParenMath = false;

  for (let idx = 0; idx < rowLine.length; idx += 1) {
    const ch = rowLine[idx];
    const next = rowLine[idx + 1];
    const prev = rowLine[idx - 1];

    if (ch === "`" && prev !== "\\") {
      inBacktick = !inBacktick;
      current += ch;
      continue;
    }
    if (!inBacktick && ch === "\\" && next === "(") {
      inParenMath = true;
      current += "\\(";
      idx += 1;
      continue;
    }
    if (!inBacktick && inParenMath && ch === "\\" && next === ")") {
      inParenMath = false;
      current += "\\)";
      idx += 1;
      continue;
    }
    if (!inBacktick && ch === "$" && prev !== "\\" && next !== "$") {
      inDollarMath = !inDollarMath;
      current += ch;
      continue;
    }
    if (ch === "|" && !inBacktick && !inDollarMath && !inParenMath) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());

  if (cells.length > 0 && cells[0] === "") cells.shift();
  if (cells.length > 0 && cells[cells.length - 1] === "") cells.pop();
  return cells;
}

function renderDisplayMathBlock(expr: string): string {
  const clean = expr.trim();
  try {
    return `<div class="ws-math-block">${katex.renderToString(clean, {
      displayMode: true,
      throwOnError: false,
    })}</div>`;
  } catch {
    return `<pre class="ws-math-block">${escapeHtml(clean)}</pre>`;
  }
}

/**
 * Renders lightweight, zero-dependency visual flowcharts for mermaid flowchart/graph blocks,
 * with a clean fallback to source code for unsupported diagram syntaxes.
 */
function renderMermaidBlock(source: string): string {
  const lines = source.trim().split("\n").map((l) => l.trim()).filter(Boolean);
  const header = lines[0] || "";
  const isFlow = /^(flowchart|graph)\s+(LR|TD|TB)/i.test(header);
  const direction = /LR/i.test(header) ? "lr" : "td";

  if (!isFlow || lines.length < 2) {
    return `<div class="ws-code-wrap"><div class="ws-code-head"><span class="ws-code-lang">diagram</span><button type="button" class="ws-code-copy" data-copy-code="1">Copy</button></div><pre><code>${escapeHtml(source)}</code></pre></div>`;
  }

  const nodes = new Map<string, string>();
  const edges: { from: string; to: string; label?: string }[] = [];

  const parseNodeToken = (tok: string): string => {
    const clean = tok.trim();
    const match = clean.match(/^([A-Za-z0-9_-]+)\s*(?:\["?([^"\]]+)"?\]|\("?([^")]+)"?\)|\{\{?"?([^"}]+)"?\}?\})?$/);
    if (!match) {
      const id = clean.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 24) || "node";
      if (!nodes.has(id)) nodes.set(id, clean.replace(/["[\]()]/g, ""));
      return id;
    }
    const id = match[1];
    const label = match[2] || match[3] || match[4] || nodes.get(id) || id;
    nodes.set(id, label.trim());
    return id;
  };

  for (let idx = 1; idx < lines.length; idx++) {
    const line = lines[idx];
    if (line.startsWith("%%") || /^(subgraph|end|style|classDef|class)\b/i.test(line)) continue;
    const arrowMatch = line.match(/^(.+?)\s*(?:-->|==>|-.->|--\s*([^->]+?)\s*-->)\s*(.+)$/);
    if (arrowMatch) {
      const fromId = parseNodeToken(arrowMatch[1]);
      const edgeLabel = arrowMatch[2]?.trim();
      const toId = parseNodeToken(arrowMatch[3]);
      edges.push({ from: fromId, to: toId, label: edgeLabel });
    }
  }

  if (nodes.size === 0 || edges.length === 0) {
    return `<div class="ws-code-wrap"><div class="ws-code-head"><span class="ws-code-lang">diagram</span><button type="button" class="ws-code-copy" data-copy-code="1">Copy</button></div><pre><code>${escapeHtml(source)}</code></pre></div>`;
  }

  // Build ordered sequence from nodes
  const orderedIds: string[] = [];
  for (const e of edges) {
    if (!orderedIds.includes(e.from)) orderedIds.push(e.from);
    if (!orderedIds.includes(e.to)) orderedIds.push(e.to);
  }
  for (const id of Array.from(nodes.keys())) {
    if (!orderedIds.includes(id)) orderedIds.push(id);
  }

  const flowHtml = orderedIds
    .slice(0, 14)
    .map((id, i) => {
      const label = escapeHtml(nodes.get(id) || id);
      const outEdge = edges.find((e) => e.from === id);
      const arrow =
        i < orderedIds.length - 1
          ? `<div class="ws-diagram-arrow" aria-hidden="true">${
              outEdge?.label ? `<span class="ws-diagram-edge-label">${escapeHtml(outEdge.label)}</span>` : ""
            }<span>${direction === "lr" ? "→" : "↓"}</span></div>`
          : "";
      return `<div class="ws-diagram-step"><div class="ws-diagram-node">${label}</div>${arrow}</div>`;
    })
    .join("");

  return `<div class="ws-diagram-wrap">
    <div class="ws-diagram-head">
      <span class="ws-code-lang">Visual Flow</span>
      <button type="button" class="ws-code-copy" data-toggle-diagram="1">Source</button>
    </div>
    <div class="ws-diagram-canvas ws-diagram-${direction}">${flowHtml}</div>
    <pre class="ws-diagram-source" hidden><code>${escapeHtml(source)}</code></pre>
  </div>`;
}

function markdownToHtml(
  md: string,
  allowOpenInStudio = false,
  webSources?: MarkdownWebSource[]
): string {
  const inline = (s: string) => formatInline(s, webSources);
  const lines = String(md || "").replace(/\r/g, "").split("\n");
  const blocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Collapsible :::details Title ... :::
    const detailsMatch = line.trim().match(/^:::details\s+(.+)$/i);
    if (detailsMatch) {
      const summaryText = detailsMatch[1].trim();
      const innerLines: string[] = [];
      i += 1;
      while (i < lines.length && lines[i].trim() !== ":::") {
        innerLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        `<details class="ws-details"><summary>${inline(summaryText)}</summary><div class="ws-details-body">${markdownToHtml(
          innerLines.join("\n"),
          allowOpenInStudio,
          webSources
        )}</div></details>`
      );
      continue;
    }

    // Code block or Mermaid diagram
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      const codeStr = codeLines.join("\n");
      if (lang.toLowerCase() === "mermaid") {
        blocks.push(renderMermaidBlock(codeStr));
        continue;
      }
      const langLabel = lang ? escapeHtml(lang) : "code";
      const runnable =
        allowOpenInStudio && /^(python|py|javascript|js|html|sql)$/i.test(lang);
      const studioBtn = runnable
        ? `<button type="button" class="ws-code-copy" data-open-studio-code="${escapeHtml(lang.toLowerCase())}">Open in Studio</button>`
        : "";
      blocks.push(
        `<div class="ws-code-wrap"><div class="ws-code-head"><span class="ws-code-lang">${langLabel}</span><div class="ws-code-actions">${studioBtn}<button type="button" class="ws-code-copy" data-copy-code="1">Copy</button></div></div><pre><code${
          lang ? ` data-lang="${escapeHtml(lang)}"` : ""
        }>${escapeHtml(codeStr)}</code></pre></div>`
      );
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      blocks.push("<hr class=\"ws-hr\" />");
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      blocks.push(`<h${level}>${formatInline(headingMatch[2])}</h${level}>`);
      i += 1;
      continue;
    }

    // Multi-line or standalone display math blocks (\[ ... \] or $$ ... $$)
    const trimmedLine = line.trim();
    if (trimmedLine === "\\[" || trimmedLine.startsWith("\\[")) {
      if (trimmedLine.includes("\\]") && trimmedLine.indexOf("\\]") > trimmedLine.indexOf("\\[") + 1) {
        const inner = trimmedLine.slice(trimmedLine.indexOf("\\[") + 2, trimmedLine.lastIndexOf("\\]"));
        blocks.push(renderDisplayMathBlock(inner));
        i += 1;
        continue;
      }
      const mathLines: string[] = [];
      const afterOpen = trimmedLine.slice(trimmedLine.indexOf("\\[") + 2);
      if (afterOpen.trim()) mathLines.push(afterOpen);
      i += 1;
      while (i < lines.length && !lines[i].includes("\\]")) {
        mathLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        const closeLine = lines[i];
        const beforeClose = closeLine.slice(0, closeLine.indexOf("\\]"));
        if (beforeClose.trim()) mathLines.push(beforeClose);
        i += 1;
      }
      blocks.push(renderDisplayMathBlock(mathLines.join("\n")));
      continue;
    }

    if (trimmedLine === "$$" || trimmedLine.startsWith("$$")) {
      const rest = trimmedLine.slice(2);
      if (rest.includes("$$")) {
        const inner = rest.slice(0, rest.indexOf("$$"));
        blocks.push(renderDisplayMathBlock(inner));
        i += 1;
        continue;
      }
      const mathLines: string[] = [];
      if (rest.trim()) mathLines.push(rest);
      i += 1;
      while (i < lines.length && !lines[i].includes("$$")) {
        mathLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        const closeLine = lines[i];
        const beforeClose = closeLine.slice(0, closeLine.indexOf("$$"));
        if (beforeClose.trim()) mathLines.push(beforeClose);
        i += 1;
      }
      blocks.push(renderDisplayMathBlock(mathLines.join("\n")));
      continue;
    }

    // Bare GitHub-style callout without leading ">" (e.g. "[!TIP] ...")
    const bareCalloutMatch = trimmedLine.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|KEY)\]\s*(.*)$/i);
    if (bareCalloutMatch) {
      const kind = bareCalloutMatch[1].toUpperCase();
      const bodyText = bareCalloutMatch[2] || "";
      blocks.push(
        `<div class="ws-callout ws-callout-${kind.toLowerCase()}"><div class="ws-callout-title">${kind}</div><div class="ws-callout-body">${formatInline(
          bodyText
        )}</div></div>`
      );
      i += 1;
      continue;
    }

    // Blockquote or GitHub-style Callout (> [!TIP], > [!NOTE], > [!IMPORTANT], > [!WARNING])
    if (line.trim().startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      const firstLine = quoteLines[0] || "";
      const calloutMatch = firstLine.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|KEY)\]\s*(.*)$/i);
      if (calloutMatch) {
        const kind = calloutMatch[1].toUpperCase();
        const restFirst = calloutMatch[2] ? [calloutMatch[2]] : [];
        const bodyLines = [...restFirst, ...quoteLines.slice(1)].filter(Boolean);
        blocks.push(
          `<div class="ws-callout ws-callout-${kind.toLowerCase()}"><div class="ws-callout-title">${kind}</div><div class="ws-callout-body">${bodyLines
            .map(inline)
            .join("<br/>")}</div></div>`
        );
      } else {
        blocks.push(`<blockquote>${quoteLines.map(inline).join("<br/>")}</blockquote>`);
      }
      continue;
    }

    // Markdown table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?\s*[-:]+/.test(lines[i + 1])
    ) {
      const headerCells = splitMarkdownTableRow(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        bodyRows.push(splitMarkdownTableRow(lines[i]));
        i += 1;
      }
      const thead = `<thead><tr>${headerCells.map((h) => `<th>${inline(h)}</th>`).join("")}</tr></thead>`;
      const tbody = `<tbody>${bodyRows
        .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`)
        .join("")}</tbody>`;
      blocks.push(`<div class="markdown-table-wrap"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(`<li>${inline(lines[i].replace(/^\s*[-*+]\s+/, ""))}</li>`);
        i += 1;
      }
      blocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    // Ordered list
    const olStartMatch = line.match(/^\s*(\d+)\.\s+/);
    if (olStartMatch) {
      const startNum = Number(olStartMatch[1]) || 1;
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${inline(lines[i].replace(/^\s*\d+\.\s+/, ""))}</li>`);
        i += 1;
      }
      const startAttr = startNum > 1 ? ` start="${startNum}"` : "";
      blocks.push(`<ol${startAttr}>${items.join("")}</ol>`);
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !lines[i].trim().startsWith(":::details") &&
      !lines[i].trim().startsWith("\\[") &&
      !lines[i].trim().startsWith("$$") &&
      !/^\[!(NOTE|TIP|IMPORTANT|WARNING|KEY)\]/i.test(lines[i].trim()) &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith(">")
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push(`<p>${paraLines.map(inline).join("<br/>")}</p>`);
  }

  return blocks.join("");
}

export function MarkdownView({
  content,
  className = "",
  webSources,
  onOpenInStudio,
}: {
  content: string;
  className?: string;
  webSources?: MarkdownWebSource[];
  onOpenInStudio?: (lang: string, code: string) => void;
}) {
  const html = useMemo(() => {
    const safeText =
      typeof content === "string"
        ? content
        : content == null
        ? ""
        : typeof content === "object"
        ? JSON.stringify(content, null, 2)
        : String(content);
    try {
      const fenceCount = (safeText.match(/```/g) || []).length;
      const stabilized = fenceCount % 2 === 1 ? `${safeText}\n\`\`\`` : safeText;
      return markdownToHtml(stabilized, Boolean(onOpenInStudio), webSources);
    } catch {
      return `<p>${escapeHtml(safeText)}</p>`;
    }
  }, [content, onOpenInStudio, webSources]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;

    const toggleDiagBtn = target?.closest<HTMLButtonElement>("[data-toggle-diagram]");
    if (toggleDiagBtn) {
      const wrap = toggleDiagBtn.closest(".ws-diagram-wrap");
      const canvas = wrap?.querySelector<HTMLElement>(".ws-diagram-canvas");
      const sourceEl = wrap?.querySelector<HTMLElement>(".ws-diagram-source");
      if (canvas && sourceEl) {
        const showingSource = !sourceEl.hidden;
        sourceEl.hidden = showingSource;
        canvas.hidden = !showingSource;
        toggleDiagBtn.textContent = showingSource ? "Source" : "Visual";
      }
      return;
    }

    const studioBtn = target?.closest<HTMLButtonElement>("[data-open-studio-code]");
    if (studioBtn && onOpenInStudio) {
      const lang = studioBtn.getAttribute("data-open-studio-code") || "python";
      const wrap = studioBtn.closest(".ws-code-wrap");
      const codeEl = wrap?.querySelector("pre code");
      const text = codeEl?.textContent ?? "";
      if (text) onOpenInStudio(lang, text);
      return;
    }

    const copyBtn = target?.closest<HTMLButtonElement>("[data-copy-code]");
    if (!copyBtn) return;
    const wrap = copyBtn.closest(".ws-code-wrap");
    const codeEl = wrap?.querySelector("pre code");
    const text = codeEl?.textContent ?? "";
    if (!text || !navigator.clipboard) return;
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        copyBtn.textContent = "Copied";
        window.setTimeout(() => {
          if (copyBtn.isConnected) copyBtn.textContent = "Copy";
        }, 1500);
      })
      .catch(() => {});
  };

  return (
    <div
      className={`ws-md ${className}`.trim()}
      onClick={handleClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
