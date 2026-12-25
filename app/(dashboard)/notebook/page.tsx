import React, { Suspense } from "react";
import { NotebookWorkspace } from "@/components/workspace/NotebookWorkspace";

export default function NotebookPage() {
  return (
    <Suspense fallback={<div style={{ padding: 32, color: "var(--text-muted)" }}>Loading Notebook…</div>}>
      <NotebookWorkspace />
    </Suspense>
  );
}
