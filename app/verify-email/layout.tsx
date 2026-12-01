import type { Metadata } from "next";
import { headers } from "next/headers";
import { SITE_URL, STUDY_SITE_URL } from "@/lib/seo";
import { isStudyHost } from "@/lib/workspace/host";

export async function generateMetadata(): Promise<Metadata> {
  let host = "";
  try {
    host = headers().get("host") || "";
  } catch {}
  const study = isStudyHost(host);

  return {
    title: "Verify Email",
    robots: { index: false, follow: true },
    alternates: {
      canonical: study ? `${STUDY_SITE_URL}/verify-email` : `${SITE_URL}/verify-email`,
    },
  };
}

export default function VerifyEmailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
