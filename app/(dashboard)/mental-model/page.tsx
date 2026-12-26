import { redirect } from "next/navigation";

export default function MentalModelRedirectPage() {
  redirect("/chat?tool=mental-model");
}
