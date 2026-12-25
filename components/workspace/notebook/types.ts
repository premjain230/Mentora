export type NotebookNodeType =
  | "concept"
  | "process"
  | "decision"
  | "idea"
  | "milestone"
  | "note";

export type NotebookNodeShape =
  | "card"
  | "rounded"
  | "diamond"
  | "rectangle"
  | "note"
  | "code";

export type NotebookEdgeStyle = "solid" | "dashed" | "stepped";

export type PaperStyle =
  | "clean"
  | "ruled"
  | "dotted"
  | "grid"
  | "dark"
  | "minimal";

export type CanvasGridStyle = "dots" | "grid" | "plain";

export interface NotebookNode {
  id: string;
  type: NotebookNodeType;
  shape?: NotebookNodeShape;
  label: string;
  detail: string;
  x: number;
  y: number;
  width?: number | null;
  height?: number | null;
  color?: string | null;
}

export interface NotebookEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  style?: NotebookEdgeStyle;
}

export interface ConceptCard {
  id: string;
  title: string;
  color: string;
  definition: string;
  explanation: string;
  examples: string;
  related: string[];
  questions: string;
  references: string;
  notes: string;
}

export interface LinkedKnowledgeItem {
  id: string;
  kind: "notebook" | "concept" | "flowchart" | "plan" | "course" | "project";
  title: string;
  href?: string | null;
}

export interface NotebookVersionSnapshot {
  id: string;
  savedAt: string;
  title: string;
  content: string;
  nodes: NotebookNode[];
  edges: NotebookEdge[];
  concepts: ConceptCard[];
}

export interface NotebookPlanSuggestion {
  detected: boolean;
  reason: string;
  suggestedType: string;
  items: string[];
}

export interface NotebookRecord {
  id: string;
  title: string;
  content: string;
  summary: string;
  tags: string[];
  folder?: string;
  favorite?: boolean;
  paperStyle?: PaperStyle;
  serifFont?: boolean;
  nodes?: NotebookNode[];
  edges?: NotebookEdge[];
  concepts?: ConceptCard[];
  linkedItems?: LinkedKnowledgeItem[];
  viewport?: { x: number; y: number; zoom: number };
  nodeCount?: number;
  edgeCount?: number;
  conceptCount?: number;
  planSuggestion: NotebookPlanSuggestion | null;
  linkedPlanId: string | null;
  linkedPlanTitle: string | null;
  archived?: boolean;
  createdAt?: string | null;
  updatedAt: string | null;
}

export const PAPER_STYLES: Array<{
  id: PaperStyle;
  label: string;
  desc: string;
}> = [
  { id: "clean", label: "Clean Paper", desc: "Crisp warm stationery sheet" },
  { id: "ruled", label: "Ruled", desc: "Classic lined notebook with margin" },
  { id: "dotted", label: "Dotted", desc: "Subtle bullet-journal dot grid" },
  { id: "grid", label: "Grid", desc: "Fine architectural engineering grid" },
  { id: "dark", label: "Dark Paper", desc: "Matte obsidian writing surface" },
  { id: "minimal", label: "Minimal", desc: "Distraction-free borderless page" },
];

export const NODE_HEADER_SWATCHES = [
  { color: "#F28B82", label: "Coral" },
  { color: "#FDE293", label: "Amber" },
  { color: "#D7AEFB", label: "Lavender" },
  { color: "#8AB4F8", label: "Sky" },
  { color: "#A8DAB5", label: "Sage" },
  { color: "#80DEEA", label: "Cyan" },
];

export const NODE_TYPE_META: Record<
  NotebookNodeType,
  { label: string; headerColor: string; defaultShape: NotebookNodeShape; short: string }
> = {
  concept: { label: "Concept", headerColor: "#F28B82", defaultShape: "card", short: "CPT" },
  process: { label: "Process", headerColor: "#8AB4F8", defaultShape: "card", short: "PRC" },
  decision: { label: "Decision", headerColor: "#FDE293", defaultShape: "diamond", short: "DEC" },
  idea: { label: "Idea", headerColor: "#A8DAB5", defaultShape: "card", short: "IDEA" },
  milestone: { label: "Milestone", headerColor: "#D7AEFB", defaultShape: "rounded", short: "MS" },
  note: { label: "Sticky Note", headerColor: "#FEF3C7", defaultShape: "note", short: "NOTE" },
};

export interface SlashCommandItem {
  id: string;
  cmd: string;
  label: string;
  desc: string;
  icon: string;
  insertText?: string;
  special?: "concept" | "flowchart" | "mindmap";
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  { id: "text", cmd: "/text", label: "Text", desc: "Plain paragraph block", icon: "T", insertText: "" },
  { id: "h1", cmd: "/heading", label: "Heading 1", desc: "Large section title", icon: "H1", insertText: "# " },
  { id: "h2", cmd: "/h2", label: "Heading 2", desc: "Medium section heading", icon: "H2", insertText: "## " },
  { id: "h3", cmd: "/h3", label: "Heading 3", desc: "Small subheading", icon: "H3", insertText: "### " },
  { id: "bullet", cmd: "/bullet", label: "Bulleted List", desc: "Simple unordered list", icon: "•", insertText: "- " },
  { id: "numbered", cmd: "/numbered", label: "Numbered List", desc: "Ordered step list", icon: "1.", insertText: "1. " },
  { id: "checklist", cmd: "/checklist", label: "Checklist", desc: "Actionable todo item", icon: "☐", insertText: "- [ ] " },
  { id: "quote", cmd: "/quote", label: "Quote", desc: "Highlighted quotation", icon: "❝", insertText: "> " },
  { id: "callout", cmd: "/callout", label: "Callout", desc: "Important insight block", icon: "!", insertText: "> **Key Insight:** " },
  { id: "code", cmd: "/code", label: "Code Block", desc: "Syntax-formatted code snippet", icon: "</>", insertText: "```python\n# Write code here\n```" },
  { id: "table", cmd: "/table", label: "Table", desc: "Structured comparison table", icon: "⊞", insertText: "| Column A | Column B | Notes |\n| --- | --- | --- |\n| Item 1 | Value | Details |\n| Item 2 | Value | Details |" },
  { id: "math", cmd: "/math", label: "Math Formula", desc: "KaTeX equation block", icon: "∑", insertText: "$$\nE = mc^2\n$$" },
  { id: "image", cmd: "/image", label: "Image", desc: "Embed image by URL", icon: "🖼", insertText: "![Image description](https://)" },
  { id: "link", cmd: "/link", label: "Link", desc: "Reference hyperlink", icon: "↗", insertText: "[Resource Title](https://)" },
  { id: "divider", cmd: "/divider", label: "Divider", desc: "Subtle horizontal rule", icon: "—", insertText: "\n---\n" },
  { id: "concept", cmd: "/concept", label: "Concept Card", desc: "Add structured knowledge object", icon: "◈", special: "concept" },
  { id: "flowchart", cmd: "/flowchart", label: "Flowchart", desc: "Jump to visual flowchart canvas", icon: "◇", special: "flowchart" },
  { id: "mindmap", cmd: "/mindmap", label: "Mind Map", desc: "Seed connected mind map nodes", icon: "⑂", special: "mindmap" },
];

export type NotebookAiMode =
  | "explain"
  | "simplify"
  | "improve"
  | "expand"
  | "mistakes"
  | "examples"
  | "questions"
  | "summarize"
  | "reorganize"
  | "generate_diagram"
  | "diagram_to_text"
  | "relationships";

export const AI_MODE_OPTIONS: Array<{ id: NotebookAiMode; label: string }> = [
  { id: "explain", label: "Explain" },
  { id: "simplify", label: "Simplify" },
  { id: "improve", label: "Improve" },
  { id: "expand", label: "Expand" },
  { id: "mistakes", label: "Find mistakes" },
  { id: "examples", label: "Examples" },
  { id: "questions", label: "Quiz me" },
  { id: "summarize", label: "Summarize" },
  { id: "reorganize", label: "Reorganize" },
  { id: "generate_diagram", label: "To flowchart" },
  { id: "diagram_to_text", label: "Flowchart → text" },
  { id: "relationships", label: "Relationships" },
];

export interface NotebookTemplate {
  id: string;
  name: string;
  desc: string;
  folder: string;
  paperStyle: PaperStyle;
  content: string;
  nodes: NotebookNode[];
  edges: NotebookEdge[];
  concepts: ConceptCard[];
}

export const NOTEBOOK_TEMPLATES: NotebookTemplate[] = [
  {
    id: "tpl_concept_map",
    name: "Concept Study Sheet",
    desc: "Structured notes with core concepts, examples & recall questions",
    folder: "Study",
    paperStyle: "ruled",
    content: `## Core Question\nWhat problem does this concept solve, and why does it matter?\n\n## Key Intuition\nSummarize the idea in 2–3 clear sentences as if explaining to a sharp friend.\n\n## Worked Notes\n- First principle:\n- Mechanism:\n- Edge case or limitation:\n\n## Self-Test Checklist\n- [ ] Explain without looking at notes\n- [ ] Write one original example\n- [ ] Link to one related concept`,
    nodes: [
      { id: "tpl_n1", type: "concept", shape: "card", label: "Central Concept", detail: "Core idea & mental model", x: 300, y: 40, color: "#F28B82" },
      { id: "tpl_n2", type: "idea", shape: "card", label: "First Principle", detail: "Why it works underneath", x: 70, y: 185, color: "#FDE293" },
      { id: "tpl_n3", type: "process", shape: "card", label: "Mechanism", detail: "Step-by-step behavior", x: 300, y: 185, color: "#8AB4F8" },
      { id: "tpl_n4", type: "milestone", shape: "card", label: "Real Application", detail: "Where you use it", x: 530, y: 185, color: "#A8DAB5" },
    ],
    edges: [
      { id: "tpl_e1", from: "tpl_n1", to: "tpl_n2", label: "built on" },
      { id: "tpl_e2", from: "tpl_n1", to: "tpl_n3", label: "runs via" },
      { id: "tpl_e3", from: "tpl_n1", to: "tpl_n4", label: "applied in" },
    ],
    concepts: [
      {
        id: "tpl_c1",
        title: "Core Concept",
        color: "#8AB4F8",
        definition: "Concise one-line definition.",
        explanation: "How it fits into the bigger picture.",
        examples: "Example 1: ...",
        related: ["Foundations", "Practice"],
        questions: "What breaks if this assumption fails?",
        references: "",
        notes: "",
      },
    ],
  },
  {
    id: "tpl_system_flow",
    name: "System & Flowchart Blueprint",
    desc: "Visual architecture board for login flows, pipelines & decisions",
    folder: "Projects",
    paperStyle: "grid",
    content: `## Architecture Brief\nDescribe what this system does from user input to response.\n\n## Key Decisions\n- Authentication strategy:\n- Data persistence:\n- Error recovery:`,
    nodes: [
      { id: "sf_1", type: "milestone", shape: "rounded", label: "User Request", detail: "Incoming action", x: 290, y: 30, color: "#A8DAB5" },
      { id: "sf_2", type: "process", shape: "card", label: "Validate Input", detail: "Schema & rate checks", x: 290, y: 140, color: "#8AB4F8" },
      { id: "sf_3", type: "decision", shape: "diamond", label: "Valid?", detail: "Pass or reject", x: 315, y: 265, color: "#FDE293" },
      { id: "sf_4", type: "note", shape: "note", label: "Return 400 Error", detail: "Helpful message", x: 90, y: 295, color: "#FEF3C7" },
      { id: "sf_5", type: "concept", shape: "card", label: "Execute & Persist", detail: "Update state securely", x: 500, y: 290, color: "#D7AEFB" },
    ],
    edges: [
      { id: "sfe_1", from: "sf_1", to: "sf_2", style: "solid" },
      { id: "sfe_2", from: "sf_2", to: "sf_3", style: "solid" },
      { id: "sfe_3", from: "sf_3", to: "sf_4", label: "No", style: "dashed" },
      { id: "sfe_4", from: "sf_3", to: "sf_5", label: "Yes", style: "solid" },
    ],
    concepts: [],
  },
  {
    id: "tpl_project_plan",
    name: "Project Outline → Plan",
    desc: "Actionable milestones & checklist ready to convert to /plan",
    folder: "Projects",
    paperStyle: "clean",
    content: `## Project Objective\nState the outcome and who it serves.\n\n## Milestones\n- [ ] Define scope & success criteria\n- [ ] Research constraints and references\n- [ ] Build initial working prototype\n- [ ] Review, test, and refine\n- [ ] Ship and document learnings\n\n## Open Questions\n1. What is the single biggest risk?\n2. What can be simplified in Week 1?`,
    nodes: [
      { id: "pp_1", type: "concept", shape: "card", label: "Project Goal", detail: "Clear outcome", x: 260, y: 40, color: "#F28B82" },
      { id: "pp_2", type: "milestone", shape: "card", label: "Phase 1: Research", detail: "Gather facts & constraints", x: 50, y: 185, color: "#FDE293" },
      { id: "pp_3", type: "milestone", shape: "card", label: "Phase 2: Build", detail: "Ship core workflow", x: 260, y: 185, color: "#8AB4F8" },
      { id: "pp_4", type: "milestone", shape: "card", label: "Phase 3: Verify", detail: "Test & publish", x: 470, y: 185, color: "#A8DAB5" },
    ],
    edges: [
      { id: "ppe_1", from: "pp_1", to: "pp_2" },
      { id: "ppe_2", from: "pp_2", to: "pp_3" },
      { id: "ppe_3", from: "pp_3", to: "pp_4" },
    ],
    concepts: [],
  },
  {
    id: "tpl_daily_journal",
    name: "Thinking Journal",
    desc: "Quiet dot-grid reflection page for ideas & daily clarity",
    folder: "Personal",
    paperStyle: "dotted",
    content: `## Today's Focus\nWhat single question or task deserves my full attention today?\n\n## Observations & Notes\nWrite freely without editing.\n\n## Connections\n- What surprised me?\n- What should I explore next?`,
    nodes: [],
    edges: [],
    concepts: [],
  },
];

export function makeNbId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
