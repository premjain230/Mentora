import React from "react";
import Link from "next/link";

const { getPublicCertificate } = require("../../../server/workspace/course-progress");

export const dynamic = "force-dynamic";

export default async function VerifyCertificatePage({
  params,
}: {
  params: { certId: string };
}) {
  let cert: any = null;
  try {
    cert = await getPublicCertificate(params.certId);
  } catch {
    cert = null;
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "var(--bg-base)",
        color: "var(--text-primary)",
        padding: "48px 18px 80px",
      }}
    >
      <div style={{ maxWidth: 780, margin: "0 auto" }}>
        <div style={{ marginBottom: 20 }}>
          <Link href="/" style={{ fontSize: 13, color: "var(--text-secondary)", textDecoration: "none" }}>
            ← Learning Allied
          </Link>
        </div>

        {!cert ? (
          <div
            style={{
              padding: 32,
              borderRadius: 18,
              border: "1px solid var(--border-strong)",
              background: "var(--bg-card)",
            }}
          >
            <h1 style={{ margin: "0 0 8px", fontSize: "1.4rem" }}>Certificate Not Found</h1>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: 14 }}>
              No verified Learning Allied certificate matches ID <code>{params.certId}</code>.
            </p>
          </div>
        ) : (
          <article
            style={{
              padding: "36px 30px",
              borderRadius: 20,
              border: "1.5px solid var(--border-strong)",
              background: "var(--bg-card)",
              display: "flex",
              flexDirection: "column",
              gap: 20,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-muted)" }}>
                Learning Allied · {cert.categoryName}
              </span>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  padding: "4px 10px",
                  borderRadius: 999,
                  background: "var(--green-soft)",
                  color: "var(--green, #10b981)",
                  border: "1px solid var(--green, #10b981)",
                }}
              >
                ✓ Server-Verified Certificate
              </span>
            </div>

            <div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>Awarded to</div>
              <h1 style={{ margin: "4px 0 6px", fontSize: "2rem", letterSpacing: "-0.025em" }}>
                {cert.learnerName}
              </h1>
              <div style={{ fontSize: "1.15rem", fontWeight: 600 }}>Course: {cert.courseTitle}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 6 }}>
                Certificate ID: <code>{cert.certificateId}</code> · Issued:{" "}
                {cert.issuedAt ? new Date(cert.issuedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "Verified"}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, paddingTop: 16, borderTop: "1px solid var(--border)" }}>
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 6 }}>
                  Completed on Platform ({cert.completedCount}/{cert.totalChapters})
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.6 }}>
                  {(cert.completedChapters || []).map((c: any) => (
                    <li key={c.id}>{c.title}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 6 }}>
                  Skipped / Prior Knowledge ({cert.skippedCount})
                </div>
                {cert.skippedCount === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted)" }}>None — every chapter was completed on platform.</p>
                ) : (
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                    {(cert.skippedChapters || []).map((c: any) => (
                      <li key={c.id}>{c.title} (prior knowledge, not completed on platform)</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {cert.submittedProjects?.length > 0 ? (
              <div style={{ paddingTop: 16, borderTop: "1px solid var(--border)" }}>
                <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 6 }}>
                  Submitted Assignments &amp; Projects
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.6 }}>
                  {cert.submittedProjects.map((p: any) => (
                    <li key={`${p.chapterId}-${p.title}`}>
                      <strong>{p.title}</strong> — {p.chapterTitle}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <p style={{ margin: 0, fontSize: 11.5, color: "var(--text-muted)", lineHeight: 1.5 }}>
              This record is stored server-side and verified directly against Learning Allied&apos;s certificate ledger. Skipped chapters are disclosed transparently and never represented as completed or mastered.
            </p>
          </article>
        )}
      </div>
    </main>
  );
}
