import React from "react";
import Link from "next/link";
import { constructMetadata, SITE_URL, SHARED_JSONLD_GRAPH } from "@/lib/seo";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { CrossOriginLink } from "@/components/CrossOriginLink";

export const metadata = constructMetadata({
  title: "How Learning Allied Works",
  description:
    "See how Learning Allied connects Deep Research, human-approved Planning, Knowledge Library, Live Practice, Mental Model Builder, Action Digest, and interactive Skills.",
  path: "/how-it-works",
});

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    SHARED_JSONLD_GRAPH.organization,
    SHARED_JSONLD_GRAPH.founder,
    SHARED_JSONLD_GRAPH.softwareApplication,
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/how-it-works#webpage`,
      url: `${SITE_URL}/how-it-works`,
      name: "How Learning Allied Works — Connected AI Workspace Architecture",
      description:
        "Comprehensive guide to how Learning Allied's Research, Planning, Chat, Library, Live Practice, Mental Models, and Skills studios work together.",
      isPartOf: { "@id": `${SITE_URL}/#website` },
    },
  ],
};

const WORKSPACE_SYSTEMS = [
  {
    num: "01",
    title: "Project-Based Deep Research",
    subtitle: "Verified Sources & Citation Accountability",
    desc: "Every Research project maintains its own objective, overview, custom instructions, external and academic sources (including Crossref lookup), structured notes, and generated reports. Citations are validated against retrieved evidence so unverified claims are flagged rather than fabricated.",
    tags: ["Custom Instructions", "Crossref Lookup", "Cited Markdown Reports"],
  },
  {
    num: "02",
    title: "Structured Planning with Diff Approval",
    subtitle: "Roadmaps, Strategies, Schedules & Tasks",
    desc: "Choose from six structured plan templates—Roadmaps, Goal Plans, Schedules, Project Plans, Strategies, or Task Plans—with phases, milestones, and progress rollups. When AI suggests updates, they appear as explicit diffs that you approve or discard.",
    tags: ["6 Plan Templates", "Milestone Rollups", "Human-Approved Diffs"],
  },
  {
    num: "03",
    title: "General AI Chat & Central Knowledge Library",
    subtitle: "Zero-Duplicate Context Across Projects",
    desc: "Start open conversations in Chat with streaming multi-provider resilience, attach files from your Knowledge Library, and promote any promising thread into a Research project or Plan in one click. Upload PDFs, Word docs, spreadsheets, or Markdown once and link them anywhere.",
    tags: ["Thread Promotion", "Multi-Provider Resilience", "Central File Vault"],
  },
  {
    num: "04",
    title: "Live Practice & Mental Model Builder",
    subtitle: "Rehearse High-Stakes Moments & Map Complex Systems",
    desc: "Prepare for investor pitches, job or technical interviews, negotiations, sales calls, and academic vivas against Supportive, Realistic, or Adversarial AI counterparties (with optional voice mode). Or feed code, papers, and plans into Mental Model Builder for interactive diagrams, Socratic checks, and What-If explorations.",
    tags: ["Live Practice", "Interactive Diagrams", "What-If Explorations"],
  },
  {
    num: "05",
    title: "Action Digest & Collaborative Workspaces",
    subtitle: "Distill Sources & Execute Together",
    desc: "Use Action Digest to extract main ideas, findings, facts, and cross-resource connections from articles and links into organized collections. Share goals, resources, and sessions with teammates inside Collaborative Workspaces.",
    tags: ["Action Digest", "Cross-Resource Links", "Shared Workspaces"],
  },
  {
    num: "06",
    title: "Interactive Skills Hub & Code Studios",
    subtitle: "11 Skill Tracks with Live Browser Execution",
    desc: "Practice real-world skills across Programming (HTML, CSS, JavaScript, Python, SQL), AI & ML, Data Science, Cybersecurity, Prompt Engineering, No-Code & Automation, UI/UX, and Design—complete with in-browser code studios, an AI Mentor, and project portfolios.",
    tags: ["11 Skill Tracks", "Live Code Execution", "AI Coding Mentor"],
  },
];

const WORKFLOW_STEPS = [
  {
    step: "1",
    title: "Start from a question, document, or goal",
    desc: "Open General Chat for quick exploration, drop a link or paper into Action Digest, or create a dedicated Research or Planning project directly from your Dashboard.",
  },
  {
    step: "2",
    title: "Ground your work in real sources and files",
    desc: "Upload documents once into your Knowledge Library and link them across projects. Search verified academic and web sources and pin key evidence to your project notes.",
  },
  {
    step: "3",
    title: "Synthesize, map, and plan with full control",
    desc: "Generate cited Markdown reports, build visual Mental Models to stress-test your understanding, and turn insights into structured Plans where every AI edit requires your approval.",
  },
  {
    step: "4",
    title: "Rehearse, build skills, and collaborate",
    desc: "Step into Live Practice to rehearse pitches or interviews before the real meeting, sharpen technical execution in the Skills Code Studios, or invite collaborators into a shared workspace.",
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <PublicNavbar variant="main" />

      <main id="main" className="editorial-page">
        {/* Hero */}
        <section className="page-hero">
          <div className="wrap">
            <p className="ui-eyebrow">Workspace Architecture</p>
            <h1 className="ui-display page-hero-title">
              How Learning Allied Works
            </h1>
            <p className="ui-lede page-hero-lede">
              Instead of scattering prompts across disconnected tabs, Learning Allied connects
              Research, Planning, Chat, Knowledge Library, Live Practice, Mental Models, and
              Skills into one unified workflow.
            </p>
            <div className="page-hero-actions">
              <Link href="/signup" className="btn btn-primary btn-lg">
                Start free workspace
              </Link>
              <Link href="/about" className="btn btn-secondary btn-lg">
                About Learning Allied
              </Link>
            </div>
          </div>
        </section>

        {/* Core Systems */}
        <section className="ui-section">
          <div className="wrap">
            <div className="editorial-grid">
              <div className="editorial-label">
                <span className="ui-kicker">Core Systems</span>
              </div>
              <div className="editorial-prose">
                <h2 className="editorial-headline">
                  Six connected environments built for real work
                </h2>
                <p>
                  Every module in Learning Allied shares context through your central account and
                  Knowledge Library—so insights discovered in one place immediately power your
                  plans, diagrams, and practice sessions.
                </p>

                <div className="how-pillars-list">
                  {WORKSPACE_SYSTEMS.map((p) => (
                    <div key={p.num} className="how-pillar-card">
                      <div className="how-pillar-header">
                        <span className="how-pillar-num">{p.num}</span>
                        <div>
                          <h3 className="how-pillar-title">{p.title}</h3>
                          <div className="how-pillar-sub">{p.subtitle}</div>
                        </div>
                      </div>
                      <p className="how-pillar-desc">{p.desc}</p>
                      <div className="how-pillar-tags">
                        {p.tags.map((t, i) => (
                          <span key={i} className="how-pillar-tag">
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Workflow */}
        <section className="ui-section editorial-divider">
          <div className="wrap">
            <div className="editorial-grid">
              <div className="editorial-label">
                <span className="ui-kicker">End-to-End Flow</span>
              </div>
              <div className="editorial-prose">
                <h2 className="editorial-headline">
                  From initial curiosity to confident execution
                </h2>
                <div className="how-timeline">
                  {WORKFLOW_STEPS.map((item) => (
                    <div key={item.step} className="how-timeline-step">
                      <div className="how-step-badge">{item.step}</div>
                      <div className="how-step-content">
                        <h4>{item.title}</h4>
                        <p>{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Dedicated Companion Product */}
        <section className="ui-section editorial-divider">
          <div className="wrap">
            <div className="ws-companion-band">
              <div>
                <div className="land-eyebrow" style={{ marginBottom: 8 }}>
                  Dedicated Education Product
                </div>
                <h2 style={{ margin: "0 0 8px", fontSize: "clamp(20px, 2.2vw, 26px)" }}>
                  Are you a student looking for curriculum &amp; exam study?
                </h2>
                <p style={{ margin: 0, color: "var(--land-muted)", maxWidth: 640, lineHeight: 1.6, fontSize: 15 }}>
                  Our dedicated student platform—featuring Learning Hub, Concept Mastery Arena,
                  Socratic AI Tutor, Study Planner, and Spaced Review—lives on{" "}
                  <strong>study.learningallied.world</strong>.
                </p>
              </div>
              <CrossOriginLink product="study" path="/" className="btn btn-secondary">
                Visit study.learningallied.world ↗
              </CrossOriginLink>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="ui-section seo-cta-wrap">
          <div className="wrap">
            <div className="seo-cta-box">
              <div className="seo-cta-badge">Free to Start</div>
              <h2 className="seo-cta-heading">
                Ready to unify your research, planning, and skill building?
              </h2>
              <p className="seo-cta-text">
                Create a free workspace account with no credit card required and explore Research,
                Planning, Live Practice, Mental Models, and Skills.
              </p>
              <div className="seo-cta-buttons">
                <Link href="/signup" className="btn btn-primary btn-lg">
                  Create Free Workspace
                </Link>
                <Link href="/skills" className="btn btn-secondary btn-lg">
                  Explore Skills Hub
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter variant="main" />
    </>
  );
}
