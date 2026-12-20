import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Personalize Your Experience · Learning Allied",
  robots: { index: false, follow: true },
};

export default function WelcomeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
