import type { LessonCheck, SkillFile, SkillRuntimeType } from "./types";

export interface StudioTemplate {
  id: string;
  label: string;
  title: string;
  runtimeType: SkillRuntimeType;
  xpReward?: number;
  questPrompt?: string;
  checks?: LessonCheck[];
  files: SkillFile[];
}

export const STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: "python",
    label: "Python 3 Sandbox",
    title: "Python 3 Workspace",
    runtimeType: "python",
    files: [
      {
        path: "main.py",
        language: "python",
        content: `# Learning Allied Code Studio — Python 3 Runtime
from helpers import greet

print(greet("Builder"))

scores = [78, 85, 92, 88]
avg = sum(scores) / len(scores)
print(f"Average score: {avg:.1f}")
`,
      },
      {
        path: "helpers.py",
        language: "python",
        content: `def greet(name: str) -> str:
    return f"Hello, {name}! Your multi-file Python workspace is ready."
`,
      },
    ],
  },
  {
    id: "web",
    label: "HTML / CSS / JS Sandbox",
    title: "Interactive Web Project",
    runtimeType: "web",
    files: [
      {
        path: "index.html",
        language: "html",
        content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>My Web Project</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="card">
    <h1>Learning Allied Code Studio</h1>
    <p id="message">Edit HTML, CSS, or JavaScript and click Run ▶</p>
    <button id="actionBtn" type="button">Test Interactivity</button>
  </main>
  <script src="./app.js"></script>
</body>
</html>`,
      },
      {
        path: "styles.css",
        language: "css",
        content: `body { font-family: system-ui, sans-serif; background: #090d16; color: #f8fafc; margin: 0; padding: 32px; }
.card { max-width: 520px; margin: 0 auto; padding: 24px; border-radius: 14px; background: #111827; border: 1px solid #1f2937; }
button { margin-top: 12px; padding: 10px 16px; border-radius: 8px; border: 0; background: #3b82f6; color: #fff; font-weight: 600; cursor: pointer; }`,
      },
      {
        path: "app.js",
        language: "javascript",
        content: `const btn = document.querySelector("#actionBtn");
const msg = document.querySelector("#message");
let clicks = 0;

btn?.addEventListener("click", () => {
  clicks += 1;
  msg.textContent = \`Interactive button clicked \${clicks} time(s)!\`;
  console.log("Click count:", clicks);
});`,
      },
    ],
  },
  {
    id: "quest-py-split",
    label: "Quest: Python Bill Splitter (+20 XP)",
    title: "Quest — Smart Bill Splitter",
    runtimeType: "python",
    xpReward: 20,
    questPrompt: "Implement `split_bill(total, tip_pct, people)` returning per-person amount rounded to 2 decimals.",
    checks: [
      {
        id: "q-split-1",
        label: "split_bill(100, 20, 4) returns 30.0",
        type: "py_assert",
        pythonTest: `assert split_bill(100, 20, 4) == 30.0`,
      },
      {
        id: "q-split-2",
        label: "split_bill(75, 15, 3) returns 28.75",
        type: "py_assert",
        pythonTest: `assert split_bill(75, 15, 3) == 28.75`,
      },
    ],
    files: [
      {
        path: "main.py",
        language: "python",
        content: `def split_bill(total: float, tip_pct: float, people: int) -> float:
    # TODO: add tip percentage to total, divide by people, round(..., 2)
    return 0.0

print("Each owes:", split_bill(100, 20, 4))
`,
      },
    ],
  },
  {
    id: "quest-web-counter",
    label: "Quest: JS Interactive Counter (+20 XP)",
    title: "Quest — DOM Counter Button",
    runtimeType: "web",
    xpReward: 20,
    questPrompt: "Wire `#incBtn` click in `app.js` so `#count` increments by +1 on every click.",
    checks: [
      {
        id: "q-dom-count",
        label: "Clicking #incBtn twice updates #count text to '2'",
        type: "web_js_eval",
        expression: `(() => { const b = document.querySelector('#incBtn'); const c = document.querySelector('#count'); const before = Number(c.textContent); b.click(); b.click(); return Number(c.textContent) === before + 2; })()`,
      },
    ],
    files: [
      {
        path: "index.html",
        language: "html",
        content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Counter Quest</title></head>
<body style="font-family:system-ui;background:#090d16;color:#fff;padding:28px;">
  <h1>Clicks: <span id="count">0</span></h1>
  <button id="incBtn" type="button" style="padding:10px 18px;border-radius:8px;border:0;background:#3b82f6;color:#fff;font-weight:700;cursor:pointer;">+1 Tap</button>
  <script src="./app.js"></script>
</body>
</html>`,
      },
      {
        path: "app.js",
        language: "javascript",
        content: `const btn = document.querySelector("#incBtn");
const countEl = document.querySelector("#count");
let taps = 0;

btn.addEventListener("click", () => {
  // TODO: increment taps and update countEl.textContent
});`,
      },
    ],
  },
  {
    id: "quest-py-words",
    label: "Quest: Python Word Counter (+20 XP)",
    title: "Quest — Frequency Counter",
    runtimeType: "python",
    xpReward: 20,
    questPrompt: "Complete `word_counts(text)` returning a dictionary mapping each lowercase word to its count.",
    checks: [
      {
        id: "q-wc-1",
        label: "Counts case-insensitive word frequencies accurately",
        type: "py_assert",
        pythonTest: `assert word_counts("Code build code") == {"code": 2, "build": 1}`,
      },
    ],
    files: [
      {
        path: "main.py",
        language: "python",
        content: `def word_counts(text: str) -> dict[str, int]:
    counts = {}
    # TODO: split lowercase text and count occurrences
    return counts

print(word_counts("Code build code learn build"))
`,
      },
    ],
  },
];

export function findStudioTemplate(id?: string | null): StudioTemplate | undefined {
  const clean = String(id || "").trim().toLowerCase();
  if (!clean) return undefined;
  return STUDIO_TEMPLATES.find((t) => t.id === clean);
}
