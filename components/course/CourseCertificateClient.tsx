"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthContext";
import { getCoursePath } from "@/lib/course/catalog";
import {
  fetchSyncedCourseProgress,
  issueCourseCertificate,
  type ServerCertificateRecord,
} from "@/lib/course/progress-client";
import { loadCourseProgress, type LocalCourseProgress } from "./CourseHubClient";

export function CourseCertificateClient({ pathId }: { pathId: string }) {
  const { user, userData } = useAuth();
  const path = getCoursePath(pathId);
  const [progress, setProgress] = useState<LocalCourseProgress>({
    completedChapterIds: [],
    skippedChapterIds: [],
    submittedProjects: {},
  });
  const [serverCert, setServerCert] = useState<ServerCertificateRecord | null>(null);
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!path) return;
    const all = loadCourseProgress();
    if (all[path.id]) setProgress(all[path.id]);

    let active = true;
    fetchSyncedCourseProgress()
      .then((payload) => {
        if (!active) return;
        const remote = payload.courses?.[path.id];
        if (remote) {
          setProgress({
            completedChapterIds: remote.completedChapterIds || [],
            skippedChapterIds: remote.skippedChapterIds || [],
            submittedProjects: remote.submittedProjects || {},
          });
        }
        const existing = (payload.certificates || []).find((c) => c.courseId === path.id);
        if (existing) setServerCert(existing);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [path]);

  if (!path) {
    return (
      <div style={{ padding: 40 }}>
        <h1>Certificate not found</h1>
        <Link href="/course">Back to Courses</Link>
      </div>
    );
  }

  const learnerName =
    serverCert?.learnerName ||
    userData?.displayName ||
    user?.displayName ||
    (user?.email ? user.email.split("@")[0] : "Learner");

  const completedChapters = path.chapters.filter((c) => progress.completedChapterIds.includes(c.id));
  const skippedChapters = path.chapters.filter(
    (c) => !progress.completedChapterIds.includes(c.id) && progress.skippedChapterIds.includes(c.id)
  );
  const projects = Object.values(progress.submittedProjects || {});
  const isComplete = completedChapters.length + skippedChapters.length >= path.chapters.length && completedChapters.length > 0;
  const issueDate = serverCert?.issuedAt
    ? new Date(serverCert.issuedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })
    : new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

  const handleIssueCertificate = async () => {
    setError("");
    setIssuing(true);
    try {
      const res = await issueCourseCertificate(path.id);
      setServerCert(res.certificate);
    } catch (err: any) {
      setError(err?.message || "Could not issue verified certificate.");
    } finally {
      setIssuing(false);
    }
  };

  const handleCopyVerifyLink = async () => {
    if (!serverCert) return;
    try {
      const url = `${window.location.origin}${serverCert.verificationPath}`;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-base)", color: "var(--text-primary)", padding: "32px 18px 64px" }}>
      <div style={{ maxWidth: 820, margin: "0 auto" }}>
        <div className="cert-no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>
          <Link href={`/course/software-development/${path.slug}`} className="ws-btn ws-btn-sm">
            ← Back to {path.title}
          </Link>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {serverCert ? (
              <>
                <button type="button" className="ws-btn ws-btn-sm" onClick={() => void handleCopyVerifyLink()}>
                  {copied ? "Copied!" : "Copy Verify URL"}
                </button>
                <Link href={serverCert.verificationPath} className="ws-btn ws-btn-sm">
                  Public Verify Page ↗
                </Link>
              </>
            ) : isComplete ? (
              <button
                type="button"
                className="ws-btn ws-btn-primary ws-btn-sm"
                onClick={() => void handleIssueCertificate()}
                disabled={issuing}
              >
                {issuing ? "Issuing…" : "Issue Verified Certificate"}
              </button>
            ) : null}
            <button type="button" className="ws-btn ws-btn-sm" onClick={() => window.print()}>
              Print / Save PDF
            </button>
          </div>
        </div>

        {error ? (
          <div style={{ marginBottom: 14, padding: "10px 14px", borderRadius: 10, border: "1px solid rgba(239,68,68,0.4)", background: "rgba(239,68,68,0.08)", fontSize: 13 }}>
            {error}
          </div>
        ) : null}

        <div
          style={{
            borderRadius: 20,
            border: "2px solid var(--border-strong)",
            background: "var(--bg-card)",
            padding: "40px 32px",
            display: "flex",
            flexDirection: "column",
            gap: 22,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-muted)" }}>
              Learning Allied · Software Development
            </div>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 600,
                padding: "4px 10px",
                borderRadius: 999,
                border: `1px solid ${serverCert ? "var(--green, #10b981)" : "var(--border-strong)"}`,
                background: serverCert ? "var(--green-soft)" : "var(--bg-elevated)",
                color: serverCert ? "var(--green, #10b981)" : "var(--text-secondary)",
              }}
            >
              {serverCert ? "✓ Server-Issued & Verifiable" : isComplete ? "Eligible — Issue Certificate" : "In Progress Preview"}
            </span>
          </div>

          <div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>Certificate of Course Completion for</div>
            <h1 style={{ fontSize: "2.1rem", margin: "6px 0 8px", letterSpacing: "-0.025em" }}>{learnerName}</h1>
            <div style={{ fontSize: "1.2rem", fontWeight: 600 }}>Course: {path.title}</div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>
              Issued: {issueDate}
              {serverCert ? (
                <>
                  {" · "}ID: <code>{serverCert.certificateId}</code>
                </>
              ) : null}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, paddingTop: 14, borderTop: "1px solid var(--border)" }}>
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 6 }}>
                Completed on Platform ({completedChapters.length}/{path.chapters.length})
              </div>
              {completedChapters.length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No chapters completed on platform yet.</div>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.6 }}>
                  {completedChapters.map((c) => <li key={c.id}>{c.title}</li>)}
                </ul>
              )}
            </div>

            <div>
              <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 6 }}>
                Prior Knowledge / Skipped ({skippedChapters.length})
              </div>
              {skippedChapters.length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No chapters skipped.</div>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                  {skippedChapters.map((c) => <li key={c.id}>{c.title} (not completed on platform)</li>)}
                </ul>
              )}
            </div>
          </div>

          <div style={{ paddingTop: 14, borderTop: "1px solid var(--border)" }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 6 }}>
              Final Project &amp; Assignment Evidence
            </div>
            {projects.length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No final assignment recorded yet.</div>
            ) : (
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.6 }}>
                {projects.map((p, i) => <li key={`${p.title}-${i}`}>{p.title}</li>)}
              </ul>
            )}
          </div>

          {serverCert ? (
            <div style={{ fontSize: 12, color: "var(--text-secondary)", padding: "10px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-elevated)" }}>
              Public verification URL:{" "}
              <Link href={serverCert.verificationPath} style={{ color: "var(--text-primary)", textDecoration: "underline" }}>
                {serverCert.verificationPath}
              </Link>
            </div>
          ) : null}

          <p style={{ margin: 0, fontSize: 11.5, color: "var(--text-muted)", lineHeight: 1.5 }}>
            Transparency note: Chapters marked as prior knowledge or skipped are explicitly distinguished from chapters completed directly inside Learning Allied. Server-issued certificates are validated against Firestore records.
          </p>
        </div>
      </div>

      <style jsx>{`
        @media print {
          .cert-no-print {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}
