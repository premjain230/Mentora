import { redirect } from "next/navigation";

export default function CrucibleRedirectPage() {
  redirect("/chat?tool=live-practice");
}
