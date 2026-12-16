import React from "react";
import { constructMetadata } from "@/lib/seo";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { CrossOriginLink } from "@/components/CrossOriginLink";
import { BlogArticlesExplorer } from "@/components/blog/BlogArticlesExplorer";

export const metadata = constructMetadata({
  title: "Study Guides & Learning Science Blog",
  description:
    "Evidence-based study guides, exam preparation blueprints, and cognitive learning techniques for JEE, NEET, CBSE, and Maharashtra State Board students.",
  path: "/blog",
});

const ARTICLES = [
  {
    slug: "free-ai-mock-interview-live-practice-guide",
    title: "Free AI Mock Interview & Live Practice Guide for Students",
    category: "AI in Education",
    readTime: "7 min read",
    desc: "How students and freshers can practice job interviews, oral vivas, and technical explanations with instant 0–100 AI feedback for free.",
    date: "December 2026",
  },
  {
    slug: "how-to-make-a-jee-study-plan",
    title: "JEE Study Plan: How to Make One (with a Timetable)",
    category: "Exam Preparation",
    readTime: "9 min read",
    desc: "Step-by-step guide to building a realistic JEE Main and Advanced timetable with high-weightage chapters, mock test frequency, and revision intervals.",
    date: "August 2026",
  },
  {
    slug: "how-to-study-smarter-using-ai",
    title: "How to Study Smarter Using AI: 7 Cognitive Rules for Students",
    category: "AI in Education",
    readTime: "8 min read",
    desc: "Why copying homework answers from ChatGPT degrades exam problem-solving stamina, and how to use Socratic AI to build permanent conceptual mastery.",
    date: "November 2026",
  },
  {
    slug: "active-recall-spaced-repetition-guide",
    title: "Active Recall & Spaced Repetition: The Science of Exam Retention",
    category: "Study Techniques",
    readTime: "10 min read",
    desc: "How the Testing Effect and the Ebbinghaus forgetting curve can cut your revision time in half while doubling test-day recall in Physics and Biology.",
    date: "November 2026",
  },
  {
    slug: "cbse-class-12-board-study-strategy",
    title: "CBSE Class 12 Board Strategy: Balancing NCERT with Competitive Prep",
    category: "Exam Preparation",
    readTime: "11 min read",
    desc: "How to master CBSE 5-mark derivation rubrics, NCERT exemplars, and competitive numerical speed simultaneously without burning out.",
    date: "November 2026",
  },
];

const CATEGORIES = [
  "All Articles",
  "Study Techniques",
  "AI in Education",
  "Exam Preparation",
];

export default function BlogHubPage() {
  return (
    <>
      <PublicNavbar />

      <main id="main" className="editorial-page">
        {/* Hero */}
        <section className="page-hero">
          <div className="wrap">
            <p className="ui-eyebrow">Learning Allied Knowledge Hub</p>
            <h1 className="ui-display page-hero-title">
              Educational Guides &amp; Learning Science
            </h1>
            <p className="ui-lede page-hero-lede">
              Practical, evidence-based blueprints to help ambitious students study smarter, understand difficult concepts from first principles, and retain knowledge under exam pressure.
            </p>
          </div>
        </section>

        <BlogArticlesExplorer articles={ARTICLES} categories={CATEGORIES} />

        {/* Dedicated Landing Pages Callout */}
        <section className="ui-section editorial-divider">
          <div className="wrap">
            <div className="editorial-grid">
              <div className="editorial-label">
                <span className="ui-kicker">Curricular Deep Dives</span>
              </div>
              <div className="editorial-prose">
                <h2 className="editorial-headline">
                  Specialized Exam Preparation Hubs
                </h2>
                <div className="blog-hubs-grid">
                  <CrossOriginLink product="study" path="/jee-preparation" className="blog-hub-card">
                    <h3>JEE Main &amp; Advanced</h3>
                    <p>Physics, Chemistry, and Math chapter-wise practice and AI tutoring.</p>
                    <span className="blog-hub-arrow">Open JEE Hub &rarr;</span>
                  </CrossOriginLink>
                  <CrossOriginLink product="study" path="/neet-preparation" className="blog-hub-card">
                    <h3>NEET UG Medical</h3>
                    <p>NCERT Biology line-by-line active recall and physics numerical drills.</p>
                    <span className="blog-hub-arrow">Open NEET Hub &rarr;</span>
                  </CrossOriginLink>
                  <CrossOriginLink product="study" path="/cbse-board" className="blog-hub-card">
                    <h3>CBSE Class 9–12</h3>
                    <p>NCERT-aligned practice, derivations, and board marking schemes.</p>
                    <span className="blog-hub-arrow">Open CBSE Hub &rarr;</span>
                  </CrossOriginLink>
                  <CrossOriginLink product="study" path="/maharashtra-board" className="blog-hub-card">
                    <h3>Maharashtra State Board</h3>
                    <p>Balbharati textbook aligned practice for SSC and HSC Science.</p>
                    <span className="blog-hub-arrow">Open State Board Hub &rarr;</span>
                  </CrossOriginLink>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </>
  );
}
