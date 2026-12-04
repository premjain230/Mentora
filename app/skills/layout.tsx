import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";

/**
 * Renders the Skills platform inside Learning Allied's native AppShell
 * (sidebar, command palette, theme parity) without blocking public SEO
 * discovery or anonymous interactive practice behind AuthGate.
 */
export default function SkillsLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
