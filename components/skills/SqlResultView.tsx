"use client";

import React from "react";
import type { SqlResultTable } from "@/lib/skills/types";

export function SqlResultView({
  tables,
  stdout,
  stderr,
}: {
  tables?: SqlResultTable[];
  stdout?: string;
  stderr?: string;
}) {
  if (stderr) {
    return (
      <div className="skills-console-box" aria-label="SQL error output">
        <span style={{ color: "var(--rose, #f87171)" }}>SQL Error: {stderr}</span>
      </div>
    );
  }

  if (!tables || tables.length === 0) {
    return (
      <div className="skills-console-box" aria-label="SQL output">
        {stdout || "Write a SQL query and click Run (Ctrl+Enter) to inspect live SQLite results."}
      </div>
    );
  }

  return (
    <div className="skills-sql-results" aria-label="SQL query result tables">
      <div className="skills-sql-schema-bar">
        <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)" }}>
          Schema:
        </span>
        <span className="ws-pill">customers(id, name, tier, country)</span>
        <span className="ws-pill">products(id, name, category, price)</span>
        <span className="ws-pill">orders(id, customer_id, product_id, quantity, total, order_date, status)</span>
      </div>

      {tables.map((tbl, idx) => (
        <div key={idx} className="skills-sql-table-card">
          <div className="skills-sql-table-meta">
            <span>Result {tables.length > 1 ? `#${idx + 1}` : ""}</span>
            <span>{tbl.rowCount} row{tbl.rowCount === 1 ? "" : "s"}</span>
          </div>
          <div className="skills-sql-table-scroll">
            <table className="skills-sql-table">
              <thead>
                <tr>
                  {tbl.columns.map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tbl.rows.length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(1, tbl.columns.length)} style={{ color: "var(--text-muted)" }}>
                      (0 rows returned)
                    </td>
                  </tr>
                ) : (
                  tbl.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx}>
                          {cell === null ? (
                            <span style={{ color: "var(--text-muted)", fontStyle: "italic" }}>NULL</span>
                          ) : (
                            String(cell)
                          )}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
