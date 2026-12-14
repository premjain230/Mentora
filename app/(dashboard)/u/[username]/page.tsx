import type { Metadata } from "next";
import { PublicProfileView } from "@/components/workspace/PublicProfileView";

export const metadata: Metadata = {
  title: "Learner Profile",
  robots: { index: false, follow: false },
};

export default function PublicUserProfilePage({
  params,
}: {
  params: { username: string };
}) {
  return <PublicProfileView identifier={params.username} />;
}
