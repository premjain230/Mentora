import React from "react";
import Link from "next/link";
import { WorkspaceTopbar } from "@/components/workspace/UiPrimitives";
import { CodeStudioPageClient } from "@/components/skills/CodeStudioPageClient";

export default function CourseStudioPage() {
  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Dashboard", href: "/home" },
          { label: "Courses", href: "/course" },
          { label: "Code Studio" },
        ]}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/course/software-development/python" className="ws-btn ws-btn-sm">
              Python
            </Link>
            <Link href="/course/software-development/javascript" className="ws-btn ws-btn-sm">
              JavaScript
            </Link>
            <Link href="/course/software-development/artificial-intelligence" className="ws-btn ws-btn-sm">
              AI
            </Link>
            <Link href="/course/software-development/react" className="ws-btn ws-btn-sm">
              React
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
