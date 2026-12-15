import React from "react";
import Link from "next/link";
import { constructMetadata, SITE_URL, SHARED_JSONLD_GRAPH } from "../../lib/seo";
import { PublicNavbar } from "../../components/PublicNavbar";
import { PublicFooter } from "../../components/PublicFooter";
import { CrossOriginLink } from "../../components/CrossOriginLink";

export const metadata = constructMetadata({
  title: "Prem Jain — Founder of Learning Allied",
  description:
    "Prem Jain is the founder and lead architect of Learning Allied, a universal AI workspace for Deep Research, human-approved Planning, Live Practice, Mental Models, and interactive Skills.",
  path: "/founder",
  type: "article",
});

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    SHARED_JSONLD_GRAPH.organization,
    SHARED_JSONLD_GRAPH.founder,
    {
      "@type": "ProfilePage",
      "@id": `${SITE_URL}/founder#webpage`,
      url: `${SITE_URL}/founder`,
      name: "Prem Jain — Founder of Learning Allied",
      description:
        "Prem Jain is the founder and lead architect of Learning Allied, a universal AI workspace for research, planning, live practice, and practical skills.",
      mainEntity: { "@id": `${SITE_URL}/founder#person` },
      about: { "@id": `${SITE_URL}/founder#person` },
      isPartOf: { "@id": `${SITE_URL}/#website` },
    },
  ],
};

export default function FounderPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <PublicNavbar variant="main" />

      <main id="main" className="editorial-page">
        <article>
          {/* Hero */}
          <section className="page-hero">
            <div className="wrap">
              <p className="ui-eyebrow">Founder Profile</p>
              <h1 id="founder-title" className="ui-display page-hero-title">
                Prem Jain
              </h1>
              <p className="ui-lede page-hero-lede">
                Founder and lead architect of Learning Allied. Building an independent AI workspace
                designed around genuine understanding, verified research, human-approved planning,
                and hands-on mastery.
              </p>
              <div className="page-hero-actions">
                <Link href="/" className="btn btn-primary btn-lg">
                  Explore Learning Allied
                </Link>
                <Link href="/about" className="btn btn-secondary btn-lg">
                  About the platform
                </Link>
              </div>
            </div>
          </section>

          {/* Origin & Purpose */}
          <section className="ui-section">
            <div className="wrap">
              <div className="editorial-grid">
                <div className="editorial-label">
                  <span className="ui-kicker">Origin &amp; Vision</span>
                </div>
                <div className="editorial-prose">
                  <h2 className="editorial-headline">
                    Why I am building Learning Allied
                  </h2>
                  <p>
                    When generative AI became mainstream, almost every product converged on the same
                    pattern: a blank chat box that gives you instant, unverified answers and forgets
                    everything the moment you open a new tab. Whether you are a student trying to
                    understand a concept, a founder researching a market, or an engineer learning a
                    new stack, passive answer-dumping creates an illusion of progress without real
                    capability.
                  </p>
                  <p>
                    I started Learning Allied with a simple conviction:{" "}
                    <strong>AI should sharpen human thinking, not replace it.</strong> What began as
                    a Socratic study partner has grown into a full workspace on{" "}
                    <strong>learningallied.world</strong>—uniting source-backed Deep Research,
                    human-approved Planning, a central Knowledge Library, Live Practice simulations,
                    Mental Model diagrams, Action Digest, and interactive Coding &amp; Skill Studios.
                  </p>
                  <p>
                    At the same time, students preparing for school boards and competitive exams
                    still deserve a dedicated, distraction-free home—which is why{" "}
                    <CrossOriginLink product="study" path="/" className="editorial-link">
                      Learning Allied Study (study.learningallied.world)
                    </CrossOriginLink>{" "}
                    continues to serve them with Learning Hub, Concept Mastery Arena, Socratic AI
                    Tutor, and Spaced Review.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Engineering & Independence */}
          <section className="ui-section editorial-divider">
            <div className="wrap">
              <div className="editorial-grid">
                <div className="editorial-label">
                  <span className="ui-kicker">Builder Principles</span>
                </div>
                <div className="editorial-prose">
                  <h2 className="editorial-headline">
                    Independent, bootstrapped, and built for real work
                  </h2>
                  <p>
                    Building Learning Allied independently means every design choice is driven by
                    usefulness and reliability rather than engagement gimmicks. Citations in
                    Research are checked against retrieved sources; AI changes in Planning require
                    your explicit diff approval; and Skills Studios let you run real HTML, CSS,
                    JavaScript, Python, and SQL right in your browser.
                  </p>
                  <p>
                    I am always grateful for thoughtful feedback from researchers, builders,
                    founders, educators, and learners. You can explore how the workspace fits
                    together on the{" "}
                    <Link href="/how-it-works" className="editorial-link">
                      How It Works page
                    </Link>{" "}
                    or read our{" "}
                    <Link href="/about" className="editorial-link">
                      About page
                    </Link>
                    .
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Call to action */}
          <section className="ui-section">
            <div className="wrap">
              <div className="ui-panel home-cta">
                <h2>Start building in your own workspace</h2>
                <p>
                  Create a free account to explore Deep Research, structured Planning, Live Practice,
                  Mental Models, and interactive Skills.
                </p>
                <div className="hero-actions">
                  <Link href="/signup" className="btn btn-primary btn-lg">
                    Create free workspace
                  </Link>
                  <Link href="/login" className="btn btn-secondary btn-lg">
                    Log in
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </article>
      </main>

      <PublicFooter variant="main" />
    </>
  );
}
