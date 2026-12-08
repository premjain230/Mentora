"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { buildSandboxedJsSrcdoc } from "@/lib/skills/web-bundler";
import { pyodideRunner } from "./runners/PyodideRunner";
import type { SqlResultTable } from "@/lib/skills/types";

type DemoLang = "python" | "javascript" | "sql";

const SNIPPETS: Record<DemoLang, { label: string; filename: string; code: string }> = {
  python: {
    label: "Python 3",
    filename: "main.py",
    code: `scores = [84, 91, 78, 95]
avg = sum(scores) / len(scores)
print(f"Cohort average: {avg:.1f}%")`,
  },
  javascript: {
    label: "JavaScript",
    filename: "main.js",
    code: `const skills = ["Python", "SQL", "Web"];
const summary = skills.map((s, i) => \`\${i + 1}. \${s}\`);
console.log(summary.join(" · "));`,
  },
  sql: {
    label: "SQL",
    filename: "query.sql",
    code: `SELECT tier, COUNT(*) AS members
FROM customers
GROUP BY tier
ORDER BY members DESC;`,
  },
};

export function HeroLivePlayground() {
  const [lang, setLang] = useState<DemoLang>("python");
  const [codeByLang, setCodeByLang] = useState<Record<DemoLang, string>>({
    python: SNIPPETS.python.code,
    javascript: SNIPPETS.javascript.code,
    sql: SNIPPETS.sql.code,
  });
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<string>("Click Run ▶ to execute real code in your browser.");
  const [sqlTable, setSqlTable] = useState<SqlResultTable | null>(null);
  const [jsSrcdoc, setJsSrcdoc] = useState("");
  const [jsRunId, setJsRunId] = useState("hero_init");
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    if (lang !== "javascript") return;
    const onMessage = (ev: MessageEvent) => {
      if (iframeRef.current?.contentWindow && ev.source !== iframeRef.current.contentWindow) return;
      if (ev.origin !== "null" && ev.origin !== window.location.origin) return;
      const data = ev.data;
      if (!data || data.source !== "la-web-sandbox" || data.runId !== jsRunId) return;
      if (data.type === "console" && data.payload) {
        setOutput((prev) =>
          prev.startsWith("Running") || prev.startsWith("Click Run")
            ? String(data.payload.message || "")
            : `${prev}\n${String(data.payload.message || "")}`
        );
      } else if (data.type === "done") {
        setRunning(false);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [lang, jsRunId]);

  const handleSwitch = (next: DemoLang) => {
    setLang(next);
    setSqlTable(null);
    setOutput("Click Run ▶ to execute real code in your browser.");
  };

  const handleRun = async () => {
    const code = codeByLang[lang];
    setSqlTable(null);
    if (lang === "javascript") {
      const id = `hero_js_${Date.now()}`;
      setRunning(true);
      setOutput("Running JavaScript...");
      setJsRunId(id);
      setJsSrcdoc(
        buildSandboxedJsSrcdoc([{ path: "main.js", language: "javascript", content: code }], {
          runId: id,
        })
      );
      return;
    }

    if (lang === "sql") {
      setRunning(true);
      setOutput("Executing SQLite query...");
      try {
        const res = await pyodideRunner.runSql({
          files: [{ path: "query.sql", language: "sql", content: code }],
          entryFile: "query.sql",
        });
        if (res.stderr) {
          setOutput(`SQL Error: ${res.stderr}`);
        } else if (res.tables && res.tables[0]) {
          setSqlTable(res.tables[0]);
          setOutput(res.stdout || `${res.tables[0].rowCount} row(s)`);
        } else {
          setOutput(res.stdout || "Executed.");
        }
      } finally {
        setRunning(false);
      }
      return;
    }

    setRunning(true);
    setOutput("Running Python 3...");
    try {
      const res = await pyodideRunner.run({
        files: [{ path: "main.py", language: "python", content: code }],
        entryFile: "main.py",
      });
      setOutput(res.stderr ? `Error: ${res.stderr}` : res.stdout || "(No stdout output)");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="skills-hero-sandbox" aria-label="Interactive live code preview">
      <div className="skills-hero-sandbox-head">
        <div className="skills-segmented" role="tablist" aria-label="Choose sandbox language">
          {(["python", "javascript", "sql"] as DemoLang[]).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={lang === k}
              className={`skills-seg-btn ${lang === k ? "active" : ""}`}
              onClick={() => handleSwitch(k)}
            >
              {SNIPPETS[k].label}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className="ws-btn ws-btn-primary ws-btn-sm"
            disabled={running}
            onClick={handleRun}
          >
            {running ? "Running..." : "Run ▶"}
          </button>
          <Link href={`/skills/studio?template=${lang}`} className="ws-btn ws-btn-sm">
            Full Studio
          </Link>
        </div>
      </div>

      <textarea
        className="skills-hero-code-input"
        aria-label={`${SNIPPETS[lang].label} quick editor`}
        spellCheck={false}
        rows={4}
        value={codeByLang[lang]}
        onChange={(e) =>
          setCodeByLang((prev) => ({ ...prev, [lang]: e.target.value }))
        }
      />

      {lang === "javascript" && jsSrcdoc && (
        <iframe
          ref={iframeRef}
          title="Hero JavaScript Sandbox"
          sandbox="allow-scripts"
          srcDoc={jsSrcdoc}
          style={{ display: "none" }}
        />
      )}

      <div className="skills-hero-output">
        <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)", marginBottom: 4 }}>
          {sqlTable ? `SQLite Result (${sqlTable.rowCount} rows)` : "Output"}
        </div>
        {sqlTable ? (
          <div style={{ overflowX: "auto" }}>
            <table className="skills-sql-table">
              <thead>
                <tr>
                  {sqlTable.columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sqlTable.rows.slice(0, 4).map((r, i) => (
                  <tr key={i}>
                    {r.map((cell, j) => (
                      <td key={j}>{String(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <pre style={{ margin: 0, fontFamily: "var(--font-mono)", fontSize: 12, lineHeight: 1.5, whiteSpace: "pre-wrap", color: "var(--text-primary)" }}>
            {output}
          </pre>
        )}
      </div>
    </div>
  );
}
