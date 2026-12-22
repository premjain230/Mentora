import React from "react";
import Link from "next/link";
import { constructMetadata, SITE_URL, SHARED_JSONLD_GRAPH } from "../lib/seo";
import { CrossOriginLink } from "../components/CrossOriginLink";
import { PublicNavbar } from "../components/PublicNavbar";
import { PublicFooter } from "../components/PublicFooter";
import "@/css/landing-sky.css";

export const metadata = constructMetadata({
  title: "Learning Allied — Universal AI Workspace to Think, Build & Prove",
  description:
    "One universal AI workspace uniting Deep Research, Planning, AI Chat & Jarvis, Live Practice, Proof-of-Work resumes, Shared War Rooms, and Build Studio (/build).",
  path: "/",
});

const FEATURES = [
  {
    tag: "Build Studio · /build",
    title: "Code in English (or Any Language)",
    desc: "Describe your app in Hindi, Spanish, English, or any language — compile into real, editable HTML/CSS/JS with live preview and GitHub deploy.",
    href: "/chat?mode=jarvis&build=1",
    cta: "Build in Jarvis AI →",
  },
  {
    tag: "Verified Career Proof",
    title: "Proof-of-Work Resume & QR",
    desc: "Replace generic PDFs with a live verified link & QR code showing shipped projects, Defended Live badges, and Crucible scores.",
    href: "/signup",
    cta: "Claim your @handle →",
  },
  {
    tag: "Live Practice · /crucible",
    title: "Rehearse High-Stakes Moments",
    desc: "Bug-hunt interviews, salary negotiations, investor pitches, awkward conversations, and bad-call replays with honest AI scoring.",
    href: "/crucible",
    cta: "Start Live Practice →",
  },
  {
    tag: "Daily Momentum · /home",
    title: "Focus Launcher & Skill Decay",
    desc: "Pick 10m/25m/60m and energy level to launch one high-leverage micro-step — with Big Day readiness tapers and Skill Decay refreshers.",
    href: "/home",
    cta: "Open Dashboard →",
  },
  {
    tag: "AI Research & Chat",
    title: "Source Receipts & Clarity Toolkit",
    desc: "No-Spoiler Coach, Keep My Voice, Red-Team Mode, 3-Takeaway Noise Filter, Evidence Strength Meter, and Before-You-Send tone checks.",
    href: "/chat",
    cta: "Open AI Chat →",
  },
  {
    tag: "Shared War Rooms · /collab",
    title: "Async Team Collaboration",
    desc: "Shared research, plans, Decision Journals, 25m silent focus timers, weekly blocker pulses, and 1-click Mentor Handoff Packets.",
    href: "/collab",
    cta: "Open War Rooms →",
  },
];

const INTEGRATIONS = [
  "Build Studio",
  "GitHub Repos",
  "Custom Domains",
  "AI Chat",
  "Jarvis Mode",
  "Live Practice",
  "Proof of Work",
  "Mental Models",
  "Shared War Rooms",
];

const FAQ_ITEMS = [
  {
    q: "How does Build Studio (/build) work?",
    a: "Write your website or app idea in plain English — or any language you think fastest in. Build Studio compiles it into real, editable HTML, CSS, and JavaScript with live desktop/mobile preview, custom domain preview (like learningallied.world/you-appname), and 1-click GitHub deploy instructions.",
  },
  {
    q: "Can I still write real code and connect my own GitHub repo?",
    a: "Yes. Toggle between 'English / Any Language' and 'Real HTML/CSS/JS' anytime, attach your GitHub repository URL and custom domain, and export clean index.html + push commands.",
  },
  {
    q: "Does English-to-Code work inside AI Chat and Jarvis too?",
    a: "Yes. Both /chat (via Toolkit) and /jarvis include the Build Studio extension so you can turn any idea into a live app right from your conversation.",
  },
  {
    q: "Is Learning Allied free to start?",
    a: "Yes. You can try Build Studio immediately without signing up, or create a free account to unlock AI compilation, Proof-of-Work resumes, Research, Planning, and Live Practice.",
  },
];

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    SHARED_JSONLD_GRAPH.organization,
    SHARED_JSONLD_GRAPH.founder,
    SHARED_JSONLD_GRAPH.website,
    SHARED_JSONLD_GRAPH.softwareApplication,
    {
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#faq`,
      mainEntity: FAQ_ITEMS.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <PublicNavbar variant="main" />

      <main id="main" className="sky-page">
        {/* ── AIRY SKY-BLUE HERO (Inspired by clean natural-language design) ─── */}
        <section className="sky-hero" aria-labelledby="hero-heading">
          {/* Subtle dashed cloud silhouettes */}
          <svg className="sky-cloud sky-cloud-left" viewBox="0 0 220 90" fill="none" aria-hidden="true">
            <path
              d="M35 72h150c18 0 30-11 30-26 0-14-10-25-24-26C184 8 171 2 156 2c-15 0-28 8-34 20-5-3-11-5-18-5-17 0-31 12-34 28C57 46 46 57 46 70"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth="1.8"
              strokeDasharray="5 5"
            />
          </svg>
          <svg className="sky-cloud sky-cloud-right" viewBox="0 0 240 100" fill="none" aria-hidden="true">
            <path
              d="M28 78h178c18 0 30-12 30-27 0-15-11-26-26-27C201 10 187 2 170 2c-18 0-34 10-41 24-6-3-13-5-21-5-19 0-34 13-37 30C56 52 43 64 43 78"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth="1.8"
              strokeDasharray="5 5"
            />
          </svg>

          <div className="sky-wrap">
            <div className="sky-pill">
              <span>✨ New feature:</span>
              <span>Build Studio (/build) — code apps in plain English or any language</span>
            </div>

            <h1 id="hero-heading" className="sky-title">
              Think bigger.
              <br />
              Ship faster.
            </h1>

            <p className="sky-sub">
              One universal AI workspace to research with real sources, plan smarter, rehearse
              high-stakes moments, prove your skills globally — and build apps in plain English
              with <strong>Build Studio</strong>.
            </p>

            <div className="sky-ctas">
              <Link href="/signup" className="sky-btn-primary">
                <span>Start Free Workspace →</span>
              </Link>
              <Link href="/chat?mode=jarvis&build=1" className="sky-btn-secondary">
                <span>Try Build in Jarvis</span>
              </Link>
            </div>

            <div className="sky-caption">
              Free to start · Research, Planning, AI Chat, Jarvis, Live Practice &amp; Build Studio in one place
            </div>

            {/* Floating Browser Preview Mockup */}
            <div className="sky-mock-stage">
              <div className="sky-browser">
                <div className="sky-browser-bar">
                  <span className="sky-dot" style={{ background: "#ef4444" }} />
                  <span className="sky-dot" style={{ background: "#f59e0b" }} />
                  <span className="sky-dot" style={{ background: "#10b981" }} />
                  <span className="sky-url">learningallied.world/home</span>
                </div>
                <div className="sky-browser-body">
                  <div className="sky-browser-side">
                    <div className="sky-side-item is-active">🏠 Home &amp; Focus</div>
                    <div className="sky-side-item">💬 AI Chat &amp; Jarvis</div>
                    <div className="sky-side-item">✨ Build Studio</div>
                    <div className="sky-side-item">🎯 Live Practice</div>
                    <div className="sky-side-item">✓ Proof of Work</div>
                  </div>
                  <div className="sky-browser-main">
                    <div style={{ display: "inline-block", fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: "#dbeafe", color: "#1d4ed8", marginBottom: 10 }}>
                      Universal AI Workspace · Everything Connected
                    </div>
                    <h2 style={{ margin: "0 0 8px", fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: "#0f172a" }}>
                      Today&apos;s high-leverage focus
                    </h2>
                    <div style={{ display: "flex", gap: 8, fontSize: 12, color: "#475569", marginBottom: 16 }}>
                      <span>Momentum: <strong style={{ color: "#2563eb" }}>86% (14d)</strong></span>
                      <span>·</span>
                      <span>Live Proof: <strong>Verified + QR</strong></span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13.5, color: "#1e293b" }}>
                      <div>☑ Deep Research cited with live source receipts</div>
                      <div>☑ Build Studio app shipped in plain English + GitHub</div>
                      <div>☑ Live interview rehearsed with real-time scoring</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Floating "You asked → Done" Bubble */}
              <div className="sky-float-bubble">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#0f172a" }}>One workspace</span>
                  <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 999, background: "#dbeafe", color: "#1d4ed8" }}>
                    Connected
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: "#475569" }}>
                  Research a topic, build a roadmap, rehearse your pitch, or launch an app in{" "}
                  <strong>/build</strong> — without switching tabs.
                </p>
              </div>

              {/* App Dock */}
              <div className="sky-dock" aria-label="Quick app shortcuts">
                <Link href="/chat?mode=jarvis&build=1" className="sky-dock-item is-main" title="Build in Jarvis AI">✦</Link>
                <Link href="/chat" className="sky-dock-item" title="AI Chat">💬</Link>
                <Link href="/jarvis" className="sky-dock-item" title="Jarvis">⚡</Link>
                <Link href="/crucible" className="sky-dock-item" title="Live Practice">🎯</Link>
                <Link href="/collab" className="sky-dock-item" title="War Rooms">🤝</Link>
              </div>
            </div>
          </div>
        </section>

        {/* ── WORKS WITH STRIP ───────────────────────────────────────────────── */}
        <section className="sky-strip" aria-label="Ecosystem integrations">
          <div className="sky-strip-inner">
            <div className="sky-strip-label">
              One workspace connecting natural language, real code &amp; global growth.
            </div>
            <div className="sky-strip-logos">
              {INTEGRATIONS.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
        </section>

        {/* ── DEEP BLUE "THE SHIFT" STATEMENT BAND ───────────────────────────── */}
        <section className="sky-shift" aria-label="The shift">
          <div className="sky-shift-wrap">
            <div className="sky-shift-eyebrow">The shift</div>
            <p className="sky-shift-headline">
              Most tools trap you in isolated tabs. Learning Allied brings everything together.{" "}
              <span className="sky-shift-muted">
                Research with real sources, build realistic plans, rehearse tough conversations,
                ship apps in plain English with Build Studio, and share verified Proof of Work — all
                under one roof.
              </span>
            </p>
          </div>
        </section>

        {/* ── FEATURE GRID ───────────────────────────────────────────────────── */}
        <section id="workspace" className="sky-section">
          <div className="sky-wrap">
            <div style={{ maxWidth: 680 }}>
              <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "#2563eb", marginBottom: 8 }}>
                Everything Inside One Account
              </div>
              <h2 style={{ fontSize: "clamp(28px, 4vw, 42px)", fontWeight: 800, letterSpacing: "-0.03em", margin: "0 0 12px" }}>
                Built to solve real human problems, not just chat.
              </h2>
              <p style={{ fontSize: 16, color: "#475569", lineHeight: 1.6, margin: 0 }}>
                From building your first app in plain English to rehearsing salary negotiations and
                defending your projects live with a verified QR resume.
              </p>
            </div>

            <div className="sky-grid">
              {FEATURES.map((f) => (
                <Link key={f.title} href={f.href} className="sky-card">
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: "#2563eb", marginBottom: 8 }}>
                      {f.tag}
                    </div>
                    <h3 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 8px", color: "#0f172a" }}>
                      {f.title}
                    </h3>
                    <p style={{ fontSize: 14, color: "#475569", lineHeight: 1.6, margin: 0 }}>
                      {f.desc}
                    </p>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: "#2563eb", marginTop: 8 }}>
                    {f.cta}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ── COMPANION STUDY PRODUCT + FAQ ──────────────────────────────────── */}
        <section id="faq" className="sky-section sky-section-alt">
          <div className="sky-wrap">
            <div
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: 20,
                padding: "24px 28px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 16,
                flexWrap: "wrap",
                marginBottom: 48,
              }}
            >
              <div style={{ maxWidth: 620 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>
                  Dedicated Student Platform
                </div>
                <h3 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 800 }}>
                  Looking for Learning Allied Study?
                </h3>
                <p style={{ margin: 0, fontSize: 14.5, color: "#475569", lineHeight: 1.55 }}>
                  Students preparing for school boards and competitive exams can access Learning Hub,
                  Concept Mastery Arena, Socratic AI Tutor, and Spaced Review at{" "}
                  <strong>study.learningallied.world</strong>.
                </p>
              </div>
              <CrossOriginLink product="study" path="/" className="sky-btn-secondary">
                <span>Visit Study ↗</span>
              </CrossOriginLink>
            </div>

            <div style={{ maxWidth: 760, margin: "0 auto" }}>
              <h2 style={{ fontSize: "clamp(24px, 3vw, 34px)", fontWeight: 800, letterSpacing: "-0.02em", margin: "0 0 20px", textAlign: "center" }}>
                Frequently asked questions
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {FAQ_ITEMS.map((item) => (
                  <details
                    key={item.q}
                    style={{
                      background: "#ffffff",
                      border: "1px solid #e2e8f0",
                      borderRadius: 14,
                      padding: "14px 18px",
                    }}
                  >
                    <summary style={{ fontWeight: 700, fontSize: 15, cursor: "pointer", color: "#0f172a" }}>
                      {item.q}
                    </summary>
                    <p style={{ margin: "10px 0 0", fontSize: 14, color: "#475569", lineHeight: 1.6 }}>
                      {item.a}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── FINAL CTA ──────────────────────────────────────────────────────── */}
        <section className="sky-section" style={{ textAlign: "center" }}>
          <div className="sky-wrap" style={{ maxWidth: 680 }}>
            <h2 style={{ fontSize: "clamp(30px, 4.5vw, 48px)", fontWeight: 800, letterSpacing: "-0.03em", margin: "0 0 12px" }}>
              Bring your research, plans &amp; builds into one workspace.
            </h2>
            <p style={{ fontSize: 16, color: "#475569", margin: "0 0 26px" }}>
              Start free with AI Chat, Jarvis, Deep Research, Live Practice, Proof-of-Work resumes,
              and Build Studio.
            </p>
            <div className="sky-ctas">
              <Link href="/signup" className="sky-btn-primary">
                <span>Create Free Account →</span>
              </Link>
              <Link href="/chat?mode=jarvis&build=1" className="sky-btn-secondary">
                <span>Build in Jarvis AI</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter variant="main" />
    </>
  );
}
