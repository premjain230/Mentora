import type { Metadata } from "next";
import { ProofOfWorkView } from "@/components/workspace/ProofOfWorkView";

export async function generateMetadata({
  params,
}: {
  params: { username: string };
}): Promise<Metadata> {
  const handle = decodeURIComponent(params.username || "").replace(/^@/, "");
  return {
    title: `@${handle} — Verified Proof of Work | Learning Allied`,
    description: `Verified skill projects, live practice scores, learning streak, and demonstrated competencies for @${handle} on Learning Allied.`,
  };
}

export default function ProofOfWorkPage({
  params,
}: {
  params: { username: string };
}) {
  return <ProofOfWorkView username={params.username} />;
}
