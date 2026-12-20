"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CrossOriginLink } from "@/components/CrossOriginLink";
import {
  getMainOrigin,
  getStudyOrigin,
  isStudyHost,
} from "@/lib/workspace/host";

export function PublicFooter({
  variant,
}: {
  variant?: "main" | "study";
}) {
  const [clientHost, setClientHost] = useState<string>("");

  useEffect(() => {
    setClientHost(window.location.host);
  }, []);

  const isStudy = variant ? variant === "study" : isStudyHost(clientHost);
  const studyOrigin = getStudyOrigin(clientHost);
  const mainOrigin = getMainOrigin(clientHost);

  if (isStudy) {
    return (
      <footer className="site-footer">
        <div className="wrap">
          <div className="footer-grid">
            <div>
              <div className="footer-brand-row">
                <img src="/learningallied-white.svg" alt="Learning Allied Study" className="logo-for-dark" width={26} height={26} />
                <img src="/learningallied-black.svg" alt="Learning Allied Study" className="logo-for-light" width={26} height={26} />
                <span>Learning Allied Study</span>
              </div>
              <p className="footer-blurb">
                An AI-powered personal learning platform helping students understand deeply,
                practise intentionally, improve weak foundations, and master what they study.
              </p>
            </div>

            <div>
              <h4 className="footer-col-title">Study Experience</h4>
              <ul className="footer-links">
                <li><Link href="/learning-hub">Learning Hub</Link></li>
                <li><Link href="/arena">Concept Mastery Arena</Link></li>
                <li><Link href="/tutor">Socratic AI Tutor</Link></li>
                <li><Link href="/planner">Study Planner</Link></li>
                <li><Link href="/review">Spaced Review Queue</Link></li>
                <li><Link href="/quiz">Adaptive Practice Quiz</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="footer-col-title">Curricula &amp; Exams</h4>
              <ul className="footer-links">
                <li><Link href="/curriculum">All Global Curricula</Link></li>
                <li><Link href="/curriculum/us/us_ap">US: AP &amp; SAT Pathways</Link></li>
                <li><Link href="/curriculum/gb/gb_gcse">UK: GCSE &amp; A-Levels</Link></li>
                <li><Link href="/jee-preparation">India: JEE Main &amp; Advanced</Link></li>
                <li><Link href="/neet-preparation">India: NEET UG Medical</Link></li>
                <li><Link href="/cbse-board">India: CBSE Class 9–12</Link></li>
                <li><Link href="/maharashtra-board">India: Maharashtra Board</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="footer-col-title">Guides &amp; Trust</h4>
              <ul className="footer-links">
                <li><Link href="/best-ai-study-tools">Best AI Study Tools</Link></li>
                <li><Link href="/learning-allied-vs-chatgpt">Learning Allied vs ChatGPT</Link></li>
                <li><Link href="/for-parents">For Parents &amp; Guardians</Link></li>
                <li><Link href="/child-privacy">Child Privacy Standards</Link></li>
                <li><CrossOriginLink product="main" path="/about">About Learning Allied</CrossOriginLink></li>
                <li><CrossOriginLink product="main" path="/founder">Founder Story</CrossOriginLink></li>
              </ul>
            </div>

            <div>
              <h4 className="footer-col-title">Account &amp; Workspace</h4>
              <ul className="footer-links">
                <li><a href={`${mainOrigin}/skills`}>Practical Skills &amp; Code Lab ↗</a></li>
                <li><a href={mainOrigin}>Main AI Workspace ↗</a></li>
                <li><CrossOriginLink product="main" path="/login">Student Log in</CrossOriginLink></li>
                <li><CrossOriginLink product="main" path="/signup">Create free account</CrossOriginLink></li>
                <li><CrossOriginLink product="main" path="/privacy-policy">Privacy Policy</CrossOriginLink></li>
                <li><CrossOriginLink product="main" path="/terms-of-use">Terms of Use</CrossOriginLink></li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <div>© 2026 Learning Allied Study. Dedicated Personal Education Platform.</div>
            <div className="footer-legal-links">
              <CrossOriginLink product="main" path="/privacy-policy">Privacy Policy</CrossOriginLink>
              <span aria-hidden="true">·</span>
              <CrossOriginLink product="main" path="/terms-of-use">Terms of Use</CrossOriginLink>
              <span aria-hidden="true">·</span>
              <Link href="/child-privacy">Child Privacy</Link>
            </div>
            <div className="footer-social">
              <a href="https://youtube.com/@learningalliedoffical?si=x677FCu-oWGE0aEY" target="_blank" rel="noopener noreferrer">YouTube</a>
              <a href="https://discord.gg/vDvrJhUzud" target="_blank" rel="noopener noreferrer">Discord</a>
              <a href="https://www.linkedin.com/in/prem-jain-603173426/" target="_blank" rel="noopener noreferrer">LinkedIn</a>
            </div>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div>
            <div className="footer-brand-row">
              <img src="/learningallied-white.svg" alt="Learning Allied" className="logo-for-dark" width={26} height={26} />
              <img src="/learningallied-black.svg" alt="Learning Allied" className="logo-for-light" width={26} height={26} />
              <span>Learning Allied</span>
            </div>
            <p className="footer-blurb">
              Universal AI workspace for learning, project-based research, structured planning,
              general AI chat, and personal knowledge management.
            </p>
          </div>

          <div>
            <h4 className="footer-col-title">Skills &amp; Workspace</h4>
            <ul className="footer-links">
              <li><CrossOriginLink product="main" path="/skills">Skills Hub (All 11 Tracks)</CrossOriginLink></li>
              <li><CrossOriginLink product="main" path="/skills/programming">Programming &amp; Code Studio</CrossOriginLink></li>
              <li><CrossOriginLink product="main" path="/skills/programming/python">Learn Python Interactively</CrossOriginLink></li>
              <li><CrossOriginLink product="main" path="/skills/programming/web-development">HTML, CSS &amp; JavaScript</CrossOriginLink></li>
              <li><CrossOriginLink product="main" path="/research">Project Research</CrossOriginLink></li>
              <li><CrossOriginLink product="main" path="/planning">Structured Planning</CrossOriginLink></li>
              <li><CrossOriginLink product="main" path="/jarvis-ai">JARVIS AI Assistant</CrossOriginLink></li>
              <li><CrossOriginLink product="main" path="/how-it-works">AI Chat &amp; Workspace</CrossOriginLink></li>
              <li><CrossOriginLink product="main" path="/library">Knowledge Library</CrossOriginLink></li>
            </ul>
          </div>

          <div>
            <h4 className="footer-col-title">Companion Product</h4>
            <ul className="footer-links">
              <li><a href={studyOrigin}>Learning Allied Study ↗</a></li>
              <li><a href={`${studyOrigin}/learning-hub`}>Study Learning Hub ↗</a></li>
              <li><a href={`${studyOrigin}/arena`}>Study Concept Arena ↗</a></li>
              <li><a href={`${studyOrigin}/tutor`}>Study AI Tutor ↗</a></li>
            </ul>
          </div>

          <div>
            <h4 className="footer-col-title">Company &amp; Resources</h4>
            <ul className="footer-links">
              <li><Link href="/about">About us</Link></li>
              <li><Link href="/founder">Founder story</Link></li>
              <li><Link href="/how-it-works">How it works</Link></li>
              <li><Link href="/blog">Articles &amp; guides</Link></li>
              <li><Link href="/changelog">Public changelog</Link></li>
              <li><Link href="/press">Press &amp; media kit</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="footer-col-title">Account &amp; Legal</h4>
            <ul className="footer-links">
              <li><Link href="/login">Log in</Link></li>
              <li><Link href="/signup">Create free account</Link></li>
              <li><Link href="/privacy-policy">Privacy Policy</Link></li>
              <li><Link href="/terms-of-use">Terms of Use</Link></li>
              <li><Link href="/llms.txt">LLMs.txt (Machine Manifest)</Link></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <div>© 2026 Learning Allied. Universal AI Learning, Research &amp; Productivity Workspace.</div>
          <div className="footer-legal-links">
            <Link href="/privacy-policy">Privacy Policy</Link>
            <span aria-hidden="true">·</span>
            <Link href="/terms-of-use">Terms of Use</Link>
            <span aria-hidden="true">·</span>
            <Link href="/llms.txt">llms.txt</Link>
          </div>
          <div className="footer-social">
            <a href="https://youtube.com/@learningalliedoffical?si=x677FCu-oWGE0aEY" target="_blank" rel="noopener noreferrer">YouTube</a>
            <a href="https://discord.gg/vDvrJhUzud" target="_blank" rel="noopener noreferrer">Discord</a>
            <a href="https://teenfounders.in/user/learningallied" target="_blank" rel="noopener noreferrer">TeenFounders</a>
            <a href="https://www.linkedin.com/in/prem-jain-603173426/" target="_blank" rel="noopener noreferrer">LinkedIn</a>
            <a href="https://www.showmysites.com" target="_blank" rel="noopener">ShowMySites</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
