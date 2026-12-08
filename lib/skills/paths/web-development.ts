import type { SkillPath } from "../types";

export const WEB_DEVELOPMENT_PATH: SkillPath = {
  id: "web-development",
  slug: "web-development",
  categoryId: "programming",
  title: "Web Development Foundations: HTML, CSS & JavaScript",
  subtitle:
    "Build real responsive web pages and interactive browser apps from scratch with live preview and Socratic AI guidance.",
  description:
    "Master how modern websites work from first principles. Write semantic HTML5 markup, style responsive layouts with CSS Flexbox and Grid, and add real browser interactivity with JavaScript—testing every line inside a live sandbox.",
  level: "Beginner to Intermediate",
  estimatedHours: 8,
  runtimeType: "web",
  isLive: true,
  objectives: [
    "Structure accessible, SEO-friendly web pages using semantic HTML5 elements.",
    "Design clean, responsive interfaces with CSS custom properties, Flexbox, and Grid.",
    "Manipulate the DOM, respond to user events, and manage state in JavaScript.",
    "Build and export an interactive multi-file web project to your workspace.",
  ],
  prerequisites: [
    "No prior coding experience required—just curiosity and a browser.",
  ],
  modules: [
    {
      id: "web-mod-1",
      title: "Module 1: Semantic HTML5 & Document Structure",
      level: "beginner",
      description:
        "Understand how browsers parse HTML into the DOM and why semantic structure powers accessibility and search engines.",
      lessonSlugs: [
        "html-document-structure",
        "links-images-and-lists",
        "forms-and-accessibility",
      ],
    },
    {
      id: "web-mod-2",
      title: "Module 2: Modern CSS, Box Model & Flexbox",
      level: "beginner",
      description:
        "Control spacing, typography, color contrast, and responsive multi-column layouts without fragile hacks.",
      lessonSlugs: [
        "css-box-model-and-typography",
        "flexbox-layout-system",
        "responsive-cards-and-grid",
      ],
    },
    {
      id: "web-mod-3",
      title: "Module 3: JavaScript DOM, Events & Capstone",
      level: "intermediate",
      description:
        "Bring static pages to life using variables, functions, event listeners, and persistent state.",
      lessonSlugs: [
        "javascript-dom-and-selectors",
        "events-and-interactive-state",
        "capstone-interactive-habit-tracker",
      ],
    },
  ],
  lessons: [
    {
      id: "web-html-structure",
      slug: "html-document-structure",
      moduleId: "web-mod-1",
      moduleTitle: "Module 1: Semantic HTML5 & Document Structure",
      level: "beginner",
      title: "HTML Document Structure & Semantic Landmarks",
      summary:
        "Learn how browsers read HTML elements and why tags like header, main, section, and h1 matter for both users and search engines.",
      estimatedMinutes: 15,
      runtimeType: "web",
      objectives: [
        "Distinguish semantic landmark elements (<header>, <main>, <section>, <footer>) from generic <div> containers.",
        "Build a clean heading hierarchy starting with a single descriptive <h1>.",
        "Author valid, readable HTML markup that renders immediately in live preview.",
      ],
      conceptCheck: {
        question: "Why should a page use `<main>` and `<h1>` instead of styling `<div>` tags to look big?",
        options: [
          "Browsers refuse to render `<div>` tags",
          "Semantic elements communicate page structure to screen readers and search engines",
          "`<h1>` automatically centers text on all devices",
          "`<main>` makes CSS Grid unnecessary",
        ],
        correctIndex: 1,
        explanation: "Semantic HTML builds an accessible document tree for assistive technology and search crawlers, while CSS controls visual appearance.",
      },
      explanationBlocks: [
        {
          heading: "Why HTML uses semantic tags instead of plain boxes",
          paragraphs: [
            "Every webpage begins as an HTML (HyperText Markup Language) document. When a browser loads your HTML, it turns each tag into a tree of objects called the Document Object Model (DOM). While a generic <div> tag creates a container with no inherent meaning, semantic tags such as <header>, <main>, <article>, and <footer> tell screen readers, browsers, and search engines exactly what role each region plays.",
            "Using one clear <h1> per page establishes the primary topic, followed by <h2> and <h3> subheadings in logical order. Never pick heading levels just for font size—use CSS for visual styling and HTML for document meaning.",
          ],
          codeExample: {
            language: "html",
            title: "Semantic page skeleton",
            code: `<header>
  <h1>Ocean Conservation Hub</h1>
  <p>Tracking coral reef restoration worldwide.</p>
</header>
<main>
  <section>
    <h2>Current Projects</h2>
    <p>Explore active marine biology fieldwork.</p>
  </section>
</main>`,
          },
          tip: "Screen reader users often jump directly between <main>, <header>, and headings. Clean semantics make your site accessible on day one.",
        },
      ],
      commonMistakes: [
        "Using multiple <h1> elements on a small landing card instead of nesting <h2> subheadings.",
        "Forgetting to close a nested tag like </main> or </section>, causing layout bleed.",
      ],
      challengePrompt:
        "Create a personal profile card inside <main> that includes a single <h1> with your name or alias, a <p> bio sentence, and a <section> containing an <h2> titled 'Core Focus' plus a short paragraph.",
      hints: [
        "Start by wrapping the main content inside <main>...</main>.",
        "Place your <h1> directly inside <main> or <header>, then add <section><h2>Core Focus</h2><p>...</p></section>.",
      ],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Profile Card</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="card">
    <!-- TODO: Add an <h1>, a bio <p>, and a <section> with an <h2> titled "Core Focus" -->
    <p class="eyebrow">Builder Profile</p>
  </main>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body {
  font-family: system-ui, sans-serif;
  background: #0f172a;
  color: #f8fafc;
  margin: 0;
  padding: 32px;
}
.card {
  max-width: 560px;
  margin: 0 auto;
  padding: 24px;
  border-radius: 14px;
  background: #1e293b;
  border: 1px solid rgba(255, 255, 255, 0.12);
}
.eyebrow {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #60a5fa;
}`,
        },
      ],
      checks: [
        { id: "chk-main", label: "Contains a <main> landmark element", type: "web_dom_text", selector: "main" },
        { id: "chk-h1", label: "Includes a non-empty <h1> heading", type: "web_dom_text", selector: "h1", pattern: ".+" },
        { id: "chk-sec-h2", label: "Includes a <section> with <h2> 'Core Focus'", type: "web_dom_text", selector: "section h2", pattern: "Core Focus" },
      ],
      faqs: [
        {
          q: "Can a webpage have more than one <section>?",
          a: "Yes. Use <section> for thematic groupings inside <main>, each ideally beginning with its own heading (<h2> or <h3>).",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "web-links-lists",
      slug: "links-images-and-lists",
      moduleId: "web-mod-1",
      moduleTitle: "Module 1: Semantic HTML5 & Document Structure",
      level: "beginner",
      title: "Links, Lists & Accessible Attributes",
      summary:
        "Connect pages with anchor links, structure grouped items with lists, and write meaningful alt descriptions.",
      estimatedMinutes: 15,
      runtimeType: "web",
      objectives: [
        "Build ordered (<ol>) and unordered (<ul>) lists with <li> items.",
        "Create safe external links using href, target='_blank', and rel='noopener noreferrer'.",
        "Use descriptive link text instead of vague labels like 'click here'.",
      ],
      conceptCheck: {
        question: "When opening an external URL with `target=\"_blank\"`, why add `rel=\"noopener noreferrer\"`?",
        options: [
          "It makes the link load faster",
          "It prevents the opened tab from accessing `window.opener` on your page",
          "It turns the link into a download button",
          "HTML requires it for HTTPS links",
        ],
        correctIndex: 1,
        explanation: "`noopener` blocks reverse tab-nabbing by severing `window.opener` access between your app and external third-party pages.",
      },
      explanationBlocks: [
        {
          heading: "Connecting information on the web",
          paragraphs: [
            "Hyperlinks (<a>) are what make the web interconnected. Every link uses an href attribute pointing to a destination URL or in-page anchor (#section-id). When linking to external sites in a new tab, pairing target='_blank' with rel='noopener noreferrer' protects your page from tab-nabbing security risks.",
            "Whenever you display navigation items, steps, or feature bullets, wrap them in <ul> (unordered) or <ol> (ordered) lists so assistive technology announces the exact item count.",
          ],
          codeExample: {
            language: "html",
            title: "Accessible resource list",
            code: `<ul class="resources">
  <li><a href="https://developer.mozilla.org" target="_blank" rel="noopener noreferrer">MDN Web Docs</a></li>
  <li><a href="#summary">Jump to Summary</a></li>
</ul>`,
          },
        },
      ],
      commonMistakes: [
        "Putting <div> elements directly inside <ul> instead of <li>.",
        "Leaving href empty or omitting rel='noopener noreferrer' on external new-tab links.",
      ],
      challengePrompt:
        "Build a 'Learning Resources' list using <ul> with at least 3 <li> items, and include at least 2 descriptive <a> links with valid https:// URLs.",
      hints: [
        "Wrap your items in <ul>...</ul>, with each item inside <li>...</li>.",
        "Put <a href=\"https://...\">Resource Name</a> inside the <li> elements.",
      ],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Resource Directory</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="wrap">
    <h1>Learning Resources</h1>
    <!-- TODO: Add a <ul> with at least 3 <li> items and 2 https:// links -->
  </main>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body { font-family: system-ui, sans-serif; background: #0b1120; color: #e2e8f0; padding: 28px; }
.wrap { max-width: 560px; margin: 0 auto; }
a { color: #60a5fa; text-decoration: none; }
a:hover { text-decoration: underline; }
li { margin: 10px 0; }`,
        },
      ],
      checks: [
        { id: "chk-ul", label: "Includes a <ul> list with at least 3 <li> items", type: "web_js_eval", expression: "document.querySelectorAll('ul li').length >= 3" },
        { id: "chk-links", label: "Contains at least 2 external https:// links", type: "web_js_eval", expression: "Array.from(document.querySelectorAll('a')).filter(a => (a.getAttribute('href') || '').startsWith('https://')).length >= 2" },
      ],
      faqs: [
        {
          q: "When should I use <ol> vs <ul>?",
          a: "Use <ol> when sequence matters (like recipe steps or rankings) and <ul> when order is interchangeable (like navigation links or features).",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "web-forms-accessibility",
      slug: "forms-and-accessibility",
      moduleId: "web-mod-1",
      moduleTitle: "Module 1: Semantic HTML5 & Document Structure",
      level: "beginner",
      title: "Accessible Forms, Labels & Native Validation",
      summary:
        "Design interactive forms using explicit <label> bindings, semantic input types, and browser-native validation.",
      estimatedMinutes: 18,
      runtimeType: "web",
      objectives: [
        "Bind every <input> to a <label for='...'> for accessibility and larger click targets.",
        "Use native HTML5 types (email, text) and required attributes before writing JavaScript.",
      ],
      explanationBlocks: [
        {
          heading: "Why placeholders cannot replace <label>",
          paragraphs: [
            "A common beginner mistake is omitting <label> and relying solely on placeholder text. Placeholders disappear as soon as the user types, hurting short-term memory and breaking screen-reader announcements.",
            "Always connect a <label for='email'> to <input id='email' type='email' required>. Clicking the label focuses the input automatically, and the browser validates email formatting for free.",
          ],
          codeExample: {
            language: "html",
            title: "Properly labeled form field",
            code: `<form>
  <label for="email">Email Address</label>
  <input id="email" name="email" type="email" required placeholder="alex@example.com" />
  <button type="submit">Join Waitlist</button>
</form>`,
          },
        },
      ],
      commonMistakes: [
        "Using <label for='x'> when the input's id is missing or spelled differently.",
        "Creating clickable <div> elements instead of <button type='submit'>.",
      ],
      challengePrompt:
        "Complete the newsletter signup form inside <form>: add a <label for='email'> paired with <input id='email' type='email' required>, a <label for='name'> paired with <input id='name' type='text' required>, and a submit <button>.",
      hints: [
        "Ensure the label's `for` attribute matches the input's `id` attribute verbatim.",
        "Add `required` on both inputs and set button type=\"submit\".",
      ],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Signup Form</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="panel">
    <h1>Weekly Builder Digest</h1>
    <form id="signupForm">
      <!-- TODO: Add labeled name and email inputs + submit button -->
    </form>
  </main>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body { font-family: system-ui, sans-serif; background: #090d16; color: #f1f5f9; padding: 32px; }
.panel { max-width: 440px; margin: 0 auto; padding: 24px; border-radius: 12px; background: #111827; border: 1px solid #1f2937; }
form { display: grid; gap: 12px; }
label { font-size: 13px; font-weight: 600; color: #cbd5e1; }
input { padding: 10px 12px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: #fff; }
button { padding: 11px 16px; border-radius: 8px; border: 0; background: #3b82f6; color: #fff; font-weight: 600; cursor: pointer; }`,
        },
      ],
      checks: [
        { id: "chk-name-label", label: "Label 'for=name' matches input '#name'", type: "web_js_eval", expression: "Boolean(document.querySelector('label[for=\"name\"]') && document.querySelector('input#name[required]'))" },
        { id: "chk-email-label", label: "Label 'for=email' matches required email input '#email'", type: "web_js_eval", expression: "Boolean(document.querySelector('label[for=\"email\"]') && document.querySelector('input#email[type=\"email\"][required]'))" },
        { id: "chk-btn", label: "Includes a submit <button>", type: "web_js_eval", expression: "Boolean(document.querySelector('form button[type=\"submit\"], form button:not([type])'))" },
      ],
      faqs: [
        {
          q: "Why use type='submit' on the form button?",
          a: "Explicit type='submit' lets pressing Enter inside any text input submit the form naturally and triggers HTML5 constraint validation.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "web-box-model",
      slug: "css-box-model-and-typography",
      moduleId: "web-mod-2",
      moduleTitle: "Module 2: Modern CSS, Box Model & Flexbox",
      level: "beginner",
      title: "The CSS Box Model, Spacing & Typography",
      summary:
        "Master padding, borders, margins, box-sizing: border-box, and readable typographic rhythm.",
      estimatedMinutes: 16,
      runtimeType: "web",
      objectives: [
        "Explain the four layers of the CSS Box Model: content, padding, border, and margin.",
        "Prevent unexpected element overflow with box-sizing: border-box.",
        "Style readable body copy using line-height and max-width constraints.",
      ],
      explanationBlocks: [
        {
          heading: "Why box-sizing: border-box changes everything",
          paragraphs: [
            "Every HTML element is a rectangular box. By default (`content-box`), adding `padding: 24px` to a `width: 300px` card actually makes it 348px wide, causing frustrating layout overflow.",
            "Setting `box-sizing: border-box` tells the browser to include padding and border *inside* the declared width. Pair that with `line-height: 1.6` for paragraphs so text breathes comfortably.",
          ],
          codeExample: {
            language: "css",
            title: "Predictable card sizing",
            code: `* { box-sizing: border-box; }
.article-card {
  max-width: 60ch;
  padding: 24px;
  border: 1px solid #334155;
  border-radius: 12px;
  margin: 24px auto;
}`,
          },
        },
      ],
      commonMistakes: [
        "Confusing internal spacing (padding) with external spacing between elements (margin).",
        "Setting fixed pixel widths instead of max-width, which breaks mobile screens.",
      ],
      challengePrompt:
        "Update `styles.css` so `.feature-box` uses `box-sizing: border-box`, at least `20px` of `padding`, a visible `border-radius`, and `.copy` has `line-height` >= `1.5`.",
      hints: [
        "Add `box-sizing: border-box;` and `padding: 24px;` inside `.feature-box`.",
        "Set `line-height: 1.65;` on `.copy`.",
      ],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>CSS Box Model</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main>
    <article class="feature-box">
      <h1>Design With Rhythm</h1>
      <p class="copy">Generous padding and calm line-height transform cramped boxes into clear, trustworthy interfaces.</p>
    </article>
  </main>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body {
  font-family: system-ui, sans-serif;
  background: #0a0a0a;
  color: #f8fafc;
  padding: 24px;
}
.feature-box {
  max-width: 520px;
  margin: 0 auto;
  background: #171717;
  border: 1px solid rgba(255,255,255,0.14);
  /* TODO: add box-sizing, padding >= 20px, and border-radius */
}
.copy {
  color: #cbd5e1;
  /* TODO: add comfortable line-height >= 1.5 */
}`,
        },
      ],
      checks: [
        { id: "chk-box", label: ".feature-box uses box-sizing: border-box", type: "web_js_eval", expression: "getComputedStyle(document.querySelector('.feature-box')).boxSizing === 'border-box'" },
        { id: "chk-pad", label: ".feature-box has padding >= 20px", type: "web_js_eval", expression: "parseFloat(getComputedStyle(document.querySelector('.feature-box')).paddingTop) >= 20" },
        { id: "chk-lh", label: ".copy has readable line-height", type: "web_js_eval", expression: "parseFloat(getComputedStyle(document.querySelector('.copy')).lineHeight) / parseFloat(getComputedStyle(document.querySelector('.copy')).fontSize) >= 1.45" },
      ],
      faqs: [
        {
          q: "Should I use `em`, `rem`, or unitless numbers for line-height?",
          a: "Unitless numbers like `1.6` are best because child elements inherit the multiplier relative to their own font size rather than a fixed pixel value.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "web-flexbox-layout",
      slug: "flexbox-layout-system",
      moduleId: "web-mod-2",
      moduleTitle: "Module 2: Modern CSS, Box Model & Flexbox",
      level: "beginner",
      title: "Flexbox Alignment & Navigation Bars",
      summary:
        "Align items horizontally and vertically with display: flex, justify-content, align-items, and gap.",
      estimatedMinutes: 18,
      runtimeType: "web",
      objectives: [
        "Turn any container into a flexible row or column with display: flex.",
        "Space elements cleanly using justify-content: space-between and gap.",
      ],
      explanationBlocks: [
        {
          heading: "Mastering the main axis and cross axis",
          paragraphs: [
            "Flexbox solves one-dimensional layouts—like navbars, button groups, and card headers—in three lines of CSS. Setting `display: flex` arranges direct children along the main axis (row by default).",
            "Use `justify-content` to align items along the main axis (`space-between`, `center`, `flex-end`) and `align-items: center` to vertically center items along the cross axis.",
          ],
          codeExample: {
            language: "css",
            title: "Clean navbar layout",
            code: `.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}`,
          },
        },
      ],
      commonMistakes: [
        "Applying flex properties (`justify-content`) on the child item instead of the parent container.",
        "Using left/right margins on every item instead of `gap`.",
      ],
      challengePrompt:
        "Make `.navbar` a horizontal Flexbox bar with `align-items: center` and `justify-content: space-between`, and make `.nav-links` a Flexbox row with `gap` >= `12px`.",
      hints: [
        "Add `display: flex; align-items: center; justify-content: space-between;` to `.navbar`.",
        "Add `display: flex; gap: 16px;` to `.nav-links`.",
      ],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Flexbox Navbar</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="navbar">
    <span class="brand">AlliedUI</span>
    <nav class="nav-links">
      <a href="#features">Features</a>
      <a href="#docs">Docs</a>
      <a href="#pricing">Pricing</a>
    </nav>
  </header>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body { margin: 0; font-family: system-ui, sans-serif; background: #050816; color: #fff; padding: 20px; }
.navbar {
  padding: 14px 20px;
  border-radius: 12px;
  background: #111827;
  border: 1px solid #1f2937;
  /* TODO: display flex, align-items center, justify-content space-between */
}
.brand { font-weight: 700; color: #60a5fa; }
.nav-links a { color: #e2e8f0; text-decoration: none; font-size: 14px; }
.nav-links {
  /* TODO: display flex and gap >= 12px */
}`,
        },
      ],
      checks: [
        { id: "chk-nav-flex", label: ".navbar uses display: flex and space-between", type: "web_js_eval", expression: "const s = getComputedStyle(document.querySelector('.navbar')); s.display === 'flex' && s.justifyContent === 'space-between' && s.alignItems === 'center'" },
        { id: "chk-links-gap", label: ".nav-links uses flex with gap >= 12px", type: "web_js_eval", expression: "const s = getComputedStyle(document.querySelector('.nav-links')); s.display === 'flex' && parseFloat(s.gap || s.columnGap || '0') >= 12" },
      ],
      faqs: [
        {
          q: "When should I use Flexbox vs CSS Grid?",
          a: "Use Flexbox for single-row or single-column flows (navbars, toolbars) and CSS Grid for two-dimensional multi-column card grids.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "web-responsive-grid",
      slug: "responsive-cards-and-grid",
      moduleId: "web-mod-2",
      moduleTitle: "Module 2: Modern CSS, Box Model & Flexbox",
      level: "intermediate",
      title: "Responsive CSS Grid Without Media-Query Bloat",
      summary:
        "Build fluid multi-column card grids using repeat(auto-fit, minmax(...)) that adapt cleanly from mobile to desktop.",
      estimatedMinutes: 18,
      runtimeType: "web",
      objectives: [
        "Create responsive grids using `display: grid` and `grid-template-columns`.",
        "Use `minmax()` and `auto-fit` so cards wrap automatically on narrow screens.",
      ],
      explanationBlocks: [
        {
          heading: "Intrinsic responsive grids in one declaration",
          paragraphs: [
            "CSS Grid excels at two-dimensional layouts. With `grid-template-columns: repeat(auto-fit, minmax(220px, 1fr))`, the browser automatically calculates how many 220px-minimum columns fit in the viewport and stretches them evenly.",
          ],
          codeExample: {
            language: "css",
            title: "Fluid card grid",
            code: `.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 16px;
}`,
          },
        },
      ],
      commonMistakes: [
        "Using fixed `repeat(3, 300px)` columns that overflow horizontally on phones.",
      ],
      challengePrompt:
        "Style `.skills-grid` with `display: grid`, `gap` >= `16px`, and responsive `grid-template-columns` using `repeat(auto-fit, minmax(200px, 1fr))` (or similar responsive columns).",
      hints: [
        "Set `display: grid;` and `gap: 16px;` on `.skills-grid`.",
        "Add `grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));`.",
      ],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Responsive Grid</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="skills-grid">
    <article class="tile"><h2>HTML5</h2><p>Semantic structure</p></article>
    <article class="tile"><h2>CSS Grid</h2><p>Fluid 2D layouts</p></article>
    <article class="tile"><h2>JavaScript</h2><p>Interactive logic</p></article>
  </main>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body { font-family: system-ui, sans-serif; background: #09090b; color: #fafafa; padding: 24px; }
.skills-grid {
  max-width: 900px;
  margin: 0 auto;
  /* TODO: display grid, responsive columns, gap >= 16px */
}
.tile {
  padding: 20px;
  border-radius: 12px;
  background: #18181b;
  border: 1px solid #27272a;
}`,
        },
      ],
      checks: [
        { id: "chk-grid", label: ".skills-grid uses display: grid with gap >= 16px", type: "web_js_eval", expression: "const s = getComputedStyle(document.querySelector('.skills-grid')); s.display === 'grid' && parseFloat(s.gap || s.rowGap || '0') >= 16" },
        { id: "chk-cols", label: "Defines grid-template-columns", type: "web_js_eval", expression: "getComputedStyle(document.querySelector('.skills-grid')).gridTemplateColumns !== 'none'" },
      ],
      faqs: [
        {
          q: "What is the difference between auto-fit and auto-fill?",
          a: "`auto-fit` collapses empty tracks so existing items stretch to fill the row; `auto-fill` preserves empty column tracks.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "web-js-dom",
      slug: "javascript-dom-and-selectors",
      moduleId: "web-mod-3",
      moduleTitle: "Module 3: JavaScript DOM, Events & Capstone",
      level: "intermediate",
      title: "Selecting & Updating the DOM With JavaScript",
      summary:
        "Use document.querySelector and textContent safely to update page content dynamically without XSS risks.",
      estimatedMinutes: 18,
      runtimeType: "web",
      objectives: [
        "Query DOM elements cleanly using `document.querySelector`.",
        "Update text safely using `textContent` rather than raw `innerHTML`.",
        "Inspect runtime values with `console.log()`.",
      ],
      explanationBlocks: [
        {
          heading: "Why textContent beats innerHTML for dynamic data",
          paragraphs: [
            "JavaScript interacts with your HTML page through the `document` object. Calling `document.querySelector('#greeting')` returns a reference to that element so your script can read or modify it.",
            "Always use `element.textContent = value` when inserting text from variables or users. Unlike `innerHTML`, `textContent` treats the string purely as plain text, preventing Cross-Site Scripting (XSS) bugs.",
          ],
          codeExample: {
            language: "javascript",
            title: "Safe DOM text update",
            code: `const badge = document.querySelector("#statusBadge");
badge.textContent = "System Online";
console.log("Updated badge:", badge.textContent);`,
          },
        },
      ],
      commonMistakes: [
        "Forgetting `#` for IDs (`querySelector('status')` instead of `querySelector('#status')`).",
        "Mutating `innerHTML` with untrusted strings.",
      ],
      challengePrompt:
        "In `app.js`, select `#statusText` using `document.querySelector`, set its `textContent` to `'Ready to Build'`, and log `'DOM initialized'` with `console.log`.",
      hints: [
        "Use `const el = document.querySelector('#statusText');`.",
        "Set `el.textContent = 'Ready to Build';` and call `console.log('DOM initialized');`.",
      ],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>DOM Practice</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="box">
    <h1>Workspace Status</h1>
    <p id="statusText">Loading...</p>
  </main>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; padding: 32px; }
.box { max-width: 440px; margin: 0 auto; padding: 24px; border-radius: 12px; background: #1e293b; }
#statusText { color: #34d399; font-weight: 600; }`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `// TODO: Select #statusText, set textContent to "Ready to Build", and log "DOM initialized"
`,
        },
      ],
      checks: [
        { id: "chk-text", label: "#statusText updates to 'Ready to Build'", type: "web_dom_text", selector: "#statusText", pattern: "Ready to Build" },
        { id: "chk-log", label: "Console logs 'DOM initialized'", type: "web_console", pattern: "DOM initialized" },
      ],
      faqs: [
        {
          q: "Where should <script src='./app.js'></script> go?",
          a: "Place it right before </body> (or use `defer` in <head>) so the HTML elements already exist when the script runs.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "web-js-events",
      slug: "events-and-interactive-state",
      moduleId: "web-mod-3",
      moduleTitle: "Module 3: JavaScript DOM, Events & Capstone",
      level: "intermediate",
      title: "Event Listeners & Interactive UI State",
      summary:
        "Respond to user clicks using addEventListener and keep JavaScript state synchronized with the DOM.",
      estimatedMinutes: 20,
      runtimeType: "web",
      objectives: [
        "Attach click handlers with `addEventListener('click', ...)`.",
        "Update a numeric state variable and re-render the UI cleanly.",
      ],
      explanationBlocks: [
        {
          heading: "State drives the interface",
          paragraphs: [
            "Interactive applications follow a simple loop: store **state** in JavaScript variables (like `let count = 0`), listen for **events** (`click`, `input`, `submit`), update state, and render the updated value back to the DOM.",
          ],
          codeExample: {
            language: "javascript",
            title: "Click counter pattern",
            code: `let count = 0;
const valueEl = document.querySelector("#countValue");
document.querySelector("#incBtn").addEventListener("click", () => {
  count += 1;
  valueEl.textContent = String(count);
});`,
          },
        },
      ],
      commonMistakes: [
        "Passing `fn()` with parentheses to `addEventListener` instead of a function reference `fn`.",
        "Reading numbers directly from text without keeping a clean JS state variable.",
      ],
      challengePrompt:
        "Wire `#incBtn` and `#resetBtn` in `app.js` so clicking `#incBtn` increments `#countValue` by 1 each click, and clicking `#resetBtn` resets `#countValue` to `'0'`.",
      hints: [
        "Keep `let count = 0;` at the top of `app.js` and write a helper `render()` that sets `valueEl.textContent = String(count)`.",
        "Attach `addEventListener('click', ...)` to both `#incBtn` and `#resetBtn`.",
      ],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Interactive Counter</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="card">
    <h1>Focus Sessions</h1>
    <p class="num" id="countValue">0</p>
    <div class="row">
      <button id="incBtn" type="button">+1 Session</button>
      <button id="resetBtn" type="button" class="ghost">Reset</button>
    </div>
  </main>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body { font-family: system-ui, sans-serif; background: #090d16; color: #fff; padding: 32px; }
.card { max-width: 360px; margin: 0 auto; padding: 24px; border-radius: 14px; background: #111827; text-align: center; }
.num { font-size: 48px; font-weight: 800; margin: 12px 0; color: #60a5fa; }
.row { display: flex; gap: 10px; justify-content: center; }
button { padding: 10px 16px; border-radius: 8px; border: 0; background: #3b82f6; color: #fff; font-weight: 600; cursor: pointer; }
button.ghost { background: #1f2937; }`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `let count = 0;
const valueEl = document.querySelector("#countValue");
const incBtn = document.querySelector("#incBtn");
const resetBtn = document.querySelector("#resetBtn");

// TODO: Add click event listeners for incBtn and resetBtn
`,
        },
      ],
      checks: [
        {
          id: "chk-inc",
          label: "Clicking #incBtn increments #countValue",
          type: "web_js_eval",
          expression: "(() => { const b = document.querySelector('#incBtn'); const v = document.querySelector('#countValue'); if(!b||!v) return false; const before = Number(v.textContent); b.click(); const after = Number(v.textContent); return after === before + 1; })()",
        },
        {
          id: "chk-reset",
          label: "Clicking #resetBtn resets #countValue to 0",
          type: "web_js_eval",
          expression: "(() => { const r = document.querySelector('#resetBtn'); const v = document.querySelector('#countValue'); if(!r||!v) return false; r.click(); return v.textContent.trim() === '0'; })()",
        },
      ],
      faqs: [
        {
          q: "Why store state in JS instead of reading from the DOM every time?",
          a: "Separating data state from visual DOM presentation keeps complex apps predictable and easy to debug or persist.",
        },
      ],
      updatedAt: "2026-12-03",
    },
    {
      id: "web-capstone-tracker",
      slug: "capstone-interactive-habit-tracker",
      moduleId: "web-mod-3",
      moduleTitle: "Module 3: JavaScript DOM, Events & Capstone",
      level: "intermediate",
      title: "Capstone Project: Interactive Skill Task List",
      summary:
        "Combine HTML forms, CSS Flexbox, and JavaScript DOM creation to build a working interactive task list app.",
      estimatedMinutes: 25,
      runtimeType: "web",
      objectives: [
        "Create new DOM elements dynamically with `document.createElement`.",
        "Prevent default page reload inside form `submit` handlers (`event.preventDefault()`).",
        "Toggle task completion state cleanly.",
      ],
      explanationBlocks: [
        {
          heading: "Putting HTML, CSS, and JS together",
          paragraphs: [
            "Real web apps combine semantic forms, clean Flexbox styling, and safe DOM creation. Inside a form `submit` event, always call `event.preventDefault()` first so the browser doesn't reload the iframe.",
            "Then trim the input value, ignore empty strings, create an `<li>` with `document.createElement('li')`, set `li.textContent`, and append it to the `<ul>`.",
          ],
          codeExample: {
            language: "javascript",
            title: "Safe form submission",
            code: `form.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  const li = document.createElement("li");
  li.textContent = title;
  list.appendChild(li);
  input.value = "";
});`,
          },
        },
      ],
      commonMistakes: [
        "Forgetting `e.preventDefault()`, causing the preview to reload on submit.",
        "Allowing blank whitespace tasks to be added.",
      ],
      challengePrompt:
        "Complete `app.js` so submitting `#taskForm` prevents reload, reads `#taskInput`, appends a new `<li>` into `#taskList`, and clears `#taskInput`.",
      hints: [
        "Attach a `'submit'` listener to `#taskForm` and call `e.preventDefault()`.",
        "Create `const li = document.createElement('li')`, set `li.textContent = text`, and append it to `#taskList`.",
      ],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Skill Task List</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="app">
    <h1>Daily Build Checklist</h1>
    <form id="taskForm" class="row">
      <label for="taskInput" class="sr-only">New task</label>
      <input id="taskInput" type="text" placeholder="Add a coding task..." required />
      <button type="submit">Add</button>
    </form>
    <ul id="taskList"></ul>
  </main>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body { font-family: system-ui, sans-serif; background: #090d16; color: #f8fafc; padding: 28px; }
.app { max-width: 480px; margin: 0 auto; padding: 24px; border-radius: 14px; background: #111827; border: 1px solid #1f2937; }
.row { display: flex; gap: 8px; margin: 16px 0; }
input { flex: 1; padding: 10px 12px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: #fff; }
button { padding: 10px 16px; border-radius: 8px; border: 0; background: #3b82f6; color: #fff; font-weight: 600; cursor: pointer; }
#taskList { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
#taskList li { padding: 10px 12px; border-radius: 8px; background: #1e293b; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `const form = document.querySelector("#taskForm");
const input = document.querySelector("#taskInput");
const list = document.querySelector("#taskList");

// TODO: Handle form submit, prevent default, append <li> to #taskList, clear input
`,
        },
      ],
      checks: [
        {
          id: "chk-add-task",
          label: "Submitting #taskForm appends a new <li> to #taskList and clears #taskInput",
          type: "web_js_eval",
          expression: "(() => { const f=document.querySelector('#taskForm'), i=document.querySelector('#taskInput'), l=document.querySelector('#taskList'); if(!f||!i||!l) return false; const before=l.querySelectorAll('li').length; i.value='Ship MVP'; f.dispatchEvent(new Event('submit', {cancelable:true, bubbles:true})); const after=l.querySelectorAll('li').length; return after === before + 1 && l.lastElementChild?.textContent?.includes('Ship MVP') && i.value === ''; })()",
        },
      ],
      faqs: [
        {
          q: "Can I save this project and continue expanding it later?",
          a: "Yes! Sign in and click Save to Workspace to store your multi-file web project in your Learning Allied account.",
        },
      ],
      updatedAt: "2026-12-03",
    },
  ],
  faqs: [
    {
      q: "Do I need to install VS Code or Node.js to start this Web Development path?",
      a: "No. Everything—code editor, live multi-file preview, console, and automated checks—runs directly inside your browser on Learning Allied.",
    },
    {
      q: "How does the AI Mentor help without spoiling the answer?",
      a: "The AI Mentor reads your active HTML, CSS, JS, and console errors, then offers guided hints and explanations so you learn to debug independently.",
    },
  ],
  updatedAt: "2026-12-03",
};
