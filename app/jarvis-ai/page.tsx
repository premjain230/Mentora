import React from "react";
import Link from "next/link";
import { constructMetadata, SITE_URL, SHARED_JSONLD_GRAPH } from "@/lib/seo";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";

export const metadata = constructMetadata({
  title: "JARVIS AI: Voice & Study Assistant",
  description:
    "Meet JARVIS by Learning Allied: a unified AI voice and text assistant for study planning, goal tracking, proof-of-work execution, and Socratic learning.",
  path: "/jarvis-ai",
  keywords: [
    "JARVIS AI",
    "Learning Allied JARVIS",
    "AI study assistant",
    "AI voice tutor",
    "AI study planner",
    "personal AI assistant for students",
  ],
});

const JARVIS_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    SHARED_JSONLD_GRAPH.softwareApplication,
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/jarvis-ai#webpage`,
      url: `${SITE_URL}/jarvis-ai`,
      name: "JARVIS AI — Personal Voice & Execution Assistant | Learning Allied",
      description:
        "JARVIS connects live natural voice, persistent text chat, study plans, goals, and proof-of-work continuity inside Learning Allied.",
      isPartOf: { "@id": `${SITE_URL}/#website` },
    },
    {
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "What is JARVIS in Learning Allied?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "JARVIS is Learning Allied's personal AI voice and text assistant that connects your conversations, study plans, goals, and commitments in one continuous workspace.",
          },
        },
        {
          "@type": "Question",
          name: "Does JARVIS support both voice and text?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. You can talk to JARVIS in real time using natural AI voices or switch seamlessly to text chat within the same unified session.",
          },
        },
        {
          "@type": "Question",
          name: "Can I use JARVIS with Learning Allied's study tools?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. Once signed in, JARVIS integrates with your Learning Allied study plans, milestones, recommendations, and workspace tools.",
          },
        },
      ],
    },
  ],
};

const JARVIS_PILLARS = [
  {
    num: "01",
    title: "Unified Voice & Text Continuity",
    badge: "Natural AI Voice",
    desc: "Start speaking with JARVIS using natural AI voices and continue the exact same conversation in text without losing context, goals, or previous decisions.",
  },
  {
    num: "02",
    title: "Actionable Plans & Proof of Work",
    badge: "Execution Engine",
    desc: "JARVIS does not stop at advice. It helps create structured study plans, add milestones, track daily commitments, and surface what needs your focus next.",
  },
  {
    num: "03",
    title: "Hydrogen 4 + Groq Failover",
    badge: "High Availability",
    desc: "Powered by Gemini 4 Hydrogen for deep reasoning and tool orchestration, with automatic failover to Groq's OpenAI models for dependable responsiveness.",
  },
  {
    num: "04",
    title: "Private Student-First Design",
    badge: "Tenant Isolated",
    desc: "Your personal JARVIS sessions, plans, and study progress remain strictly isolated to your authenticated Learning Allied account.",
  },
];

export default function JarvisAiPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JARVIS_JSON_LD) }}
      />
      <PublicNavbar />

      <main className="how-it-works-page">
        <section className="ui-section how-hero">
          <div className="wrap">
            <div className="how-hero-content text-center" style={{ maxWidth: "820px", margin: "0 auto" }}>
              <span className="how-badge">JARVIS by Learning Allied</span>
              <h1 className="how-title" style={{ fontSize: "2.75rem", lineHeight: "1.2", margin: "16px 0 20px" }}>
                Your Personal AI Voice &amp; Study Execution Assistant
              </h1>
              <p className="how-subtitle" style={{ fontSize: "1.15rem", color: "var(--text-secondary, #A3A3A3)", lineHeight: "1.6" }}>
                JARVIS brings together natural AI voice conversations, persistent chat memory, structured study plans, and daily accountability inside Learning Allied.
              </p>
              <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap", marginTop: "28px" }}>
                <Link href="/jarvis" className="btn-primary">
                  Open JARVIS Workspace
                </Link>
                <Link href="/signup" className="btn-secondary">
                  Create Free Account
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="ui-section">
          <div className="wrap">
            <div className="arch-grid">
              {JARVIS_PILLARS.map((item) => (
                <article key={item.num} className="arch-card">
                  <div className="arch-card-head">
                    <span className="arch-num">{item.num}</span>
                    <span className="arch-badge">{item.badge}</span>
                  </div>
                  <h2 className="arch-title">{item.title}</h2>
                  <p className="arch-desc">{item.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="ui-section">
          <div className="wrap" style={{ maxWidth: "820px", margin: "0 auto" }}>
            <h2 style={{ fontSize: "1.75rem", marginBottom: "16px" }}>Frequently Asked Questions about JARVIS</h2>
            <div style={{ display: "grid", gap: "16px" }}>
              <div>
                <h3 style={{ fontSize: "1.1rem", marginBottom: "6px" }}>What is JARVIS in Learning Allied?</h3>
                <p style={{ color: "var(--text-secondary, #A3A3A3)", lineHeight: "1.6" }}>
                  JARVIS is Learning Allied&apos;s personal AI assistant designed to connect voice conversations, text chat, study plans, goals, and daily commitments in one continuous workspace.
                </p>
              </div>
              <div>
                <h3 style={{ fontSize: "1.1rem", marginBottom: "6px" }}>Does JARVIS support natural AI voice and text together?</h3>
                <p style={{ color: "var(--text-secondary, #A3A3A3)", lineHeight: "1.6" }}>
                  Yes. JARVIS uses real-time Gemini Live natural voices alongside text chat so you can talk hands-free or type without losing your session history.
                </p>
              </div>
              <div>
                <h3 style={{ fontSize: "1.1rem", marginBottom: "6px" }}>Can I use JARVIS with Learning Allied&apos;s study tools?</h3>
                <p style={{ color: "var(--text-secondary, #A3A3A3)", lineHeight: "1.6" }}>
                  Yes. Once signed in, JARVIS integrates with your Learning Allied plans, milestones, recommendations, and workspace tools.
                </p>
              </div>
            </div>

            <div style={{ marginTop: "32px", paddingTop: "24px", borderTop: "1px solid var(--border-subtle, rgba(255,255,255,0.1))" }}>
              <h2 style={{ fontSize: "1.25rem", marginBottom: "12px" }}>Explore Connected Learning Allied Tools</h2>
              <ul style={{ display: "flex", gap: "16px", flexWrap: "wrap", listStyle: "none", padding: 0, margin: 0 }}>
                <li><Link href="/how-it-works">How Learning Allied Works</Link></li>
                <li><Link href="/notebook">Visual Thinking Notebook</Link></li>
                <li><Link href="/course">Courses &amp; Code Studio</Link></li>
                <li><Link href="/blog">Study Guides &amp; Blog</Link></li>
                <li><a href="https://study.learningallied.world">Learning Allied Study</a></li>
              </ul>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </>
  );
}
