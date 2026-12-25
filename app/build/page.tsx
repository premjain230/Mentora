import { redirect } from "next/navigation";

export default function BuildRedirectPage() {
  redirect("/chat?mode=jarvis&build=1");
}
