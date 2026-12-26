"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { getStudyUrl, getWorkspaceUrl, isStudyHost } from "@/lib/workspace/host";

interface CommandItem {
  id: string;
  title: string;
  desc?: string;
  category: "Workspace" | "Action" | "Study";
  badge?: string;
  action: () => void;
}

export function CommandPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [host, setHost] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const router = useRouter();

  useEffect(() => {
    setHost(window.location.host);
  }, []);

  const inStudy = isStudyHost(host);

  const toggleTheme = () => {
    const isLight = document.documentElement.classList.contains("light-mode");
    const next = isLight ? "dark" : "light";
    document.documentElement.classList.toggle("light-mode", next === "light");
    try {
      localStorage.setItem("learning-allied-theme", next);
      localStorage.setItem("aquila-theme", next);
      localStorage.setItem("mentora-theme", next);
    } catch {}
  };

  const mainCommands: CommandItem[] = [
    {
      id: "ws-dashboard",
      title: "Workspace Dashboard",
      desc: "Central workspace overview, active projects, and quick launch",
      category: "Workspace",
      badge: "Dashboard",
      action: () => router.push("/home"),
    },
    {
      id: "ws-jarvis",
      title: "JARVIS Central Assistant",
      desc: "Simultaneous voice and text AI across all Learning Allied modules",
      category: "Workspace",
      badge: "JARVIS",
      action: () => router.push("/jarvis"),
    },
    {
      id: "ws-skills",
      title: "Skills Learning & Code Studio",
      desc: "Learn practical skills interactively across 11 categories with HTML/CSS/JS & Python",
      category: "Workspace",
      badge: "Skills",
      action: () => router.push("/skills"),
    },
    {
      id: "ws-skills-python",
      title: "Python Programming Fundamentals",
      desc: "Interactive browser Python path with live execution and AI mentor",
      category: "Workspace",
      badge: "Python",
      action: () => router.push("/skills/programming/python"),
    },
    {
      id: "ws-skills-web",
      title: "Web Development Foundations (HTML/CSS/JS)",
      desc: "Interactive web development path with live preview sandbox",
      category: "Workspace",
      badge: "Web Dev",
      action: () => router.push("/skills/programming/web-development"),
    },
    {
      id: "ws-skills-js",
      title: "JavaScript Problem Solving & Data Logic",
      desc: "Pure functions, array pipelines, and algorithmic capstones",
      category: "Workspace",
      badge: "JavaScript",
      action: () => router.push("/skills/programming/javascript-algorithms"),
    },
    {
      id: "ws-skills-sql",
      title: "SQL & Relational Data Querying",
      desc: "Write real SQLite queries with live relational result tables",
      category: "Workspace",
      badge: "SQL",
      action: () => router.push("/skills/data-science/sql-foundations"),
    },
    {
      id: "ws-skills-studio",
      title: "Code Studio (Python, Web, JS & SQL)",
      desc: "Multi-file browser IDE with live preview, SQL tables & AI Mentor",
      category: "Workspace",
      badge: "IDE",
      action: () => router.push("/skills/studio"),
    },
    {
      id: "ws-skills-portfolio",
      title: "Skills Portfolio & Competencies",
      desc: "View verified skills, completed builds, and opt-in projects",
      category: "Workspace",
      badge: "Portfolio",
      action: () => router.push("/skills/portfolio"),
    },
    {
      id: "ws-research",
      title: "Deep Research (in Chat)",
      desc: "Source-backed web & academic research inside AI Chat",
      category: "Workspace",
      badge: "Research",
      action: () => router.push("/chat?mode=research"),
    },
    {
      id: "ws-plan",
      title: "My Plans (Personal Continuity)",
      desc: "Ongoing plans, milestones, decisions, linked work, and next actions",
      category: "Workspace",
      badge: "Plan",
      action: () => router.push("/plan"),
    },
    {
      id: "ws-plan-new",
      title: "Create New Plan",
      desc: "Start a continuous plan with milestones and next action",
      category: "Action",
      badge: "Plan",
      action: () => router.push("/plan?new=1"),
    },
    {
      id: "ws-planning",
      title: "Planning Workspace",
      desc: "Roadmaps, goal plans, schedules, strategies, and task execution",
      category: "Workspace",
      badge: "Planning",
      action: () => router.push("/planning"),
    },
    {
      id: "ws-chat",
      title: "General AI Chat",
      desc: "Universal AI assistant for writing, brainstorming, and analysis",
      category: "Workspace",
      badge: "Chat",
      action: () => router.push("/chat"),
    },
    {
      id: "ws-library",
      title: "Knowledge Library",
      desc: "Uploaded files, research documents, notes, and saved references",
      category: "Workspace",
      badge: "Library",
      action: () => router.push("/library"),
    },
    {
      id: "ws-mental-model",
      title: "Mental Model Builder",
      desc: "Deconstruct code, research, or plans into diagrams, Socratic checks & What-Ifs",
      category: "Workspace",
      badge: "Understand",
      action: () => router.push("/chat?tool=mental-model"),
    },
    {
      id: "ws-action-digest",
      title: "Action Digest (Knowledge Library)",
      desc: "Turn saved Library URLs, notes, and docs into connected insights and actions",
      category: "Workspace",
      badge: "Library",
      action: () => router.push("/action-digest"),
    },
    {
      id: "ws-crucible",
      title: "Live Practice",
      desc: "Practise interviews, pitches, negotiations, viva exams & real-world calls",
      category: "Workspace",
      badge: "Practice",
      action: () => router.push("/chat?tool=live-practice"),
    },
    {
      id: "ws-profile",
      title: "Profile",
      desc: "Workspace profile, role, goals, and identity",
      category: "Workspace",
      badge: "Account",
      action: () => router.push("/profile"),
    },
    {
      id: "ws-settings",
      title: "Settings & Preferences",
      desc: "Theme selection, AI preferences, memory, and security",
      category: "Workspace",
      badge: "Settings",
      action: () => router.push("/settings"),
    },
    {
      id: "action-new-research",
      title: "New Research Project",
      desc: "Start a structured investigation with project instructions and sources",
      category: "Action",
      badge: "Create",
      action: () => router.push("/research?new=1"),
    },
    {
      id: "action-new-plan",
      title: "New Plan / Roadmap",
      desc: "Create a Roadmap, Goal Plan, Schedule, Project Plan, Strategy, or Task Plan",
      category: "Action",
      badge: "Create",
      action: () => router.push("/planning?new=1"),
    },
    {
      id: "action-theme",
      title: "Toggle Light / Dark Theme",
      desc: "Switch between obsidian dark and clean white workspace themes",
      category: "Action",
      badge: "Theme",
      action: () => toggleTheme(),
    },
    {
      id: "study-open",
      title: "Open Learning Allied Study ↗",
      desc: "Switch to study.learningallied.world for Learning Hub, Arena & AI Tutor",
      category: "Study",
      badge: "Study",
      action: () => {
        window.location.href = getStudyUrl("/home", host);
      },
    },
  ];

  const studyCommands: CommandItem[] = [
    {
      id: "study-home",
      title: "Study Home",
      desc: "Daily learning overview, retention timeline, and mastery progress",
      category: "Study",
      badge: "Home",
      action: () => router.push("/home"),
    },
    {
      id: "study-tutor",
      title: "AI Socratic Tutor",
      desc: "Curriculum-grounded Socratic tutoring and step-by-step derivations",
      category: "Study",
      badge: "Tutor",
      action: () => router.push("/tutor"),
    },
    {
      id: "study-hub",
      title: "Learning Hub",
      desc: "15-country interactive concept roadmaps & visual lessons",
      category: "Study",
      badge: "Curriculum",
      action: () => router.push("/learning-hub"),
    },
    {
      id: "study-arena",
      title: "Concept Mastery Arena",
      desc: "Syllabus conquest, chapter battles & timed quizzes",
      category: "Study",
      badge: "Mastery",
      action: () => router.push("/arena"),
    },
    {
      id: "study-session",
      title: "Study Session",
      desc: "Deep focus study timer and tracking",
      category: "Study",
      badge: "Focus",
      action: () => router.push("/study-session"),
    },
    {
      id: "study-planner",
      title: "Study Planner",
      desc: "Exam milestones, daily schedules & catch-up replanning",
      category: "Study",
      badge: "Schedule",
      action: () => router.push("/planner"),
    },
    {
      id: "study-quiz",
      title: "Adaptive Practice Quiz",
      desc: "Active recall diagnostics calibrated to your syllabus",
      category: "Study",
      badge: "Quiz",
      action: () => router.push("/quiz"),
    },
    {
      id: "study-review",
      title: "Spaced Review Queue",
      desc: "Ebbinghaus retention review queue",
      category: "Study",
      badge: "Memory",
      action: () => router.push("/review"),
    },
    {
      id: "study-profile",
      title: "Academic Study Profile",
      desc: "Curriculum, grade, subjects, and tutor persona",
      category: "Study",
      badge: "Account",
      action: () => router.push("/profile"),
    },
    {
      id: "study-settings",
      title: "Settings",
      desc: "Theme selection, memory, and account security",
      category: "Action",
      badge: "Settings",
      action: () => router.push("/settings"),
    },
    {
      id: "study-subscription",
      title: "Subscription & Pro Plan",
      desc: "Manage your Learning Allied plan and limits",
      category: "Action",
      badge: "Pro",
      action: () => router.push("/subscription"),
    },
    {
      id: "action-theme",
      title: "Toggle Light / Dark Theme",
      desc: "Switch between dark and light themes",
      category: "Action",
      badge: "Theme",
      action: () => toggleTheme(),
    },
    {
      id: "main-workspace-open",
      title: "Open Main AI Workspace ↗",
      desc: "Go to learningallied.world for Research, Planning & Knowledge Library",
      category: "Workspace",
      badge: "Workspace",
      action: () => {
        window.location.href = getWorkspaceUrl("/home", host);
      },
    },
  ];

  const commands = inStudy ? studyCommands : mainCommands;

  const filtered = commands.filter((cmd) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      cmd.title.toLowerCase().includes(q) ||
      cmd.desc?.toLowerCase().includes(q) ||
      cmd.category.toLowerCase().includes(q) ||
      cmd.badge?.toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setIsOpen((prev) => {
          if (prev) e.preventDefault();
          return false;
        });
      }
    };

    const handleOpen = () => setIsOpen(true);
    window.addEventListener("open-command-palette", handleOpen);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("open-command-palette", handleOpen);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setSelectedIndex(0);
    } else {
      setQuery("");
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    itemRefs.current[selectedIndex]?.scrollIntoView({ block: "nearest" });
  }, [isOpen, selectedIndex]);

  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filtered.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev <= 0 ? Math.max(0, filtered.length - 1) : prev - 1
      );
    } else if (e.key === "Enter" && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].action();
      setIsOpen(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="cmd-palette-backdrop"
      onClick={() => setIsOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Command search palette"
    >
      <div
        className="cmd-palette-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cmd-palette-header">
          <svg
            className="cmd-palette-search-icon"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            className="cmd-palette-input"
            placeholder="Jump to workspace, project tool, or Study…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
          />
          <span className="cmd-palette-kbd">ESC</span>
        </div>

        <div className="cmd-palette-body" role="listbox" aria-label="Commands">
          {filtered.length === 0 ? (
            <div style={{ padding: "28px 16px", textAlign: "center", color: "var(--text-muted)" }}>
              No commands found for &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                aria-selected={idx === selectedIndex}
                className={`cmd-palette-item ${idx === selectedIndex ? "active" : ""}`}
                style={{ width: "100%", textAlign: "left", background: "transparent", border: "none" }}
                onClick={() => {
                  item.action();
                  setIsOpen(false);
                }}
                onMouseEnter={() => setSelectedIndex(idx)}
              >
                <div className="cmd-palette-item-left">
                  <div className="cmd-palette-item-icon">
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      {item.category === "Workspace" && (
                        <>
                          <rect x="3" y="3" width="7" height="9" rx="1" />
                          <rect x="14" y="3" width="7" height="5" rx="1" />
                          <rect x="14" y="12" width="7" height="9" rx="1" />
                          <rect x="3" y="16" width="7" height="5" rx="1" />
                        </>
                      )}
                      {item.category === "Action" && (
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                      )}
                      {item.category === "Study" && (
                        <>
                          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                        </>
                      )}
                    </svg>
                  </div>
                  <div>
                    <div className="cmd-palette-item-title">{item.title}</div>
                    {item.desc && <div className="cmd-palette-item-desc">{item.desc}</div>}
                  </div>
                </div>
                {item.badge && <span className="cmd-palette-badge">{item.badge}</span>}
              </button>
            ))
          )}
        </div>

        <div className="cmd-palette-footer">
          <div className="cmd-palette-hints">
            <span className="cmd-palette-hint-item">
              <span className="cmd-palette-kbd">↑</span>
              <span className="cmd-palette-kbd">↓</span> Navigate
            </span>
            <span className="cmd-palette-hint-item">
              <span className="cmd-palette-kbd">↵</span> Select
            </span>
          </div>
          <span>Learning Allied Workspace</span>
        </div>
      </div>
    </div>
  );
}
