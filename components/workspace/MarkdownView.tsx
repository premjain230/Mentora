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

function formatInline(raw: string): string {
  // 1. Extract inline code segments first
  const codeSegments: string[] = [];
  let text = raw.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeSegments.length;
    codeSegments.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  // 2. Extract markdown links [label](https://...) before KaTeX so URLs containing $ are never mangled
  const linkSegments: string[] = [];
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
    const idx = linkSegments.length;
    linkSegments.push(
      `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`
    );
    return `\u0000LINK${idx}\u0000`;
  });

  // 3. Extract and render KaTeX expressions before HTML-escaping so <, >, & inside LaTeX remain valid
  const mathSegments: string[] = [];
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
    const idx = mathSegments.length;
    try {
      mathSegments.push(
        `<span class="ws-math-block">${katex.renderToString(expr.trim(), {
          displayMode: true,
          throwOnError: false,
        })}</span>`
      );
    } catch {
      mathSegments.push(escapeHtml(`$$${expr}$$`));
    }
    return `\u0000MATH${idx}\u0000`;
  });

  text = text.replace(/(?<!\$)\$(?!\$)([^$\n]+?)(?<!\$)\$(?!\$)/g, (_, expr) => {
    const idx = mathSegments.length;
    try {
      mathSegments.push(
        katex.renderToString(expr.trim(), {
          displayMode: false,
          throwOnError: false,
        })
      );
    } catch {
      mathSegments.push(escapeHtml(`$${expr}$`));
    }
    return `\u0000MATH${idx}\u0000`;
  });

  // 4. Escape remaining plain text
  text = escapeHtml(text);

  // 5. Bold & italic
  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*([^*]+)\*/g, "<em>$1</em>");

  // 6. Highlight source citations [S1], [W2]
  text = text.replace(
    /\[([SW]\d+)\]/g,
    '<span class="ws-pill ws-pill-accent" style="padding:0 5px;font-size:10.5px;vertical-align:baseline">[$1]</span>'
  );

  // 7. Restore protected segments
  text = text.replace(/\u0000MATH(\d+)\u0000/g, (_, idx) => mathSegments[Number(idx)] || "");
  text = text.replace(/\u0000LINK(\d+)\u0000/g, (_, idx) => linkSegments[Number(idx)] || "");
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSegments[Number(idx)] || "");
  return text;
}

function markdownToHtml(md: string): string {
  const lines = String(md || "").replace(/\r/g, "").split("\n");
  const blocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Code block
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      const langLabel = lang ? escapeHtml(lang) : "code";
      blocks.push(
        `<div class="ws-code-wrap"><div class="ws-code-head"><span class="ws-code-lang">${langLabel}</span><button type="button" class="ws-code-copy" data-copy-code="1">Copy</button></div><pre><code${
          lang ? ` data-lang="${escapeHtml(lang)}"` : ""
        }>${escapeHtml(codeLines.join("\n"))}</code></pre></div>`
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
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

    // Blockquote
    if (line.trim().startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push(`<blockquote>${quoteLines.map(formatInline).join("<br/>")}</blockquote>`);
      continue;
    }

    // Markdown table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?\s*[-:]+/.test(lines[i + 1])
    ) {
      const headerCells = line
        .split("|")
        .map((c) => c.trim())
        .filter((c, idx, arr) => !(idx === 0 && c === "") && !(idx === arr.length - 1 && c === ""));
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        const row = lines[i]
          .split("|")
          .map((c) => c.trim())
          .filter((c, idx, arr) => !(idx === 0 && c === "") && !(idx === arr.length - 1 && c === ""));
        bodyRows.push(row);
        i += 1;
      }
      const thead = `<thead><tr>${headerCells.map((h) => `<th>${formatInline(h)}</th>`).join("")}</tr></thead>`;
      const tbody = `<tbody>${bodyRows
        .map((r) => `<tr>${r.map((c) => `<td>${formatInline(c)}</td>`).join("")}</tr>`)
        .join("")}</tbody>`;
      blocks.push(`<div class="markdown-table-wrap"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(`<li>${formatInline(lines[i].replace(/^\s*[-*+]\s+/, ""))}</li>`);
        i += 1;
      }
      blocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${formatInline(lines[i].replace(/^\s*\d+\.\s+/, ""))}</li>`);
        i += 1;
      }
      blocks.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith(">")
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push(`<p>${paraLines.map(formatInline).join("<br/>")}</p>`);
  }

  return blocks.join("");
}

export function MarkdownView({
  content,
  className = "",
}: {
  content: string;
  className?: string;
}) {
  const html = useMemo(() => markdownToHtml(content), [content]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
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
