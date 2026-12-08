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
    label: "Python 3",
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
    label: "HTML / CSS / JS",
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
    <p id="message">Edit HTML, CSS, or JavaScript and click Run</p>
    <button id="actionBtn" type="button">Test Interactivity</button>
  </main>
  <script src="./app.js"></script>
</body>
</html>`,
      },
      {
        path: "styles.css",
        language: "css",
        content: `body { font-family: system-ui, sans-serif; background: #0a0a0a; color: #fafafa; margin: 0; padding: 32px; }
.card { max-width: 520px; margin: 0 auto; padding: 24px; border-radius: 14px; background: #141414; border: 1px solid #262626; }
button { margin-top: 12px; padding: 10px 16px; border-radius: 8px; border: 0; background: #38bdf8; color: #000; font-weight: 600; cursor: pointer; }`,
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
    id: "javascript",
    label: "JavaScript",
    title: "JavaScript Logic Sandbox",
    runtimeType: "javascript",
    files: [
      {
        path: "main.js",
        language: "javascript",
        content: `// Learning Allied Code Studio — Standalone JavaScript
const sessions = [
  { topic: "Python Basics", minutes: 25, completed: true },
  { topic: "SQL Joins", minutes: 35, completed: true },
  { topic: "CSS Grid", minutes: 20, completed: false },
];

const totalCompletedMinutes = sessions
  .filter((s) => s.completed)
  .reduce((sum, s) => sum + s.minutes, 0);

console.log("Completed study minutes:", totalCompletedMinutes);
`,
      },
    ],
  },
  {
    id: "sql",
    label: "SQL (SQLite)",
    title: "SQL Analytics Playground",
    runtimeType: "sql",
    files: [
      {
        path: "query.sql",
        language: "sql",
        content: `-- Pre-loaded tables: customers, products, orders
-- Press Run (Ctrl+Enter) to execute live SQLite queries in your browser

SELECT
  c.country,
  COUNT(o.id) AS orders_count,
  ROUND(SUM(o.total), 2) AS total_revenue
FROM orders o
INNER JOIN customers c ON o.customer_id = c.id
WHERE o.status = 'paid'
GROUP BY c.country
ORDER BY total_revenue DESC;
`,
      },
    ],
  },
  {
    id: "quest-py-split",
    label: "Python: Bill Splitter",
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
    label: "Web: DOM Counter",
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
<body style="font-family:system-ui;background:#0a0a0a;color:#fafafa;padding:28px;">
  <h1>Clicks: <span id="count">0</span></h1>
  <button id="incBtn" type="button" style="padding:10px 18px;border-radius:8px;border:0;background:#38bdf8;color:#000;font-weight:700;cursor:pointer;">+1 Tap</button>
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
    id: "quest-js-dedupe",
    label: "JS: Unique Tags",
    title: "Quest — Deduplicate & Sort Tags",
    runtimeType: "javascript",
    xpReward: 20,
    questPrompt: "Complete `cleanTags(tags)` to lowercase, trim, deduplicate, and sort alphabetically.",
    checks: [
      {
        id: "q-js-tags-1",
        label: "Deduplicates, normalizes case, and sorts [' JS ', 'python', 'js', 'SQL']",
        type: "js_assert",
        expression: `JSON.stringify(cleanTags([" JS ", "python", "js", "SQL"])) === JSON.stringify(["js", "python", "sql"])`,
      },
    ],
    files: [
      {
        path: "main.js",
        language: "javascript",
        content: `function cleanTags(tags) {
  // TODO: trim, lowercase, remove empty & duplicates, then sort()
  return [];
}

console.log(cleanTags([" JS ", "python", "js", "SQL"]));
`,
      },
    ],
  },
  {
    id: "quest-sql-top-customer",
    label: "SQL: Top Customer",
    title: "Quest — Highest-Spending Customer",
    runtimeType: "sql",
    xpReward: 25,
    questPrompt: "Query paid orders joined with customers to find the single highest-spending customer (`name`, `total_spent`).",
    checks: [
      {
        id: "q-sql-top-1",
        label: "Returns top customer Liam OConnor with total_spent = 177.0",
        type: "sql_assert",
        pythonTest: `assert _last_columns == ["name", "total_spent"] and len(_last_rows) == 1 and _last_rows[0][0] == "Liam OConnor" and _last_rows[0][1] == 177.0`,
      },
    ],
    files: [
      {
        path: "query.sql",
        language: "sql",
        content: `-- Find the single highest-spending customer across paid orders
SELECT c.name, SUM(o.total) AS total_spent
FROM orders o
INNER JOIN customers c ON o.customer_id = c.id
-- TODO: filter status = 'paid', group by c.id, order desc, limit 1
;
`,
      },
    ],
  },
  {
    id: "quest-py-words",
    label: "Python: Word Counter",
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
