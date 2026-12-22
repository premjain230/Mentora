"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  getMainOrigin,
  getStudyOrigin,
  isStudyHost,
} from "@/lib/workspace/host";

export function PublicNavbar({
  variant,
}: {
  variant?: "main" | "study";
}) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [clientHost, setClientHost] = useState<string>("");
  const [isLightMode, setIsLightMode] = useState<boolean>(true);

  useEffect(() => {
    setClientHost(window.location.host);
    const readTheme = () =>
      setIsLightMode(document.documentElement.classList.contains("light-mode"));
    readTheme();
    const obs = new MutationObserver(readTheme);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => obs.disconnect();
  }, []);

  const toggleTheme = () => {
    const nextLight = !document.documentElement.classList.contains("light-mode");
    document.documentElement.classList.toggle("light-mode", nextLight);
    try {
      localStorage.setItem("learning-allied-theme", nextLight ? "light" : "dark");
    } catch {
      // ignore storage errors
    }
    setIsLightMode(nextLight);
  };

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const isStudy = variant ? variant === "study" : isStudyHost(clientHost);
  const studyOrigin = getStudyOrigin(clientHost);
  const mainOrigin = getMainOrigin(clientHost);

  return (
    <>
      <header className="nav-wrap">
        <div className="wrap nav">
          <Link href="/" className="nav-brand">
            <img
              src="/learningallied-white.svg"
              alt={isStudy ? "Learning Allied Study logo" : "Learning Allied logo"}
              className="logo-for-dark"
              width={30}
              height={30}
            />
            <img
              src="/learningallied-black.svg"
              alt={isStudy ? "Learning Allied Study logo" : "Learning Allied logo"}
              className="logo-for-light"
              width={30}
              height={30}
            />
            <span className="nav-brand-title">
              {isStudy ? "Learning Allied Study" : "Learning Allied"}
            </span>
          </Link>

          {isStudy ? (
            <nav className="nav-links" aria-label="Study navigation">
              <Link href="/#learning-hub" className="nav-link">Learning Hub</Link>
              <Link href="/#arena" className="nav-link">Arena</Link>
              <Link href="/#ai-tutor" className="nav-link">AI Tutor</Link>
              <Link href="/#curricula" className="nav-link">Curricula</Link>
              <Link href="/#how-it-works" className="nav-link">How It Works</Link>
              <a href={mainOrigin} className="nav-link">Workspace ↗</a>
            </nav>
          ) : (
            <nav className="nav-links" aria-label="Primary">
              <Link href="/build" className="nav-link" aria-current={pathname === "/build" ? "page" : undefined}>Build</Link>
              <a href={`${mainOrigin}/skills`} className="nav-link" aria-current={pathname?.startsWith("/skills") ? "page" : undefined}>Skills</a>
              <Link href="/#workspace" className="nav-link">Features</Link>
              <Link href="/how-it-works" className="nav-link" aria-current={pathname === "/how-it-works" ? "page" : undefined}>How It Works</Link>
              <Link href="/about" className="nav-link" aria-current={pathname === "/about" ? "page" : undefined}>About</Link>
              <a href={studyOrigin} className="nav-link">Study ↗</a>
            </nav>
          )}

          <div className="nav-actions">
            <button
              type="button"
              className="theme-toggle"
              aria-label={isLightMode ? "Switch to dark mode" : "Switch to light mode"}
              title={isLightMode ? "Dark mode" : "Light mode"}
              onClick={toggleTheme}
            >
              {isLightMode ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              )}
            </button>
            <Link href="/login" className="btn btn-secondary">
              Log in
            </Link>
            <Link href="/signup" className="btn btn-primary">
              {isStudy ? "Start learning" : "Start free"}
            </Link>
            <button
              type="button"
              className="mnav-btn"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <div
        className={`mnav-overlay ${mobileMenuOpen ? "open" : ""}`}
        onClick={() => setMobileMenuOpen(false)}
      />
      <aside className={`mnav-panel ${mobileMenuOpen ? "open" : ""}`} aria-label="Mobile navigation">
        <div className="mnav-head">
          <Link href="/" className="mnav-brand" onClick={() => setMobileMenuOpen(false)}>
            <img src="/learningallied-white.svg" alt="" className="logo-for-dark" width={26} height={26} />
            <img src="/learningallied-black.svg" alt="" className="logo-for-light" width={26} height={26} />
            <span>{isStudy ? "Learning Allied Study" : "Learning Allied"}</span>
          </Link>
          <button
            type="button"
            className="mnav-close"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        {isStudy ? (
          <nav className="mnav-links">
            <div className="mnav-label">Learning Allied Study</div>
            <Link href="/#learning-hub" onClick={() => setMobileMenuOpen(false)}>Learning Hub</Link>
            <Link href="/#arena" onClick={() => setMobileMenuOpen(false)}>Arena &amp; Interactive Quizzes</Link>
            <Link href="/#ai-tutor" onClick={() => setMobileMenuOpen(false)}>Socratic AI Tutor</Link>
            <Link href="/#curricula" onClick={() => setMobileMenuOpen(false)}>Curriculum Discovery</Link>
            <Link href="/#how-it-works" onClick={() => setMobileMenuOpen(false)}>How It Works</Link>
            <div className="mnav-label">Study Guides &amp; Trust</div>
            <Link href="/best-ai-study-tools" onClick={() => setMobileMenuOpen(false)}>Best AI Study Tools</Link>
            <Link href="/for-parents" onClick={() => setMobileMenuOpen(false)}>For Parents &amp; Guardians</Link>
            <div className="mnav-label">Ecosystem</div>
            <a href={`${mainOrigin}/skills`} onClick={() => setMobileMenuOpen(false)}>Practical Skills &amp; Code Studio ↗</a>
            <a href={mainOrigin} onClick={() => setMobileMenuOpen(false)}>Main AI Workspace ↗</a>
            <Link href="/signup" className="mnav-cta" onClick={() => setMobileMenuOpen(false)}>Start learning free</Link>
            <Link href="/login" className="mnav-ghost" onClick={() => setMobileMenuOpen(false)}>Log in</Link>
          </nav>
        ) : (
          <nav className="mnav-links">
            <div className="mnav-label">Skills &amp; Interactive Labs</div>
            <a href={`${mainOrigin}/skills`} onClick={() => setMobileMenuOpen(false)}>Skills Hub (11 Categories)</a>
            <a href={`${mainOrigin}/skills/programming/web-development`} onClick={() => setMobileMenuOpen(false)}>Web Dev (HTML/CSS/JS)</a>
            <a href={`${mainOrigin}/skills/programming/python`} onClick={() => setMobileMenuOpen(false)}>Python Fundamentals</a>
            <div className="mnav-label">Universal Workspace</div>
            <Link href="/#workspace" onClick={() => setMobileMenuOpen(false)}>Research, Planning, Chat &amp; Library</Link>
            <Link href="/#audiences" onClick={() => setMobileMenuOpen(false)}>Who Uses Learning Allied</Link>
            <Link href="/#workflow" onClick={() => setMobileMenuOpen(false)}>Connected Workflow</Link>
            <div className="mnav-label">Products</div>
            <a href={studyOrigin} onClick={() => setMobileMenuOpen(false)}>Learning Allied Study ↗</a>
            <div className="mnav-label">Company</div>
            <Link href="/how-it-works" onClick={() => setMobileMenuOpen(false)}>How It Works</Link>
            <Link href="/blog" onClick={() => setMobileMenuOpen(false)}>Blog &amp; Guides</Link>
            <Link href="/about" onClick={() => setMobileMenuOpen(false)}>About Us</Link>
            <Link href="/founder" onClick={() => setMobileMenuOpen(false)}>Founder Story</Link>
            <Link href="/signup" className="mnav-cta" onClick={() => setMobileMenuOpen(false)}>Start free</Link>
            <Link href="/login" className="mnav-ghost" onClick={() => setMobileMenuOpen(false)}>Log in</Link>
          </nav>
        )}
      </aside>
    </>
  );
}
