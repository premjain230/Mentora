import type { SkillPath } from "../types";

export const JAVASCRIPT_ALGORITHMS_PATH: SkillPath = {
  id: "javascript-algorithms",
  slug: "javascript-algorithms",
  categoryId: "programming",
  title: "JavaScript Problem Solving & Data Logic",
  subtitle:
    "Master modern JavaScript functions, array pipelines, objects, edge-case defense, and algorithmic thinking in a fast browser JS runtime.",
  description:
    "Go beyond DOM scripts into core JavaScript engineering. Practice pure functions, map/filter/reduce pipelines, object transformations, and defensive validation with instant unit test assertions.",
  level: "Beginner to Intermediate",
  estimatedHours: 6,
  runtimeType: "javascript",
  isLive: true,
  objectives: [
    "Write clean, predictable functions using const, let, and arrow syntax.",
    "Transform and filter arrays cleanly with .map(), .filter(), and .reduce().",
    "Model structured records with objects, destructuring, and safe defaults.",
    "Build and test a complete multi-criteria task filter engine.",
  ],
  prerequisites: [
    "Helpful if you have seen basic HTML/JS or variables in any language.",
  ],
  modules: [
    {
      id: "js-mod-1",
      title: "Module 1: Functions & Array Pipelines",
      level: "beginner",
      description: "Write pure functions and transform arrays without mutating state.",
      lessonSlugs: ["functions-and-scope", "arrays-map-and-filter", "objects-and-destructuring"],
    },
    {
      id: "js-mod-2",
      title: "Module 2: Aggregation, Safety & Capstone",
      level: "intermediate",
      description: "Handle missing inputs safely, summarize datasets, and ship a task engine.",
      lessonSlugs: ["defensive-edge-cases", "reduce-and-summaries", "capstone-task-filter-engine"],
    },
  ],
  lessons: [
    {
      id: "js-functions-scope",
      slug: "functions-and-scope",
      moduleId: "js-mod-1",
      moduleTitle: "Module 1: Functions & Array Pipelines",
      level: "beginner",
      title: "Pure Functions & Return Values",
      summary: "Write deterministic JavaScript functions that compute values cleanly instead of mutating globals.",
      estimatedMinutes: 10,
      runtimeType: "javascript",
      objectives: [
        "Use `const` for bindings that shouldn't be reassigned.",
        "Return computed values explicitly from functions.",
      ],
      conceptCheck: {
        question: "What does `const add = (a, b) => { a + b; }` return when called as `add(2, 3)`?",
        options: ["5", "undefined", "NaN", "ReferenceError"],
        correctIndex: 1,
        explanation:
          "Because curly braces `{}` create a function block without a `return` keyword, the function returns `undefined`. Use either `{ return a + b; }` or concise `(a, b) => a + b`.",
      },
      explanationBlocks: [
        {
          heading: "Concise vs block arrow functions",
          paragraphs: [
            "A pure function depends only on its inputs and returns a predictable output without hidden side effects. That makes your code easy to test and debug.",
            "In JavaScript arrow functions, omitting curly braces `(x) => x * 2` returns the expression automatically. If you add `{ ... }`, you must write `return`.",
          ],
          codeExample: {
            language: "javascript",
            title: "Pure discount helper",
            code: `const applyDiscount = (price, pct) => {
  const factor = 1 - pct / 100;
  return Number((price * factor).toFixed(2));
};
console.log(applyDiscount(80, 15)); // 68`,
          },
        },
      ],
      commonMistakes: [
        "Forgetting `return` inside `{ ... }` blocks.",
        "Logging with `console.log()` instead of returning the value.",
      ],
      challengePrompt:
        "Implement `formatDuration(totalMinutes)` so `formatDuration(135)` returns `\"2h 15m\"` and `formatDuration(45)` returns `\"0h 45m\"`.",
      hints: [
        "Use `Math.floor(totalMinutes / 60)` for hours and `totalMinutes % 60` for remaining minutes.",
        "Return a template literal: `` `${hours}h ${mins}m` ``.",
      ],
      starterFiles: [
        {
          path: "main.js",
          language: "javascript",
          content: `function formatDuration(totalMinutes) {
  // TODO: compute hours and remaining minutes, return "Xh Ym"
  return "";
}

console.log("135m ->", formatDuration(135));
console.log("45m ->", formatDuration(45));
`,
        },
      ],
      checks: [
        {
          id: "chk-js-fn-1",
          label: "formatDuration(135) returns '2h 15m'",
          type: "js_assert",
          expression: `formatDuration(135) === "2h 15m"`,
        },
        {
          id: "chk-js-fn-2",
          label: "formatDuration(45) returns '0h 45m'",
          type: "js_assert",
          expression: `formatDuration(45) === "0h 45m"`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-08",
    },
    {
      id: "js-arrays-map-filter",
      slug: "arrays-map-and-filter",
      moduleId: "js-mod-1",
      moduleTitle: "Module 1: Functions & Array Pipelines",
      level: "beginner",
      title: "Array Pipelines with .filter() and .map()",
      summary: "Select matching items and reshape arrays cleanly without manual `for` loops.",
      estimatedMinutes: 12,
      runtimeType: "javascript",
      objectives: [
        "Filter arrays with a boolean predicate.",
        "Transform filtered items with `.map()`.",
      ],
      conceptCheck: {
        question: "If `nums = [1, 2, 3, 4]`, what is the length of `nums.map(n => n > 2)`?",
        options: ["2", "4 (an array of booleans)", "0", "3"],
        correctIndex: 1,
        explanation:
          "`.map()` always keeps the same length as the input array — `[false, false, true, true]`. Use `.filter()` when you want to keep only matching elements.",
      },
      explanationBlocks: [
        {
          heading: "Chaining .filter() then .map()",
          paragraphs: [
            "`.filter()` keeps items where your callback returns `true`. `.map()` transforms each remaining item into a new shape—without modifying the original array.",
          ],
          codeExample: {
            language: "javascript",
            title: "Filter & format active learners",
            code: `const users = [
  { name: "Aarav", active: true },
  { name: "Sam", active: false },
];
const activeNames = users.filter((u) => u.active).map((u) => u.name);
console.log(activeNames); // ["Aarav"]`,
          },
        },
      ],
      commonMistakes: [
        "Using `.map()` when you meant `.filter()`, producing `undefined` holes or booleans.",
      ],
      challengePrompt:
        "Implement `getPassingNames(students)` returning an array of uppercase names for students whose `score >= 70`.",
      hints: [
        "Chain `students.filter((s) => s.score >= 70).map((s) => s.name.toUpperCase())`.",
      ],
      starterFiles: [
        {
          path: "main.js",
          language: "javascript",
          content: `function getPassingNames(students) {
  // TODO: keep score >= 70 and map to UPPERCASE names
  return [];
}

const sample = [
  { name: "Maya", score: 88 },
  { name: "Leo", score: 62 },
  { name: "Zara", score: 95 },
];
console.log(getPassingNames(sample));
`,
        },
      ],
      checks: [
        {
          id: "chk-js-mf-1",
          label: "Returns ['MAYA', 'ZARA'] for sample input",
          type: "js_assert",
          expression: `JSON.stringify(getPassingNames([{name:"Maya",score:88},{name:"Leo",score:62},{name:"Zara",score:95}])) === JSON.stringify(["MAYA","ZARA"])`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-08",
    },
    {
      id: "js-objects-destructuring",
      slug: "objects-and-destructuring",
      moduleId: "js-mod-1",
      moduleTitle: "Module 1: Functions & Array Pipelines",
      level: "beginner",
      title: "Objects, Destructuring & Spread",
      summary: "Update object records immutably and extract properties cleanly with destructuring.",
      estimatedMinutes: 12,
      runtimeType: "javascript",
      objectives: [
        "Extract fields and set defaults using destructuring.",
        "Return updated object copies using `{ ...obj, key: val }`.",
      ],
      explanationBlocks: [
        {
          heading: "Immutable state updates",
          paragraphs: [
            "Modern web frameworks rely on immutable updates: instead of mutating `user.role = 'pro'`, return `{ ...user, role: 'pro' }`. Destructuring lets you unpack values cleanly in one line.",
          ],
          codeExample: {
            language: "javascript",
            title: "Safe object merge",
            code: `const profile = { name: "Maya", plan: "free" };
const upgraded = { ...profile, plan: "pro" };`,
          },
        },
      ],
      commonMistakes: ["Mutating the input object directly instead of returning a new object."],
      challengePrompt:
        "Implement `enrollUser(user, trackId)` returning a NEW object that preserves all fields of `user`, sets `enrolledTrack: trackId`, and increments `enrollCount` by 1 (defaulting from `0` if missing).",
      hints: [
        "Use `const nextCount = (user.enrollCount || 0) + 1;` and return `{ ...user, enrolledTrack: trackId, enrollCount: nextCount }`.",
      ],
      starterFiles: [
        {
          path: "main.js",
          language: "javascript",
          content: `function enrollUser(user, trackId) {
  // TODO: return a new object without mutating user
  return user;
}

const u = { name: "Aarav" };
const updated = enrollUser(u, "python");
console.log("Original:", u);
console.log("Updated:", updated);
`,
        },
      ],
      checks: [
        {
          id: "chk-js-obj-1",
          label: "Sets enrolledTrack and increments enrollCount without mutating original",
          type: "js_assert",
          expression: `(() => { const orig = { name: "A" }; const res = enrollUser(orig, "sql"); return orig.enrolledTrack === undefined && res.name === "A" && res.enrolledTrack === "sql" && res.enrollCount === 1; })()`,
        },
        {
          id: "chk-js-obj-2",
          label: "Increments existing enrollCount accurately",
          type: "js_assert",
          expression: `enrollUser({ name: "B", enrollCount: 2 }, "js").enrollCount === 3`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-08",
    },
    {
      id: "js-defensive-edge-cases",
      slug: "defensive-edge-cases",
      moduleId: "js-mod-2",
      moduleTitle: "Module 2: Aggregation, Safety & Capstone",
      level: "intermediate",
      title: "Defensive Validation & Edge Cases",
      summary: "Guard against null, empty strings, NaN, and division by zero so functions never crash.",
      estimatedMinutes: 12,
      runtimeType: "javascript",
      objectives: [
        "Validate inputs early using guard clauses.",
        "Use optional chaining `?.` and nullish coalescing `??`.",
      ],
      conceptCheck: {
        question: "Why is `value ?? 10` often safer than `value || 10` for numeric settings?",
        options: [
          "`||` treats `0` as falsy and replaces it with `10`, whereas `??` only triggers on `null`/`undefined`",
          "`??` is faster at math",
          "`||` throws an error on numbers",
          "They behave identically",
        ],
        correctIndex: 0,
        explanation:
          "If a user legitimately sets `discount = 0`, `0 || 10` evaluates to `10`! Nullish coalescing `0 ?? 10` keeps `0`.",
      },
      explanationBlocks: [
        {
          heading: "Early returns keep code flat",
          paragraphs: [
            "Instead of nesting deep `if` blocks, check invalid edge cases at the top of your function and return a safe default right away.",
          ],
        },
      ],
      commonMistakes: ["Dividing by `items.length` when `items` is empty (`[]`), producing `NaN`."],
      challengePrompt:
        "Implement `safeAverage(scores)` that handles empty or non-array inputs by returning `0`, ignores non-finite values, and returns the average rounded to 1 decimal place.",
      hints: [
        "Filter valid numbers with `Number.isFinite(n)` first.",
        "If `valid.length === 0`, return `0`. Otherwise compute `Number((sum / valid.length).toFixed(1))`.",
      ],
      starterFiles: [
        {
          path: "main.js",
          language: "javascript",
          content: `function safeAverage(scores) {
  // TODO: guard non-array, empty array, and non-finite entries
  return 0;
}

console.log(safeAverage([90, 82, null, 74]));
console.log(safeAverage([]));
`,
        },
      ],
      checks: [
        {
          id: "chk-js-edge-1",
          label: "Returns 0 for empty or null input",
          type: "js_assert",
          expression: `safeAverage([]) === 0 && safeAverage(null) === 0`,
        },
        {
          id: "chk-js-edge-2",
          label: "Ignores null/NaN and rounds average to 1 decimal",
          type: "js_assert",
          expression: `safeAverage([90, 82, null, 74]) === 82`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-08",
    },
    {
      id: "js-reduce-summaries",
      slug: "reduce-and-summaries",
      moduleId: "js-mod-2",
      moduleTitle: "Module 2: Aggregation, Safety & Capstone",
      level: "intermediate",
      title: "Grouping & Summaries with .reduce()",
      summary: "Roll up arrays of transactions into totals and category summary objects.",
      estimatedMinutes: 14,
      runtimeType: "javascript",
      objectives: [
        "Accumulate totals and grouped dictionaries using `.reduce()`.",
      ],
      explanationBlocks: [
        {
          heading: "Building a summary dictionary",
          paragraphs: [
            "`.reduce((acc, item) => ..., initialValue)` folds an entire array into a single number, string, or lookup object.",
          ],
        },
      ],
      commonMistakes: ["Forgetting to return `acc` at the end of the `.reduce()` callback."],
      challengePrompt:
        "Implement `sumByCategory(expenses)` returning an object mapping each `category` to its summed `amount`.",
      hints: [
        "Inside `reduce`, initialize `acc[item.category] = (acc[item.category] || 0) + item.amount; return acc;`.",
      ],
      starterFiles: [
        {
          path: "main.js",
          language: "javascript",
          content: `function sumByCategory(expenses) {
  // TODO: fold array into { category: totalAmount }
  return {};
}

const data = [
  { category: "Cloud", amount: 25 },
  { category: "Design", amount: 15 },
  { category: "Cloud", amount: 35 },
];
console.log(sumByCategory(data));
`,
        },
      ],
      checks: [
        {
          id: "chk-js-red-1",
          label: "Sums categories accurately ({ Cloud: 60, Design: 15 })",
          type: "js_assert",
          expression: `(() => { const r = sumByCategory([{category:"Cloud",amount:25},{category:"Design",amount:15},{category:"Cloud",amount:35}]); return r.Cloud === 60 && r.Design === 15; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-08",
    },
    {
      id: "js-capstone-task-engine",
      slug: "capstone-task-filter-engine",
      moduleId: "js-mod-2",
      moduleTitle: "Module 2: Aggregation, Safety & Capstone",
      level: "intermediate",
      title: "Capstone: Task Filter & Priority Engine",
      summary: "Combine filtering, searching, and priority sorting into a reusable production-grade helper.",
      estimatedMinutes: 18,
      runtimeType: "javascript",
      isProject: true,
      objectives: [
        "Filter tasks by status, search query, and priority sort order.",
        "Keep the input array unmutated by copying before `.sort()`.",
      ],
      explanationBlocks: [
        {
          heading: "Why `.sort()` needs a shallow copy",
          paragraphs: [
            "Unlike `.map()` and `.filter()`, JavaScript's `.sort()` mutates the array in place! Calling `[...list].sort(...)` keeps your function pure.",
          ],
        },
      ],
      commonMistakes: ["Mutating the original `tasks` array with `.sort()`."],
      challengePrompt:
        "Implement `queryTasks(tasks, opts)` where `opts` can include `{ onlyOpen, search }`. Keep matching tasks, sort by `priority` descending (higher priority number first), and return the new sorted array.",
      hints: [
        "Filter `onlyOpen`: if `opts?.onlyOpen`, keep `!t.done`.",
        "Filter `search`: if `opts?.search`, check `t.title.toLowerCase().includes(opts.search.toLowerCase())`.",
        "Sort a copy `[...filtered].sort((a, b) => b.priority - a.priority)`.",
      ],
      starterFiles: [
        {
          path: "main.js",
          language: "javascript",
          content: `function queryTasks(tasks, opts = {}) {
  // TODO: filter by onlyOpen and search, then sort descending by priority without mutating tasks
  return tasks;
}

const sample = [
  { id: 1, title: "Fix auth redirect", priority: 2, done: false },
  { id: 2, title: "Write SQL tests", priority: 3, done: false },
  { id: 3, title: "Archive old docs", priority: 1, done: true },
];
console.log(queryTasks(sample, { onlyOpen: true }));
`,
        },
      ],
      checks: [
        {
          id: "chk-js-cap-1",
          label: "Filters open tasks and sorts highest priority first",
          type: "js_assert",
          expression: `(() => { const s = [{id:1,title:"A",priority:1,done:false},{id:2,title:"B",priority:3,done:false},{id:3,title:"C",priority:5,done:true}]; const r = queryTasks(s, { onlyOpen: true }); return r.length === 2 && r[0].id === 2 && r[1].id === 1 && s[0].id === 1; })()`,
        },
        {
          id: "chk-js-cap-2",
          label: "Supports case-insensitive title search",
          type: "js_assert",
          expression: `(() => { const s = [{id:1,title:"SQL Query",priority:2,done:false},{id:2,title:"CSS Grid",priority:1,done:false}]; const r = queryTasks(s, { search: "sql" }); return r.length === 1 && r[0].id === 1; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-08",
    },
  ],
  faqs: [],
  updatedAt: "2026-12-08",
};
