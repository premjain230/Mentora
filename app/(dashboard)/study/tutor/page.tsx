import type { Metadata } from "next";
import "@/css/pages/chat.css";
import { VanillaPage } from "@/components/vanilla/VanillaPage";
import { ChatMarkup } from "@/components/pages/chat/ChatMarkup";
import { constructMetadata, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = constructMetadata({
  title: "Socratic AI Tutor — Learning Allied Study",
  description:
    "Interactive 24/7 Socratic AI tutor for JEE, NEET, and Board exam preparation inside Learning Allied Study.",
  path: "/study/tutor",
  noIndex: true,
});

export default function StudyTutorPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Learning Allied Study — Socratic AI Tutor",
    url: `${SITE_URL}/study/tutor`,
    isPartOf: { "@id": `${SITE_URL}/#website` },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <VanillaPage page="chat" fill>
        <ChatMarkup />
      </VanillaPage>
    </>
  );
}
