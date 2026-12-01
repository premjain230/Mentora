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
    title: "Sign Up",
    robots: { index: false, follow: true },
    alternates: {
      canonical: study ? `${STUDY_SITE_URL}/signup` : `${SITE_URL}/signup`,
    },
  };
}

export default function SignupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
