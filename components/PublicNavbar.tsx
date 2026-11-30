"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function PublicNavbar() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  return (
    <>
      <header className="nav-wrap">
        <div className="wrap nav">
          <Link href="/" className="nav-brand">
            <img
              src="/learningallied-white.svg"
              alt="Learning Allied logo"
              className="logo-for-dark"
              width={30}
              height={30}
            />
            <img
              src="/learningallied-black.svg"
              alt="Learning Allied logo"
              className="logo-for-light"
              width={30}
              height={30}
            />
            <span className="nav-brand-title">Learning Allied</span>
          </Link>

          <nav className="nav-links" aria-label="Primary">
            <Link href="/#workspace" className="nav-link">Workspace</Link>
            <Link href="/study-overview" className="nav-link" aria-current={pathname === "/study-overview" ? "page" : undefined}>Study</Link>
            <Link href="/#curricula" className="nav-link">Curricula</Link>
            <Link href="/how-it-works" className="nav-link" aria-current={pathname === "/how-it-works" ? "page" : undefined}>How It Works</Link>
            <Link href="/blog" className="nav-link" aria-current={pathname?.startsWith("/blog") ? "page" : undefined}>Blog</Link>
            <Link href="/about" className="nav-link" aria-current={pathname === "/about" ? "page" : undefined}>About</Link>
          </nav>

          <div className="nav-actions">
            <Link href="/login" className="btn btn-secondary">
              Log in
            </Link>
            <Link href="/signup" className="btn btn-primary">
              Start free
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
            <span>Learning Allied</span>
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
        <nav className="mnav-links">
          <div className="mnav-label">Workspace</div>
          <Link href="/#workspace" onClick={() => setMobileMenuOpen(false)}>AI Research, Planning &amp; Chat</Link>
          <Link href="/study-overview" onClick={() => setMobileMenuOpen(false)}>Learning Allied Study</Link>
          <Link href="/#curricula" onClick={() => setMobileMenuOpen(false)}>All Curricula (15+ Countries)</Link>
          <div className="mnav-label">Resources</div>
          <Link href="/how-it-works" onClick={() => setMobileMenuOpen(false)}>How It Works</Link>
          <Link href="/best-ai-study-tools" onClick={() => setMobileMenuOpen(false)}>Best AI Study Tools</Link>
          <Link href="/for-parents" onClick={() => setMobileMenuOpen(false)}>For Parents &amp; Guardians</Link>
          <div className="mnav-label">Company</div>
          <Link href="/blog" onClick={() => setMobileMenuOpen(false)}>Blog &amp; Guides</Link>
          <Link href="/about" onClick={() => setMobileMenuOpen(false)}>About Us</Link>
          <Link href="/founder" onClick={() => setMobileMenuOpen(false)}>Founder Story</Link>
          <Link href="/signup" className="mnav-cta" onClick={() => setMobileMenuOpen(false)}>Start free</Link>
          <Link href="/login" className="mnav-ghost" onClick={() => setMobileMenuOpen(false)}>Log in</Link>
        </nav>
      </aside>
    </>
  );
}
