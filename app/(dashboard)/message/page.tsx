import { redirect } from "next/navigation";

export default function MessageRedirectPage({
  searchParams,
}: {
  searchParams?: { c?: string };
}) {
  const convId = searchParams?.c;
  if (convId) {
    redirect(`/messages?c=${encodeURIComponent(convId)}`);
  }
  redirect("/messages");
}
