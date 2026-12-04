import type { SkillPath } from "../types";

export const DIGITAL_MARKETING_PATH: SkillPath = {
  id: "seo-growth-analytics",
  slug: "seo-growth-analytics",
  categoryId: "digital-marketing",
  title: "SEO, SERP Preview & Growth Funnel Studio",
  subtitle:
    "Optimize search titles & meta descriptions, repair semantic heading SEO, generate clean UTM tracking URLs, and diagnose conversion funnel drop-offs.",
  description:
    "Combine technical HTML SEO craftsmanship with quantitative funnel metrics inside an interactive marketing lab.",
  level: "Beginner to Intermediate",
  estimatedHours: 3.5,
  runtimeType: "web",
  isLive: true,
  objectives: [
    "Keep search titles (<= 60 chars) and meta descriptions (120–160 chars) inside SERP pixel limits.",
    "Fix multi-H1 and missing alt-text crawlability defects.",
    "Generate clean, URL-encoded UTM attribution links.",
    "Compute stage-by-stage funnel conversion percentages.",
  ],
  prerequisites: ["Basic familiarity with web pages or marketing campaigns."],
  modules: [
    {
      id: "mkt-mod-1",
      title: "Module 1: Technical & On-Page SEO",
      level: "beginner",
      description: "Craft click-worthy search snippets and semantic heading structure.",
      lessonSlugs: ["serp-title-and-meta-optimizer", "semantic-heading-and-schema"],
    },
    {
      id: "mkt-mod-2",
      title: "Module 2: Attribution & Funnel Metrics",
      level: "intermediate",
      description: "Build campaign tracking links and diagnose conversion leaks.",
      lessonSlugs: ["utm-campaign-link-builder", "conversion-funnel-dropoff-lab"],
    },
  ],
  lessons: [
    {
      id: "mkt-serp",
      slug: "serp-title-and-meta-optimizer",
      moduleId: "mkt-mod-1",
      moduleTitle: "Module 1: Technical & On-Page SEO",
      level: "beginner",
      title: "Google SERP Title & Meta Description Optimizer",
      summary: "Check snippet character limits and optimize a landing page `<title>` and `<meta description>`.",
      estimatedMinutes: 10,
      runtimeType: "web",
      objectives: ["Keep SEO titles concise (30–60 chars) and meta descriptions descriptive (120–160 chars)."],
      explanationBlocks: [
        {
          heading: "Winning organic clicks in search results",
          paragraphs: [
            "Search engines truncate titles beyond ~60 characters and meta descriptions beyond ~160 characters. Tight, intent-matched copy maximizes click-through rate.",
          ],
        },
      ],
      commonMistakes: ["Writing generic 1-word titles like `'Home'` or stuffing 25 keywords."],
      challengePrompt:
        "Write an SEO Title between 30 and 60 characters and verify the Meta Description stays inside 110–160 characters on the SERP card.",
      hints: ["Replace 'Home' with a clear 35-55 char search title like 'Learn Interactive Tech Skills | Learning Allied'."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>SERP Snippet Studio</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>SERP Snippet Auditor</h1>
  <pre id="serpOut"></pre>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.auditSerpSnippet = function auditSerpSnippet(title, description) {
  // TODO: title length 30..60 and description length 110..160
  return { titleOk: false, descOk: false };
};

const res = window.auditSerpSnippet(
  "Learn Python Interactively | Learning Allied",
  "Write and run Python 3 directly in your browser with interactive lessons, instant feedback checks, and an AI coding mentor."
);
document.querySelector("#serpOut").textContent = JSON.stringify(res, null, 2);`,
        },
      ],
      checks: [
        {
          id: "chk-mkt-serp",
          label: "Validates optimal title/description lengths cleanly",
          type: "web_js_eval",
          expression: `window.auditSerpSnippet("Learn Python Interactively | Learning Allied", "Write and run Python 3 directly in your browser with interactive lessons, instant feedback checks, and an AI coding mentor.").titleOk === true && window.auditSerpSnippet("Home", "Too short").titleOk === false`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "mkt-heading-seo",
      slug: "semantic-heading-and-schema",
      moduleId: "mkt-mod-1",
      moduleTitle: "Module 1: Technical & On-Page SEO",
      level: "beginner",
      title: "On-Page Heading & Image Alt Audit",
      summary: "Repair a page with missing `<h1>` and empty image `alt` text so search crawlers index cleanly.",
      estimatedMinutes: 10,
      runtimeType: "web",
      objectives: ["Ensure exactly one `<h1>` and descriptive `alt` text on hero images."],
      explanationBlocks: [
        {
          heading: "Accessibility and SEO align on semantic HTML",
          paragraphs: [
            "One clear `<h1>` signals the primary topic of a page, while meaningful `alt` attributes help both screen readers and Google Image Search.",
          ],
        },
      ],
      commonMistakes: ["Using styled `<div>` elements instead of semantic `<h1>` and `<h2>` headings."],
      challengePrompt:
        "Turn on `Convert Main Title to Semantic <h1>` and write a clear Hero Image Alt Text (>= 5 characters) for search engines and accessibility.",
      hints: ["Check the <h1> toggle and enter descriptive alt text like 'Interactive Python Studio preview'."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>SEO HTML Audit</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <main>
    <div class="hero-heading">Master Practical Tech Skills</div>
    <h2>Hands-on browser labs</h2>
    <img id="heroImg" src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='60'><rect width='120' height='60' fill='%233b82f6'/></svg>" alt="" />
  </main>
</body>
</html>`,
        },
      ],
      checks: [
        {
          id: "chk-mkt-h1",
          label: "Page has exactly 1 <h1> and non-empty #heroImg alt attribute",
          type: "web_js_eval",
          expression: `document.querySelectorAll('h1').length === 1 && (document.querySelector('#heroImg')?.getAttribute('alt') || '').trim().length >= 5`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "mkt-utm",
      slug: "utm-campaign-link-builder",
      moduleId: "mkt-mod-2",
      moduleTitle: "Module 2: Attribution & Funnel Metrics",
      level: "intermediate",
      title: "Interactive UTM Campaign Link Builder",
      summary: "Construct properly encoded `utm_source`, `utm_medium`, and `utm_campaign` URLs.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Append clean URLSearchParams safely onto any base landing page URL."],
      explanationBlocks: [
        {
          heading: "Clean attribution links prevent messy analytics",
          paragraphs: [
            "Using JavaScript's `URL` and `searchParams.set()` handles existing query strings and special character encoding automatically.",
          ],
        },
      ],
      commonMistakes: ["Manually concatenating `'?utm_source='` on URLs that already contain query parameters."],
      challengePrompt:
        "Fill in `utm_source`, `utm_medium`, and `utm_campaign` fields in the UTM Generator to inspect the complete tracking URL.",
      hints: ["Type values like 'email' in utm_medium and 'spring_launch' in utm_campaign, then click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>UTM Builder</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>UTM Tracking Link Generator</h1>
  <p id="utmOut"></p>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.buildUtmUrl = function buildUtmUrl(baseUrl, opts) {
  // TODO: append utm_source, utm_medium, and utm_campaign cleanly via URL.searchParams
  return baseUrl;
};

document.querySelector("#utmOut").textContent = window.buildUtmUrl(
  "https://learningallied.world/skills",
  { source: "newsletter", medium: "email", campaign: "python_launch" }
);`,
        },
      ],
      checks: [
        {
          id: "chk-mkt-utm",
          label: "Appends all three UTM query parameters accurately",
          type: "web_js_eval",
          expression: `(() => { const s = window.buildUtmUrl("https://learningallied.world/skills", { source: "yt", medium: "video", campaign: "demo" }); const u = new URL(s); return u.searchParams.get("utm_source") === "yt" && u.searchParams.get("utm_medium") === "video" && u.searchParams.get("utm_campaign") === "demo"; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "mkt-funnel",
      slug: "conversion-funnel-dropoff-lab",
      moduleId: "mkt-mod-2",
      moduleTitle: "Module 2: Attribution & Funnel Metrics",
      level: "intermediate",
      title: "Conversion Funnel Drop-Off Simulator",
      summary: "Calculate stage-to-stage conversion percentages and identify the steepest drop-off.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Compute overall Visitor->Paid conversion rate cleanly in JS."],
      explanationBlocks: [
        {
          heading: "Fix the leakiest stage before scaling ad spend",
          paragraphs: [
            "Doubling signup-to-activation rate produces the exact same revenue lift as doubling top-of-funnel ad spend—at zero extra customer acquisition cost.",
          ],
        },
      ],
      commonMistakes: ["Confusing step-to-step conversion rate with overall top-to-bottom conversion rate."],
      challengePrompt:
        "Improve the Signup -> Paid Conversion slider to >= 10% across 400 signups to generate at least 40 paid subscribers.",
      hints: ["Slide Signup -> Paid Conversion up to 10% or higher and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Funnel Metrics</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>Growth Funnel Telemetry</h1>
  <pre id="funnelOut"></pre>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.computeFunnel = function computeFunnel(visitors, signups, paid) {
  // TODO: compute signupRatePct, paidFromSignupPct, overallPct (1 decimal)
  return { signupRatePct: 0, paidFromSignupPct: 0, overallPct: 0 };
};

document.querySelector("#funnelOut").textContent = JSON.stringify(window.computeFunnel(2000, 400, 40), null, 2);`,
        },
      ],
      checks: [
        {
          id: "chk-mkt-funnel",
          label: "Computes 20.0% signup, 10.0% paid-from-signup, and 2.0% overall",
          type: "web_js_eval",
          expression: `(() => { const f = window.computeFunnel(2000, 400, 40); return f.signupRatePct === 20 && f.paidFromSignupPct === 10 && f.overallPct === 2; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
  ],
  faqs: [],
  updatedAt: "2026-12-03",
};

export const BUSINESS_ENTREPRENEURSHIP_PATH: SkillPath = {
  id: "startup-strategy-economics",
  slug: "startup-strategy-economics",
  categoryId: "business-entrepreneurship",
  title: "Startup Unit Economics & Strategy Modeling",
  subtitle:
    "Model CAC vs LTV, simulate SaaS pricing gross margins, forecast cash runway, and project monthly cohort retention in Python.",
  description:
    "Make grounded founder and product decisions by modeling real financial and growth numbers interactively in Python instead of guessing.",
  level: "Beginner to Intermediate",
  estimatedHours: 3.5,
  runtimeType: "python",
  isLive: true,
  objectives: [
    "Calculate Customer Acquisition Cost (CAC), Lifetime Value (LTV), and LTV:CAC ratio.",
    "Simulate gross margin % and break-even subscriber counts across pricing tiers.",
    "Calculate monthly net burn and cash runway months under hiring scenarios.",
    "Project recurring revenue cohorts cleanly with monthly churn rates.",
  ],
  prerequisites: ["No finance or coding background required—clear guided models."],
  modules: [
    {
      id: "biz-mod-1",
      title: "Module 1: Unit Economics & Pricing Margin",
      level: "beginner",
      description: "Test whether customer acquisition economics actually scale profitably.",
      lessonSlugs: ["cac-ltv-unit-economics", "pricing-margin-simulator"],
    },
    {
      id: "biz-mod-2",
      title: "Module 2: Runway Forecasting & Cohort Retention",
      level: "intermediate",
      description: "Model startup cash survival and compounding retention.",
      lessonSlugs: ["burn-rate-and-runway", "cohort-retention-forecast"],
    },
  ],
  lessons: [
    {
      id: "biz-cac-ltv",
      slug: "cac-ltv-unit-economics",
      moduleId: "biz-mod-1",
      moduleTitle: "Module 1: Unit Economics & Pricing Margin",
      level: "beginner",
      title: "CAC, LTV & Payback Unit Economics",
      summary: "Compute CAC, gross-margin-adjusted LTV, and LTV:CAC health ratio in Python.",
      estimatedMinutes: 12,
      runtimeType: "python",
      objectives: [
        "Compute `cac = marketing_spend / new_customers`.",
        "Evaluate `ltv = (monthly_arpu * gross_margin) / monthly_churn`.",
      ],
      explanationBlocks: [
        {
          heading: "The golden ratio of SaaS unit economics",
          paragraphs: [
            "If acquiring a customer costs more than you earn back in gross margin before they churn, scaling marketing actually accelerates losses. Most healthy SaaS businesses target an `LTV:CAC` ratio of `3.0x` or higher.",
          ],
          tip: "Always multiply ARPU by `gross_margin` (not raw top-line revenue) when calculating true LTV.",
        },
      ],
      commonMistakes: ["Forgetting to factor gross margin or dividing annual ARPU by monthly churn."],
      challengePrompt:
        "Adjust Monthly Price and Monthly Churn sliders until your LTV:CAC Ratio reaches a healthy >= 3.0x against a $50 CAC.",
      hints: ["Try raising Monthly Price to $20+ and lowering Monthly Churn to 5% or lower."],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def unit_economics(ad_spend: float, new_customers: int, arpu: float, margin: float, churn: float):
    # TODO: compute cac, ltv, and ltv/cac ratio
    cac = 0.0
    ltv = 0.0
    ratio = 0.0
    return round(cac, 2), round(ltv, 2), round(ratio, 2)

cac, ltv, ratio = unit_economics(ad_spend=5000, new_customers=100, arpu=20, margin=0.80, churn=0.05)
print(f"CAC: \${cac} | LTV: \${ltv} | Ratio: {ratio}x")
`,
        },
      ],
      checks: [
        {
          id: "chk-biz-ltv",
          label: "Computes CAC=50.0, LTV=320.0, Ratio=6.4",
          type: "py_assert",
          pythonTest: `assert unit_economics(5000, 100, 20, 0.80, 0.05) == (50.0, 320.0, 6.4)`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "biz-margin",
      slug: "pricing-margin-simulator",
      moduleId: "biz-mod-1",
      moduleTitle: "Module 1: Unit Economics & Pricing Margin",
      level: "beginner",
      title: "Pricing Gross Margin & Break-Even Customers",
      summary: "Simulate per-customer contribution profit and compute break-even subscribers.",
      estimatedMinutes: 12,
      runtimeType: "python",
      objectives: ["Compute break-even customers using `math.ceil(fixed_costs / (price - variable_cost))`."],
      explanationBlocks: [
        {
          heading: "Why contribution margin determines break-even speed",
          paragraphs: [
            "Every paying customer covers their own AI/hosting variable cost first; whatever remains (`price - variable_cost`) pays down fixed team/infra overhead.",
          ],
        },
      ],
      commonMistakes: ["Forgetting `math.ceil`—you cannot sign up 41.2 whole customers!"],
      challengePrompt:
        "Adjust the Monthly Subscription Price slider so your business reaches break-even at <= 200 paying customers ($3,000 fixed / $4 variable cost).",
      hints: ["Slide Monthly Price to $19 or higher ($15 contribution margin -> <= 200 customers)."],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `import math

def break_even_customers(fixed_monthly_cost: float, price: float, variable_cost: float) -> int:
    # TODO: compute break-even customer count rounded up with math.ceil
    return 0

needed = break_even_customers(fixed_monthly_cost=3000, price=19, variable_cost=4)
print("Break-even customers:", needed)
`,
        },
      ],
      checks: [
        {
          id: "chk-biz-be",
          label: "Returns 200 customers for \$3000 fixed / (\$19 - \$4)",
          type: "py_assert",
          pythonTest: `assert break_even_customers(3000, 19, 4) == 200 and break_even_customers(100, 15, 5) == 10 and break_even_customers(101, 15, 5) == 11`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "biz-runway",
      slug: "burn-rate-and-runway",
      moduleId: "biz-mod-2",
      moduleTitle: "Module 2: Runway Forecasting & Cohort Retention",
      level: "intermediate",
      title: "Net Burn Rate & Startup Runway Forecast",
      summary: "Calculate monthly net burn (`expenses - revenue`) and remaining cash runway months.",
      estimatedMinutes: 12,
      runtimeType: "python",
      objectives: ["Distinguish gross burn from net burn and compute runway cleanly."],
      explanationBlocks: [
        {
          heading: "Cash runway keeps strategic options open",
          paragraphs: [
            "If monthly revenue already covers monthly expenses (`net_burn <= 0`), a startup is default-alive with indefinite runway.",
          ],
        },
      ],
      commonMistakes: ["Dividing cash by gross expenses instead of net burn when revenue exists."],
      challengePrompt:
        "Increase Monthly Revenue or trim Monthly Expenses until startup cash runway reaches >= 12 months (or turns profitable).",
      hints: ["Adjust Revenue/Expenses so Net Burn is <= $15k/mo ($180k cash / $15k = 12 months)."],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def runway_months(cash_balance: float, monthly_revenue: float, monthly_expenses: float):
    # TODO: return None if profitable, else round(cash_balance / net_burn, 1)
    return 0.0

print("Runway:", runway_months(180000, 12000, 27000), "months")
`,
        },
      ],
      checks: [
        {
          id: "chk-biz-runway",
          label: "Returns 12.0 months net runway and None when cash-flow positive",
          type: "py_assert",
          pythonTest: `assert runway_months(180000, 12000, 27000) == 12.0 and runway_months(100000, 30000, 20000) is None`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "biz-cohort",
      slug: "cohort-retention-forecast",
      moduleId: "biz-mod-2",
      moduleTitle: "Module 2: Runway Forecasting & Cohort Retention",
      level: "intermediate",
      title: "Compound Monthly Cohort Retention Model",
      summary: "Project active users remaining from a 1,000-user signup cohort after `n` months.",
      estimatedMinutes: 12,
      runtimeType: "python",
      objectives: ["Simulate exponential retention `(1 - monthly_churn) ** months`."],
      explanationBlocks: [
        {
          heading: "Small churn improvements compound dramatically",
          paragraphs: [
            "Cutting monthly churn from 8% to 3% more than doubles how many customers stay active 12 months later.",
          ],
        },
      ],
      commonMistakes: ["Subtracting `churn * months` linearly instead of compounding exponentially."],
      challengePrompt:
        "Lower the Monthly Churn Rate slider to <= 5% so at least half (>= 500 users) of a 1,000-user cohort remains after 12 months.",
      hints: ["Slide Monthly Churn Rate down to 5% or lower and click Check Step ▶."],
      starterFiles: [
        {
          path: "main.py",
          language: "python",
          content: `def project_cohort(initial_users: int, monthly_churn: float, months: int) -> int:
    # TODO: compound retention across months
    return 0

print("After 6 months (5% churn):", project_cohort(1000, 0.05, 6))
print("After 12 months (5% churn):", project_cohort(1000, 0.05, 12))
`,
        },
      ],
      checks: [
        {
          id: "chk-biz-cohort",
          label: "Compounds retention accurately (1000 * 0.95^12 == 540)",
          type: "py_assert",
          pythonTest: `assert project_cohort(1000, 0.05, 12) == 540 and project_cohort(1000, 0.10, 1) == 900`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
  ],
  faqs: [],
  updatedAt: "2026-12-03",
};
