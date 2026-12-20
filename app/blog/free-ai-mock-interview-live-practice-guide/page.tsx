import React from "react";
import Link from "next/link";
import { constructMetadata, SHARED_JSONLD_GRAPH, createArticleJsonLd } from "@/lib/seo";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { FaqAccordion } from "@/components/FaqAccordion";

export const metadata = constructMetadata({
  title: "Free AI Mock Interview & Practice Guide",
  description:
    "How students and freshers can practice job interviews, oral vivas, and technical explanations with instant 0-100 AI feedback for free.",
  path: "/blog/free-ai-mock-interview-live-practice-guide",
  type: "article",
});

const FAQ_ITEMS = [
  {
    q: "How does AI mock interview practice improve confidence?",
    a: "Practicing out loud under realistic follow-up questions forces active retrieval and exposes unclear reasoning before you enter a real interview or viva room.",
  },
  {
    q: "What should I focus on after receiving a practice score?",
    a: "Review your communication clarity, reasoning quality, and specific areas for improvement, then immediately re-run the same scenario at a higher difficulty.",
  },
  {
    q: "Can I share my practice feedback with a mentor or study partner?",
    a: "Yes. On Learning Allied, you can share verified Live Practice scorecards directly in friend messages or copy a summary link to review with peers.",
  },
];

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    SHARED_JSONLD_GRAPH.organization,
    SHARED_JSONLD_GRAPH.founder,
    createArticleJsonLd({
      title: "Free AI Mock Interview & Live Practice Guide for Students",
      description:
        "How students and freshers can practice job interviews, oral vivas, and technical explanations with instant 0-100 AI feedback for free.",
      path: "/blog/free-ai-mock-interview-live-practice-guide",
      datePublished: "2026-12-16",
      dateModified: "2026-12-16",
    }),
  ],
};

export default function FreeAiMockInterviewGuidePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <PublicNavbar />

      <main id="main" className="editorial-page">
        <section className="page-hero">
          <div className="wrap">
            <div className="seo-badge-row">
              <span className="seo-badge">Career &amp; Viva Prep</span>
              <span className="seo-badge">7 min read</span>
            </div>
            <h1 className="ui-display page-hero-title">
              Free AI Mock Interview &amp; Live Practice Guide for Students
            </h1>
            <p className="ui-lede page-hero-lede">
              Reading notes silently creates an illusion of mastery. Speaking your reasoning aloud against adaptive follow-up questions turns passive knowledge into interview-ready fluency.
            </p>
          </div>
        </section>

        <section className="ui-section editorial-divider">
          <div className="wrap editorial-prose">
            <h2>1. Why Silent Revision Fails in Interviews and Vivas</h2>
            <p>
              In placement interviews, oral vivas, and technical screenings, you are graded on how clearly you structure an answer under pressure—not on whether you recognize a definition on paper.
            </p>

            <h2>2. The 3-Round Live Practice Loop</h2>
            <ul>
              <li>
                <strong>Round 1 — Baseline Run:</strong> Pick your exact objective (e.g., <em>Backend Intern System Design</em> or <em>Class 12 Physics Viva</em>) and complete a full simulation without looking at notes.
              </li>
              <li>
                <strong>Round 2 — Targeted Fix:</strong> Inspect the rubric breakdown (Communication Clarity, Reasoning Quality, Subject Knowledge) and fix the top 2 weak spots.
              </li>
              <li>
                <strong>Round 3 — Realistic Pressure Test:</strong> Re-run at higher difficulty, or practice speaking naturally with the <Link href="/chat">AI Voice Tutor</Link>.
              </li>
            </ul>

            <h2>3. Practice with Friends for Faster Feedback</h2>
            <p>
              Accountability doubles consistency. Share your verified scorecard in <Link href="/messages">Messages</Link> or collaborate inside a <Link href="/collab">Shared Space</Link> to compare reasoning with a study partner.
            </p>

            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 28 }}>
              <Link href="/crucible" className="btn btn-primary">
                Try Live Practice Free
              </Link>
              <Link href="/chat" className="btn btn-ghost">
                Talk with AI Voice Tutor
              </Link>
            </div>
          </div>
        </section>

        <section className="ui-section editorial-divider">
          <div className="wrap">
            <h2 className="ui-h2" style={{ marginBottom: 16 }}>Frequently Asked Questions</h2>
            <FaqAccordion items={FAQ_ITEMS} />

            <h2 className="ui-h2" style={{ marginTop: 40, marginBottom: 12 }}>Related Guides &amp; Practice Tracks</h2>
            <ul>
              <li><Link href="/jarvis-ai">JARVIS AI: Voice &amp; Study Execution Assistant</Link></li>
              <li><Link href="/skills">Interactive Skills Hub (Python, Web Dev, Career &amp; More)</Link></li>
              <li><Link href="/blog/how-to-study-smarter-using-ai">How to Study Smarter Using AI: 7 Cognitive Rules for Students</Link></li>
              <li><Link href="/blog/active-recall-spaced-repetition-guide">Active Recall &amp; Spaced Repetition: The Science of Exam Retention</Link></li>
              <li><Link href="/blog">Browse All Study Guides</Link></li>
            </ul>
          </div>
        </section>
      </main>

      <PublicFooter />
    </>
  );
}
