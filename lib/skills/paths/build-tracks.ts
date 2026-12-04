import type { SkillPath } from "../types";

export const AI_ML_PATH: SkillPath = {
  id: "ai-ml-engineering",
  slug: "ai-ml-engineering",
  categoryId: "artificial-intelligence",
  title: "Friendly Intro to How AI Works",
  subtitle:
    "See how AI counts words, matches answers, predicts numbers, and avoids making things up — one simple line at a time.",
  description:
    "No complex math formulas needed. Practice the 4 core ideas behind modern AI tools like ChatGPT and Gemini using short, beginner-friendly Python examples right in your browser.",
  level: "Beginner Friendly",
  estimatedHours: 1,
  runtimeType: "python",
  isLive: true,
  objectives: [
    "Count how many words and tokens an AI model sees in a sentence.",
    "Match a user question to the best helpful topic card.",
    "Predict simple numbers using a multiply-and-add rule.",
    "Keep AI answers honest by checking trusted notes first.",
  ],
  prerequisites: [
    "Zero AI or math background required — every step starts half-built.",
  ],
  modules: [
    {
      id: "ai-mod-1",
      title: "Part 1: Reading Words & Finding Matches",
      level: "beginner",
      description: "See how AI reads sentences and finds the closest topic.",
      lessonSlugs: ["tokenization-and-word-counts", "cosine-similarity-search"],
    },
    {
      id: "ai-mod-2",
      title: "Part 2: Smart Guessing & Honest Answers",
      level: "beginner",
      description: "Predict simple numbers and prevent AI from guessing wildly.",
      lessonSlugs: ["linear-regression-predictor", "rag-grounding-validator"],
    },
  ],
  lessons: [
    {
      id: "ai-tokens",
      slug: "tokenization-and-word-counts",
      moduleId: "ai-mod-1",
      moduleTitle: "Part 1: Reading Words & Finding Matches",
      level: "beginner",
      title: "How AI Counts Words (Tokens)",
      summary: "Split a sentence into lowercase words and estimate how many AI tokens it uses.",
      estimatedMinutes: 5,
      runtimeType: "python",
      objectives: [
        "Split text into simple lowercase words.",
        "Estimate AI tokens (~1.3x words).",
      ],
      explanationBlocks: [
        {
          heading: "What is an AI token?",
          paragraphs: [
            "AI models break text into small word pieces called tokens. A good everyday rule of thumb is that 10 English words equal about 13 tokens (`words * 1.3`).",
          ],
          codeExample: {
            language: "python",
            title: "Quick example",
            code: `words = "hello world ai".split()
tokens = round(len(words) * 1.3)
print(tokens)`,
          },
          tip: "`round(len(words) * 1.3)` turns decimals into a clean whole number.",
        },
      ],
      commonMistakes: [
        "Forgetting to change `return 0` in `estimate_tokens`.",
      ],
      challengePrompt:
        "Use the Interactive Token Estimator to type or keep a 4+ word sentence and set the Token Multiplier to ~1.3x, then click Check Step ▶.",
      hints: [
        "Slide the Token Multiplier to 1.3 (between 1.2 and 1.4) and click Check Step ▶.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def tokenize(text: str) -> list[str]:
    # Already done for you: split text into clean lowercase words
    return text.lower().split()

def estimate_tokens(words: list[str]) -> int:
    # TODO (1 simple change): return round(len(words) * 1.3)
    return 0

sample = "Learning practical AI skills is actually super fun today"
words = tokenize(sample)
print("Words:", len(words), "Estimated tokens:", estimate_tokens(words))
`,
        },
      ],
      checks: [
        {
          id: "chk-tok-fn",
          label: "Splits text into clean lowercase words",
          type: "py_assert",
          pythonTest: `assert tokenize("Hello AI") == ["hello", "ai"]`,
        },
        {
          id: "chk-est-fn",
          label: "estimate_tokens(['a'] * 10) returns 13",
          type: "py_assert",
          pythonTest: `assert estimate_tokens(["a"] * 10) == 13`,
        },
        {
          id: "chk-tok-out",
          label: "Prints Words: 9",
          type: "py_stdout",
          pattern: "Words:\\s*9",
        },
      ],
      faqs: [
        {
          q: "Why do AI chats have token limits?",
          a: "Counting tokens helps AI models know how much text fits into memory for one conversation.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "ai-cosine",
      slug: "cosine-similarity-search",
      moduleId: "ai-mod-1",
      moduleTitle: "Part 1: Reading Words & Finding Matches",
      level: "beginner",
      title: "Teaching AI to Match the Right Topic",
      summary: "Count how many words a question shares with each guide so AI picks the best match.",
      estimatedMinutes: 6,
      runtimeType: "python",
      objectives: [
        "Compare two word lists using Python sets (`q_words & d_words`).",
      ],
      explanationBlocks: [
        {
          heading: "How AI search finds helpful answers",
          paragraphs: [
            "When you ask a question, AI compares your words against stored notes and picks whichever card shares the most words in common.",
          ],
          codeExample: {
            language: "python",
            title: "Counting matching words",
            code: `a = set(["python", "ai"])
b = set(["python", "guide"])
print(len(a & b))  # prints 1 ("python")`,
          },
          tip: "`set(a) & set(b)` finds the overlapping words automatically!",
        },
      ],
      commonMistakes: ["Leaving `return 0` instead of `return len(set_a & set_b)`."],
      challengePrompt:
        "Compare the shared words against the query `'learn python ai'` and pick the best matching topic card from the dropdown.",
      hints: [
        "Select Python AI Starter Guide (2 shared words: python, ai) and click Check Step ▶.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def similarity_score(words_a: list[str], words_b: list[str]) -> int:
    # TODO (1 line): return the count of shared words: len(set(words_a) & set(words_b))
    return 0

query = ["learn", "python", "ai"]
docs = {
    "cooking_recipe": ["pasta", "tomato", "sauce"],
    "python_ml_guide": ["python", "ai", "starter", "guide"],
    "travel_blog": ["beach", "flight", "hotel"],
}

best_doc = max(docs, key=lambda name: similarity_score(query, docs[name]))
print("Best match:", best_doc, "| Shared words:", similarity_score(query, docs[best_doc]))
`,
        },
      ],
      checks: [
        {
          id: "chk-cos-ident",
          label: "Matching lists count shared words accurately",
          type: "py_assert",
          pythonTest: `assert similarity_score(["python", "ai"], ["python", "ai", "fun"]) == 2`,
        },
        {
          id: "chk-cos-match",
          label: "Picks python_ml_guide as Best match",
          type: "py_stdout",
          pattern: "Best match:\\s*python_ml_guide",
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "ai-regression",
      slug: "linear-regression-predictor",
      moduleId: "ai-mod-2",
      moduleTitle: "Part 2: Smart Guessing & Honest Answers",
      level: "beginner",
      title: "Simple AI Number Prediction",
      summary: "Predict a price from square footage with one clean multiply-and-add formula.",
      estimatedMinutes: 6,
      runtimeType: "python",
      objectives: [
        "Turn an input size into a numeric prediction cleanly.",
      ],
      explanationBlocks: [
        {
          heading: "Prediction is often just multiply + add",
          paragraphs: [
            "At the heart of many AI predictors is a simple trend line: `prediction = size * rate + base_fee`. Change one rule, and the model predicts every house cleanly!",
          ],
        },
      ],
      commonMistakes: ["Forgetting to add the `+ 50` base value."],
      challengePrompt:
        "Adjust the price-per-sqft ($0.20k) and base fee ($50k) sliders so the 1,000 sqft model predicts $250k cleanly.",
      hints: [
        "Set Price per sq ft to 0.20 and Base fee to 50, then click Check Step ▶.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def predict_price(sqft: float) -> float:
    # TODO: return sqft * 0.2 + 50
    return 0

for size in [500, 800, 1000, 1200]:
    print(f"{size} sqft -> \${predict_price(size)}k")
`,
        },
      ],
      checks: [
        {
          id: "chk-lin-pred",
          label: "predict_price(1000) returns 250.0",
          type: "py_assert",
          pythonTest: `assert predict_price(1000) == 250.0 and predict_price(500) == 150.0`,
        },
        {
          id: "chk-lin-out",
          label: "Prints 1000 sqft -> $250.0k",
          type: "py_stdout",
          pattern: "250\\.0k",
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "ai-rag",
      slug: "rag-grounding-validator",
      moduleId: "ai-mod-2",
      moduleTitle: "Part 2: Smart Guessing & Honest Answers",
      level: "beginner",
      title: "Stopping AI From Making Things Up (RAG)",
      summary: "Check your trusted notes list first and say 'I don't know' when nothing matches.",
      estimatedMinutes: 7,
      runtimeType: "python",
      objectives: [
        "Search trusted notes before generating an answer.",
      ],
      explanationBlocks: [
        {
          heading: "Why smart AI checks notes first",
          paragraphs: [
            "Retrieval-Augmented Generation (RAG) simply means: look up the matching trusted note first, and admit when the answer isn't in your notes instead of guessing.",
          ],
        },
      ],
      commonMistakes: ["Returning a guess even when no note contains the keyword."],
      challengePrompt:
        "Enable both trusted-note grounding rules (`Search Trusted Notes` and `Say 'Not found in notes' when missing`), then click Check Step ▶.",
      hints: [
        "Turn on both toggles in the RAG Grounding panel to prevent ungrounded guesses.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def answer_from_notes(keyword: str, notes: list[str]) -> str:
    for note in notes:
        # TODO: if keyword.lower() in note.lower(), return note
        pass
    return "Not found in trusted notes."

trusted = [
    "Python runs inside an isolated browser worker.",
    "CSS flexbox centers cards cleanly.",
]

print("Result 1:", answer_from_notes("python", trusted))
print("Result 2:", answer_from_notes("mars", trusted))
`,
        },
      ],
      checks: [
        {
          id: "chk-rag-fn",
          label: "Finds matching Python note",
          type: "py_assert",
          pythonTest: `assert "Python runs" in answer_from_notes("python", trusted)`,
        },
        {
          id: "chk-rag-empty",
          label: "Says 'Not found in trusted notes.' when topic is missing",
          type: "py_assert",
          pythonTest: `assert answer_from_notes("astronomy", trusted) == "Not found in trusted notes."`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
  ],
  faqs: [],
  updatedAt: "2026-12-03",
};

export const DATA_SCIENCE_PATH: SkillPath = {
  id: "data-analytics-python",
  slug: "data-analytics-python",
  categoryId: "data-science",
  title: "Everyday Data Science & Analytics",
  subtitle:
    "Clean messy lists, group category sales, match customer tiers, and spot huge spikes in simple, bite-sized steps.",
  description:
    "Learn practical data analysis with everyday Python — no scary statistics background needed. Clean numbers, add up totals by group, and spot outliers in minutes.",
  level: "Beginner Friendly",
  estimatedHours: 1,
  runtimeType: "python",
  isLive: true,
  objectives: [
    "Ignore blank or 'N/A' values safely when summing numbers.",
    "Group sales totals by category.",
    "Match customers with their plan tier.",
    "Spot skewed outliers cleanly.",
  ],
  prerequisites: ["No data background needed — starter templates do the heavy lifting."],
  modules: [
    {
      id: "ds-mod-1",
      title: "Part 1: Cleaning & Adding Up Data",
      level: "beginner",
      description: "Skip bad values and group totals cleanly.",
      lessonSlugs: ["cleaning-messy-csv-records", "grouping-and-aggregations"],
    },
    {
      id: "ds-mod-2",
      title: "Part 2: Matching & Spotting Spikes",
      level: "beginner",
      description: "Combine two lists and spot extreme outliers.",
      lessonSlugs: ["filtering-and-joining-tables", "summary-stats-and-outliers"],
    },
  ],
  lessons: [
    {
      id: "ds-csv-clean",
      slug: "cleaning-messy-csv-records",
      moduleId: "ds-mod-1",
      moduleTitle: "Part 1: Cleaning & Adding Up Data",
      level: "beginner",
      title: "Skipping Blank & Broken Numbers",
      summary: "Keep only valid positive numbers from a messy price list and sum them up.",
      estimatedMinutes: 5,
      runtimeType: "python",
      objectives: [
        "Filter out non-numeric strings like `'N/A'` or empty values.",
      ],
      explanationBlocks: [
        {
          heading: "Why analysts clean data first",
          paragraphs: [
            "Real spreadsheets always have missing blanks or `'N/A'` entries. Skipping broken values first keeps your totals accurate.",
          ],
          tip: "Toggle both cleanup switches to filter out corrupted cells automatically.",
        },
      ],
      commonMistakes: ["Forgetting to append `amt` into `clean` inside the `try:` block."],
      challengePrompt:
        "Enable both Data Cleaning toggles (`Skip 'N/A' placeholder rows` and `Skip blank cells`) so only valid numbers total $200.00.",
      hints: [
        "Turn on both cleanup switches and click Check Step ▶.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `RAW_PRICES = ["49.50", "N/A", "120.00", "", "30.50"]

def clean_prices(raw_list: list[str]) -> list[float]:
    clean = []
    for item in RAW_PRICES if raw_list is RAW_PRICES else raw_list:
        try:
            # TODO (1 line): clean.append(float(item))
            pass
        except ValueError:
            continue
    return clean

valid = clean_prices(RAW_PRICES)
print("Valid count:", len(valid), "| Total:", sum(valid))
`,
        },
      ],
      checks: [
        {
          id: "chk-ds-clean-count",
          label: "Keeps 3 valid prices summing to 200.0",
          type: "py_assert",
          pythonTest: `res = clean_prices(RAW_PRICES)\nassert len(res) == 3 and sum(res) == 200.0`,
        },
        {
          id: "chk-ds-clean-out",
          label: "Prints Total: 200.0",
          type: "py_stdout",
          pattern: "Total:\\s*200\\.0",
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "ds-groupby",
      slug: "grouping-and-aggregations",
      moduleId: "ds-mod-1",
      moduleTitle: "Part 1: Cleaning & Adding Up Data",
      level: "beginner",
      title: "Adding Up Sales by Category",
      summary: "Group product sales into buckets using a simple dictionary.",
      estimatedMinutes: 6,
      runtimeType: "python",
      objectives: ["Add each row's `revenue` onto its `category` bucket."],
      explanationBlocks: [
        {
          heading: "Grouping into buckets",
          paragraphs: [
            "`totals[cat] = totals.get(cat, 0.0) + row['revenue']` lets you add up any number of categories in a single readable line.",
          ],
        },
      ],
      commonMistakes: ["Overwriting `totals[cat] = row['revenue']` instead of adding to the existing sum."],
      challengePrompt:
        "Choose `category` as the grouping column in the dropdown so transactions roll up cleanly into Courses, Studios, and Mentoring.",
      hints: [
        "Pick `category (Courses / Studios / Mentoring)` and click Check Step ▶.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `SALES = [
    {"category": "Courses", "revenue": 120.0},
    {"category": "Studios", "revenue": 80.0},
    {"category": "Courses", "revenue": 180.0},
    {"category": "Mentoring", "revenue": 50.0},
]

def revenue_by_category(rows: list[dict]) -> dict[str, float]:
    totals = {}
    for row in rows:
        cat = row["category"]
        # TODO (1 line): add row["revenue"] into totals[cat]
    return totals

print("Summary:", revenue_by_category(SALES))
`,
        },
      ],
      checks: [
        {
          id: "chk-ds-grp",
          label: "Sums Courses to 300.0, Studios to 80.0, Mentoring to 50.0",
          type: "py_assert",
          pythonTest: `assert revenue_by_category(SALES) == {"Courses": 300.0, "Studios": 80.0, "Mentoring": 50.0}`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "ds-joins",
      slug: "filtering-and-joining-tables",
      moduleId: "ds-mod-2",
      moduleTitle: "Part 2: Matching & Spotting Spikes",
      level: "beginner",
      title: "Matching Orders to Customer Plans",
      summary: "Look up each customer's plan cleanly (with an `'unknown'` fallback).",
      estimatedMinutes: 6,
      runtimeType: "python",
      objectives: ["Use `plan_by_id.get(order['user_id'], 'unknown')` cleanly."],
      explanationBlocks: [
        {
          heading: "Safe dictionary lookups",
          paragraphs: [
            "Using `.get(key, 'unknown')` prevents crashes whenever an order has a missing user ID.",
          ],
        },
      ],
      commonMistakes: ["Using `plan_by_id[order['user_id']]` which crashes if the ID is missing."],
      challengePrompt:
        "Select `user_id -> users.id` as the join key and enable the safe `'unknown'` fallback toggle for missing accounts.",
      hints: [
        "Select `user_id -> users.id` and check the `'unknown'` fallback switch.",
      ],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `USERS = [{"id": "u1", "plan": "pro"}, {"id": "u2", "plan": "free"}]
ORDERS = [
    {"order_id": 1, "user_id": "u1", "amount": 29},
    {"order_id": 2, "user_id": "u2", "amount": 9},
    {"order_id": 3, "user_id": "u9", "amount": 15},
]

def join_orders_with_plan(orders: list[dict], users: list[dict]) -> list[dict]:
    plan_by_id = {u["id"]: u["plan"] for u in users}
    result = []
    for o in orders:
        # TODO (1 change): replace "todo" with plan_by_id.get(o["user_id"], "unknown")
        plan = "todo"
        result.append({"order_id": o["order_id"], "amount": o["amount"], "plan": plan})
    return result

print("Joined:", join_orders_with_plan(ORDERS, USERS))
`,
        },
      ],
      checks: [
        {
          id: "chk-ds-join",
          label: "Joins plans and uses 'unknown' fallback cleanly",
          type: "py_assert",
          pythonTest: `res = join_orders_with_plan(ORDERS, USERS)\nassert [r["plan"] for r in res] == ["pro", "free", "unknown"]`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "ds-outliers",
      slug: "summary-stats-and-outliers",
      moduleId: "ds-mod-2",
      moduleTitle: "Part 2: Matching & Spotting Spikes",
      level: "beginner",
      title: "Spotting Huge Outliers vs Typical Values",
      summary: "Compare mean vs median and collect numbers higher than a threshold.",
      estimatedMinutes: 6,
      runtimeType: "python",
      objectives: ["Find values exceeding a threshold cleanly."],
      explanationBlocks: [
        {
          heading: "Why one huge spike skews an average",
          paragraphs: [
            "Python's built-in `statistics.median()` gives the calm middle value even when one abnormal spike (`1950`) shoots the average way up.",
          ],
        },
      ],
      commonMistakes: ["Using `>=` instead of `>` for values strictly above the threshold."],
      challengePrompt:
        "Adjust the Outlier Threshold Cap below 1,950ms so the extreme latency spike is flagged cleanly.",
      hints: ["Slide the cap below 1,900ms (e.g. 500ms) and click Check Step ▶."],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `import statistics

def find_outliers(values: list[float], threshold: float = 500.0) -> list[float]:
    # TODO: return [v for v in values if v > threshold]
    return []

latencies = [110, 120, 130, 125, 1950]
print("Average:", statistics.mean(latencies), "| Typical (Median):", statistics.median(latencies))
print("Outliers:", find_outliers(latencies, 500.0))
`,
        },
      ],
      checks: [
        {
          id: "chk-ds-stats",
          label: "Finds the [1950] spike cleanly",
          type: "py_assert",
          pythonTest: `assert find_outliers([110, 120, 1950], 500.0) == [1950]`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
  ],
  faqs: [],
  updatedAt: "2026-12-03",
};

export const CYBERSECURITY_PATH: SkillPath = {
  id: "defensive-cybersecurity",
  slug: "defensive-cybersecurity",
  categoryId: "cybersecurity",
  title: "Friendly Web Safety & Defense Basics",
  subtitle:
    "Spot unsafe HTML, block suspicious links, check password length, and flag suspicious logins with guided 1-line fixes.",
  description:
    "Learn practical online defense interactively right in your browser. Fix real safety issues one simple line at a time.",
  level: "Beginner Friendly",
  estimatedHours: 1,
  runtimeType: "web",
  isLive: true,
  objectives: [
    "Render comments safely as text (`textContent`) instead of raw HTML.",
    "Allow only safe `https:` / `http:` links.",
    "Check password minimum length cleanly.",
    "Flag repeated failed login attempts.",
  ],
  prerequisites: ["No security background needed."],
  modules: [
    {
      id: "sec-mod-1",
      title: "Part 1: Safe Text & Safe Links",
      level: "beginner",
      description: "Stop unsafe scripts and bad link schemes cleanly.",
      lessonSlugs: ["xss-output-escaping", "safe-url-validation"],
    },
    {
      id: "sec-mod-2",
      title: "Part 2: Passwords & Login Alerts",
      level: "beginner",
      description: "Protect user accounts from weak passwords and login bursts.",
      lessonSlugs: ["password-policy-auditor", "security-log-alert-filter"],
    },
  ],
  lessons: [
    {
      id: "sec-xss-escape",
      slug: "xss-output-escaping",
      moduleId: "sec-mod-1",
      moduleTitle: "Part 1: Safe Text & Safe Links",
      level: "beginner",
      title: "1-Word Fix: Keeping User Comments Safe",
      summary: "Change `innerHTML` to `textContent` so unsafe HTML payloads stay harmless text.",
      estimatedMinutes: 5,
      runtimeType: "web",
      objectives: ["Use `textContent` instead of `innerHTML` for untrusted text."],
      explanationBlocks: [
        {
          heading: "Why textContent keeps browsers safe",
          paragraphs: [
            "Writing `preview.textContent = text` displays every symbol safely as plain text instead of running accidental HTML or scripts.",
          ],
        },
      ],
      commonMistakes: ["Leaving `.innerHTML` unchanged."],
      challengePrompt:
        "Switch the Comment Rendering Mode from Unsafe HTML Sink to Safe Plain Text (`textContent`) so attack payloads stay inert.",
      hints: ["Pick `Safe Plain Text (textContent — inert)` and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Safe Comment Box</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>Safe Comment Preview</h1>
  <p id="preview" style="padding:12px;background:#1e293b;border-radius:8px;"></p>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.renderComment = function renderComment(text) {
  const preview = document.querySelector("#preview");
  // TODO (1-word fix): change innerHTML to textContent
  preview.innerHTML = text;
};

window.renderComment('<img src="x" onerror="alert(1)"> Safe User');`,
        },
      ],
      checks: [
        {
          id: "chk-xss-safe",
          label: "Comment renders safely as plain text with zero <img> tags",
          type: "web_js_eval",
          expression: `(() => { window.renderComment('<img src="x" onerror="1">'); const el = document.querySelector('#preview'); return el.querySelectorAll('img').length === 0 && el.textContent.includes('<img'); })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "sec-safe-url",
      slug: "safe-url-validation",
      moduleId: "sec-mod-1",
      moduleTitle: "Part 1: Safe Text & Safe Links",
      level: "beginner",
      title: "Blocking Fake 'javascript:' Links",
      summary: "Allow only real `https:` and `http:` links cleanly.",
      estimatedMinutes: 6,
      runtimeType: "web",
      objectives: ["Check `u.protocol` safely before linking user URLs."],
      explanationBlocks: [
        {
          heading: "Only trust http: or https:",
          paragraphs: [
            "Using `new URL(raw).protocol` tells you immediately if a link starts with `https:` or something sneaky like `javascript:`.",
          ],
        },
      ],
      commonMistakes: ["Returning `true` without checking `u.protocol`."],
      challengePrompt:
        "Turn on both Link Firewall rules (`Allow https:/http:` and `Block javascript:/data:`) to reject unsafe clicks.",
      hints: ["Check both toggles in the Link Firewall panel and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Safe Links</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>Safe Link Checker</h1>
  <ul id="results"></ul>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.isSafeHttpUrl = function isSafeHttpUrl(raw) {
  try {
    const u = new URL(raw);
    // TODO: check u.protocol === "https:" || u.protocol === "http:"
    return true;
  } catch {
    return false;
  }
};

const samples = ["https://learningallied.world/skills", "javascript:alert(1)"];
document.querySelector("#results").innerHTML = samples
  .map((s) => \`<li>\${s} => \${window.isSafeHttpUrl(s) ? "SAFE" : "BLOCKED"}</li>\`)
  .join("");`,
        },
      ],
      checks: [
        {
          id: "chk-url-allow",
          label: "Allows https:// and blocks javascript: or invalid links",
          type: "web_js_eval",
          expression: `window.isSafeHttpUrl("https://learningallied.world") === true && window.isSafeHttpUrl("javascript:alert(1)") === false && window.isSafeHttpUrl("not a url") === false`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "sec-password-policy",
      slug: "password-policy-auditor",
      moduleId: "sec-mod-2",
      moduleTitle: "Part 2: Passwords & Login Alerts",
      level: "beginner",
      title: "Checking Minimum Password Length",
      summary: "Verify passwords are at least 12 characters long before accepting them.",
      estimatedMinutes: 5,
      runtimeType: "web",
      objectives: ["Check `s.length >= 12` cleanly."],
      explanationBlocks: [
        {
          heading: "Long passwords are hard to crack",
          paragraphs: [
            "Requiring 12+ characters gives accounts strong protection right away.",
          ],
        },
      ],
      commonMistakes: ["Using `>` instead of `>= 12`."],
      challengePrompt:
        "Raise the Minimum Required Characters slider to 12 or higher so weak short passwords are blocked.",
      hints: ["Set Minimum Required Characters >= 12 and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Password Length</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>Password Check</h1>
  <p id="status"></p>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.auditPassword = function auditPassword(pw) {
  const s = String(pw || "");
  const reasons = [];
  // TODO: if (s.length < 12) reasons.push("Too short");
  return { strong: reasons.length === 0, reasons };
};

document.querySelector("#status").textContent =
  window.auditPassword("CorrectHorse99").strong ? "Strong password!" : "Weak password";`,
        },
      ],
      checks: [
        {
          id: "chk-pw-rules",
          label: "Rejects short passwords and accepts 12+ character ones",
          type: "web_js_eval",
          expression: `window.auditPassword("short").strong === false && window.auditPassword("CorrectHorse99").strong === true`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "sec-log-triage",
      slug: "security-log-alert-filter",
      moduleId: "sec-mod-2",
      moduleTitle: "Part 2: Passwords & Login Alerts",
      level: "beginner",
      title: "Spotting Repeated Failed Logins",
      summary: "Flag any IP address with 3 or more failed (`401`) login events.",
      estimatedMinutes: 6,
      runtimeType: "web",
      objectives: ["Count `status === 401` entries and return matching IPs."],
      explanationBlocks: [
        {
          heading: "Spotting login bursts early",
          paragraphs: [
            "Counting failed attempts per IP helps block automated guessing before anyone breaks in.",
          ],
        },
      ],
      commonMistakes: ["Counting `200` OK logins along with `401` failures."],
      challengePrompt:
        "Enable the `Ignore 200 OK logins` filter and set the Alert Threshold slider to 3 failed attempts to flag IP `198.51.100.4`.",
      hints: ["Check the 401-only filter and move the threshold slider to 3."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Login Alerts</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>Failed Login Monitor</h1>
  <pre id="alerts"></pre>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.detectBruteForceIps = function detectBruteForceIps(events, threshold = 3) {
  const counts = {};
  for (const ev of events) {
    // TODO: if (ev.status === 401) counts[ev.ip] = (counts[ev.ip] || 0) + 1;
  }
  return Object.keys(counts).filter((ip) => counts[ip] >= threshold);
};

const logs = [
  { ip: "198.51.100.4", status: 401 },
  { ip: "198.51.100.4", status: 401 },
  { ip: "198.51.100.4", status: 401 },
  { ip: "203.0.113.9", status: 200 },
];
document.querySelector("#alerts").textContent = "Flagged: " + JSON.stringify(window.detectBruteForceIps(logs, 3));`,
        },
      ],
      checks: [
        {
          id: "chk-soc-triage",
          label: "Flags IPs with >= 3 failed 401 attempts",
          type: "web_js_eval",
          expression: `(() => { const r = window.detectBruteForceIps([{ip:"1.1.1.1",status:401},{ip:"1.1.1.1",status:401},{ip:"1.1.1.1",status:401},{ip:"2.2.2.2",status:200}], 3); return r.length === 1 && r[0] === "1.1.1.1"; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
  ],
  faqs: [],
  updatedAt: "2026-12-03",
};
