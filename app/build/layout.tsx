import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Build Studio",
  robots: { index: true, follow: true },
};

export default function BuildLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
