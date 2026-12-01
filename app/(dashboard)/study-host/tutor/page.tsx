import type { Metadata } from "next";
import "@/css/pages/chat.css";
import { VanillaPage } from "@/components/vanilla/VanillaPage";
import { ChatMarkup } from "@/components/pages/chat/ChatMarkup";
import { constructStudyMetadata, STUDY_SITE_URL } from "@/lib/seo";

export const metadata: Metadata = constructStudyMetadata({
  title: "Socratic AI Tutor",
  description:
    "Interactive 24/7 Socratic AI tutor grounded in your syllabus inside Learning Allied Study.",
  path: "/tutor",
  noIndex: true,
});

export default function StudyHostTutorPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Learning Allied Study — Socratic AI Tutor",
    url: `${STUDY_SITE_URL}/tutor`,
    isPartOf: { "@id": `${STUDY_SITE_URL}/#website` },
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
