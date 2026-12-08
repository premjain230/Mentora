import React from "react";
import Link from "next/link";
import { constructMetadata } from "@/lib/seo";
import { WorkspaceTopbar } from "@/components/workspace/UiPrimitives";
import { CodeStudioPageClient } from "@/components/skills/CodeStudioPageClient";

export const metadata = constructMetadata({
  title: "Code Studio — Skills",
  description:
    "Write, run, and debug HTML, CSS, JavaScript, and Python projects in your browser with live preview and an AI coding mentor.",
  path: "/skills/studio",
  noIndex: true,
});

export default function CodeStudioPage() {
  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Dashboard", href: "/home" },
          { label: "Skills", href: "/skills" },
          { label: "Code Studio" },
        ]}
        actions={
          <div style={{ display: "flex", gap: 8 }}>
            <Link href="/skills/programming/python" className="ws-btn ws-btn-sm">
              Python
            </Link>
            <Link href="/skills/programming/javascript-algorithms" className="ws-btn ws-btn-sm">
              JavaScript
            </Link>
            <Link href="/skills/data-science/sql-foundations" className="ws-btn ws-btn-sm">
              SQL
            </Link>
            <Link href="/skills/programming/web-development" className="ws-btn ws-btn-sm">
              Web Dev
            </Link>
          </div>
        }
      />

      <div className="ws-scroll" style={{ padding: "16px 20px 36px" }}>
        <CodeStudioPageClient />
      </div>
    </div>
  );
}
