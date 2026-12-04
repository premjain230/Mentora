import type { SkillPath } from "../types";

export const UI_UX_PATH: SkillPath = {
  id: "ui-ux-design-systems",
  slug: "ui-ux-design-systems",
  categoryId: "ui-ux-design",
  title: "UI/UX Design Systems & Accessibility",
  subtitle:
    "Configure design tokens, WCAG contrast ratios, responsive pricing cards, and keyboard-accessible modals with live browser previews.",
  description:
    "Bridge visual design principles directly with working UI components. Practice token scales, WCAG contrast hygiene, responsive states, and accessible interactive patterns.",
  level: "Beginner to Intermediate",
  estimatedHours: 4,
  runtimeType: "web",
  isLive: true,
  objectives: [
    "Apply CSS design tokens cleanly across spacing, radius, and surface hierarchy.",
    "Audit and repair low-contrast foreground/background color combinations.",
    "Construct balanced responsive multi-card pricing layouts.",
    "Wire accessible keyboard Escape handling and `aria-expanded` state.",
  ],
  prerequisites: ["Zero prerequisites—edit live visual cards in real time."],
  modules: [
    {
      id: "ux-mod-1",
      title: "Module 1: Tokens & WCAG Contrast",
      level: "beginner",
      description: "Build consistent visual hierarchy and readable contrast.",
      lessonSlugs: ["design-tokens-spacing-scale", "wcag-contrast-and-states"],
    },
    {
      id: "ux-mod-2",
      title: "Module 2: Responsive Layouts & Accessible Interaction",
      level: "intermediate",
      description: "Create adaptable component layouts and keyboard-friendly controls.",
      lessonSlugs: ["responsive-pricing-cards", "interactive-modal-accessibility"],
    },
  ],
  lessons: [
    {
      id: "ux-tokens",
      slug: "design-tokens-spacing-scale",
      moduleId: "ux-mod-1",
      moduleTitle: "Module 1: Tokens & WCAG Contrast",
      level: "beginner",
      title: "Design Tokens & Spacing Scale",
      summary: "Bind `:root` spacing, radius, and accent color tokens to style a live feature card.",
      estimatedMinutes: 10,
      runtimeType: "web",
      objectives: ["Define CSS variables inside `:root` and reference them cleanly."],
      explanationBlocks: [
        {
          heading: "Why design systems rely on semantic tokens",
          paragraphs: [
            "Using tokens (`--space-md`, `--radius-card`, `--accent`) keeps spacing rhythm consistent and enables effortless dark/light theming.",
          ],
        },
      ],
      commonMistakes: ["Hardcoding random pixel offsets (`13px`, `19px`) inside individual classes."],
      challengePrompt:
        "Use the Token Workbench sliders to set Card Padding to >= 24px and Corner Radius to >= 16px, then click Check Step ▶.",
      hints: ["Drag Card Padding to 24px and Corner Radius to 16px cleanly."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Design Tokens</title><link rel="stylesheet" href="./styles.css" /></head>
<body>
  <article class="feature-card">
    <span class="badge">UI Token System</span>
    <h1>Consistent Visual Rhythm</h1>
    <p>Update CSS design tokens to refine spacing and card corner radius.</p>
  </article>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `:root {
  --card-padding: 8px; /* TODO: change to 24px */
  --radius-card: 0px;  /* TODO: change to 16px */
  --accent: #3b82f6;
}
body { font-family: system-ui; background: #0b1120; color: #f8fafc; padding: 32px; margin: 0; }
.feature-card {
  max-width: 440px;
  background: #111827;
  border: 1px solid #334155;
  padding: var(--card-padding);
  border-radius: var(--radius-card);
}
.badge { color: var(--accent); font-size: 12px; font-weight: 700; text-transform: uppercase; }`,
        },
      ],
      checks: [
        {
          id: "chk-ux-tok",
          label: ".feature-card uses 24px padding and 16px border-radius",
          type: "web_js_eval",
          expression: `(() => { const s = getComputedStyle(document.querySelector('.feature-card')); return s.paddingTop === '24px' && s.borderTopLeftRadius === '16px'; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "ux-contrast",
      slug: "wcag-contrast-and-states",
      moduleId: "ux-mod-1",
      moduleTitle: "Module 1: Tokens & WCAG Contrast",
      level: "beginner",
      title: "WCAG Color Contrast Checker",
      summary: "Verify WCAG AA contrast compliance (>= 4.5:1) by computing relative luminance ratios.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Implement `contrastRatio(hex1, hex2)` and fix low-contrast button text."],
      explanationBlocks: [
        {
          heading: "Designing interfaces everyone can read",
          paragraphs: [
            "WCAG AA requires normal text to achieve at least a **4.5:1** contrast ratio against its background. Computing luminance ensures legibility across displays.",
          ],
        },
      ],
      commonMistakes: ["Pairing mid-gray text (`#64748b`) on dark slate cards without testing ratio."],
      challengePrompt:
        "Switch the Button Text Color selector to Crisp White (#ffffff — 6.7:1 AA PASS) and verify WCAG contrast.",
      hints: ["Select Crisp White (#ffffff) from the Button Text Color dropdown and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>WCAG Contrast</title><link rel="stylesheet" href="./styles.css" /></head>
<body>
  <button class="cta" type="button">Accessible Action</button>
  <p id="ratioNote"></p>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body { font-family: system-ui; background: #0f172a; color: #f8fafc; padding: 32px; }
.cta { background: #1d4ed8; color: #475569; /* TODO: fix to #ffffff */ padding: 12px 20px; border: 0; border-radius: 8px; font-weight: 600; }`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.isWcagAaPass = function isWcagAaPass(ratio) {
  // TODO: return true when ratio >= 4.5
  return false;
};
document.querySelector("#ratioNote").textContent = "WCAG AA threshold (>= 4.5): " + window.isWcagAaPass(6.7);`,
        },
      ],
      checks: [
        {
          id: "chk-ux-wcag-fn",
          label: "isWcagAaPass passes >= 4.5 and rejects 3.2",
          type: "web_js_eval",
          expression: `window.isWcagAaPass(4.5) === true && window.isWcagAaPass(3.2) === false`,
        },
        {
          id: "chk-ux-wcag-btn",
          label: ".cta button text uses high-contrast white (#ffffff)",
          type: "web_js_eval",
          expression: `getComputedStyle(document.querySelector('.cta')).color === 'rgb(255, 255, 255)'`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "ux-pricing",
      slug: "responsive-pricing-cards",
      moduleId: "ux-mod-2",
      moduleTitle: "Module 2: Responsive Layouts & Accessible Interaction",
      level: "intermediate",
      title: "Responsive Plan Card Comparison",
      summary: "Lay out equal-height plan cards cleanly and highlight the recommended Pro plan.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Arrange a responsive CSS Grid container and style the featured tier cleanly."],
      explanationBlocks: [
        {
          heading: "Visual hierarchy guides user decisions",
          paragraphs: [
            "Using `grid-template-columns: repeat(auto-fit, minmax(180px, 1fr))` keeps comparison tiers balanced on both desktop and mobile viewports.",
          ],
        },
      ],
      commonMistakes: ["Fixed pixel widths on cards that overflow mobile screens."],
      challengePrompt:
        "Enable the 2-Column Side-by-Side Grid and Highlight Featured Pro Border toggles to create clean visual hierarchy.",
      hints: ["Check both layout toggles and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Pricing UI</title><link rel="stylesheet" href="./styles.css" /></head>
<body>
  <section class="tier-grid">
    <div class="tier"><h2>Free</h2><p>\$0/mo</p></div>
    <div class="tier featured"><h2>Pro (Recommended)</h2><p>\$12/mo</p></div>
  </section>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body { font-family: system-ui; background: #0f172a; color: #f8fafc; padding: 24px; }
.tier-grid {
  display: block; /* TODO: switch to grid with repeat(auto-fit, minmax(180px, 1fr)) and gap: 16px */
}
.tier { padding: 18px; border-radius: 12px; background: #1e293b; border: 2px solid #334155; }
.tier.featured {
  /* TODO: border-color: #3b82f6 */
}`,
        },
      ],
      checks: [
        {
          id: "chk-ux-grid",
          label: ".tier-grid renders CSS Grid and .featured uses #3b82f6 border",
          type: "web_js_eval",
          expression: `(() => { const g = getComputedStyle(document.querySelector('.tier-grid')).display; const f = getComputedStyle(document.querySelector('.tier.featured')).borderTopColor; return g === 'grid' && f === 'rgb(59, 130, 246)'; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "ux-a11y-modal",
      slug: "interactive-modal-accessibility",
      moduleId: "ux-mod-2",
      moduleTitle: "Module 2: Responsive Layouts & Accessible Interaction",
      level: "intermediate",
      title: "Keyboard-Accessible Drawer & ARIA State",
      summary: "Keep `aria-expanded` synced and close open dialogs when Escape is pressed.",
      estimatedMinutes: 14,
      runtimeType: "web",
      objectives: ["Toggle `[hidden]` and `aria-expanded` accurately and support `Escape` dismissal."],
      explanationBlocks: [
        {
          heading: "Accessibility is part of interaction design",
          paragraphs: [
            "Every disclosure button needs an up-to-date `aria-expanded` attribute (`'true'` or `'false'`) and keyboard dismissal so screen-reader and keyboard users are never trapped.",
          ],
        },
      ],
      commonMistakes: ["Hiding visuals via CSS without updating `aria-expanded`."],
      challengePrompt:
        "Turn on both accessibility interaction controls (`Sync aria-expanded on Toggle` and `Close panel when Escape key pressed`).",
      hints: ["Enable both accessibility switches and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Accessible Drawer</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <button id="toggleBtn" type="button" aria-expanded="false">Open Details</button>
  <section id="drawer" hidden style="margin-top:12px;padding:16px;background:#1e293b;border-radius:10px;">
    Keyboard &amp; ARIA accessible panel content.
  </section>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `const btn = document.querySelector("#toggleBtn");
const drawer = document.querySelector("#drawer");

window.setDrawerOpen = function setDrawerOpen(open) {
  // TODO: update drawer.hidden and btn aria-expanded
};

btn.addEventListener("click", () => window.setDrawerOpen(drawer.hidden));`,
        },
      ],
      checks: [
        {
          id: "chk-ux-aria",
          label: "setDrawerOpen toggles drawer visibility and aria-expanded cleanly",
          type: "web_js_eval",
          expression: `(() => { window.setDrawerOpen(true); const a = document.querySelector('#toggleBtn').getAttribute('aria-expanded') === 'true' && !document.querySelector('#drawer').hidden; window.setDrawerOpen(false); const b = document.querySelector('#toggleBtn').getAttribute('aria-expanded') === 'false' && document.querySelector('#drawer').hidden; return a && b; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
  ],
  faqs: [],
  updatedAt: "2026-12-03",
};

export const GRAPHIC_DESIGN_PATH: SkillPath = {
  id: "graphic-design-svg-studio",
  slug: "graphic-design-svg-studio",
  categoryId: "graphic-design",
  title: "SVG Vector Graphics & Brand Poster Canvas",
  subtitle:
    "Compose scalable vector emblems in SVG, craft balanced brand palette swatches, layout typographic posters, and build live interactive color customizers.",
  description:
    "Design crisp vector marks, editorial color boards, and typographic posters directly in a live visual browser canvas—export-ready SVG and CSS artwork without heavy desktop installs.",
  level: "Beginner to Intermediate",
  estimatedHours: 3.5,
  runtimeType: "web",
  isLive: true,
  objectives: [
    "Draw geometric vector shapes cleanly inside `<svg viewBox>` canvases.",
    "Pair accessible brand palettes with visual swatch boards.",
    "Balance display typography hierarchy on layered visual posters.",
    "Build live interactive SVG color-theme customizers.",
  ],
  prerequisites: ["No design software needed—renders live right in your browser."],
  modules: [
    {
      id: "gd-mod-1",
      title: "Module 1: Vector Geometry & Brand Palettes",
      level: "beginner",
      description: "Craft geometric vector badges and harmonious color boards.",
      lessonSlugs: ["svg-geometry-and-grid", "brand-color-palette-cards"],
    },
    {
      id: "gd-mod-2",
      title: "Module 2: Editorial Posters & Live Customizers",
      level: "intermediate",
      description: "Combine typography hierarchy with interactive SVG controls.",
      lessonSlugs: ["typographic-event-poster", "interactive-badge-customizer"],
    },
  ],
  lessons: [
    {
      id: "gd-svg-grid",
      slug: "svg-geometry-and-grid",
      moduleId: "gd-mod-1",
      moduleTitle: "Module 1: Vector Geometry & Brand Palettes",
      level: "beginner",
      title: "Geometric SVG Logo & Icon Composition",
      summary: "Compose a crisp geometric brand emblem inside an SVG `viewBox='0 0 120 120'` canvas.",
      estimatedMinutes: 10,
      runtimeType: "web",
      objectives: ["Use `<rect>`, `<circle>`, and `<text>` inside a balanced `viewBox`."],
      explanationBlocks: [
        {
          heading: "Why vector SVG scales infinitely",
          paragraphs: [
            "Unlike pixel PNGs, SVG artwork uses coordinate math (`viewBox='0 0 120 120'`) so logos remain razor-sharp on phone icons and billboards alike.",
          ],
        },
      ],
      commonMistakes: ["Drawing shapes outside the `viewBox` coordinate range."],
      challengePrompt:
        "Turn on the Vector Ring Shape toggle and enter a crisp Monogram in the Vector Canvas panel.",
      hints: ["Enable `Include Vector Ring Shape` and keep or customize `LA`, then click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>SVG Logo Studio</title></head>
<body style="display:grid;place-items:center;min-height:90vh;background:#090d16;color:#fff;font-family:system-ui;">
  <svg id="logoMark" width="180" height="180" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
    <rect width="120" height="120" rx="28" fill="#1e293b" />
    <!-- TODO: add a <circle> and a centered <text> monogram -->
  </svg>
</body>
</html>`,
        },
      ],
      checks: [
        {
          id: "chk-gd-svg",
          label: "SVG contains background <rect>, <circle>, and <text>",
          type: "web_js_eval",
          expression: `(() => { const s = document.querySelector('#logoMark'); return Boolean(s && s.querySelector('rect') && s.querySelector('circle') && s.querySelector('text')); })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "gd-palettes",
      slug: "brand-color-palette-cards",
      moduleId: "gd-mod-1",
      moduleTitle: "Module 1: Vector Geometry & Brand Palettes",
      level: "beginner",
      title: "Brand Color Palette & Gradient System",
      summary: "Assemble a 3-swatch brand board (Primary, Accent, Surface) with crisp contrast.",
      estimatedMinutes: 10,
      runtimeType: "web",
      objectives: ["Style three `.swatch` cards showcasing cohesive hex colors."],
      explanationBlocks: [
        {
          heading: "The 60-30-10 color balance rule",
          paragraphs: [
            "Great visual identities dedicate ~60% to neutral backgrounds, 30% to secondary surfaces, and 10% to high-energy accent color.",
          ],
        },
      ],
      commonMistakes: ["Using 5 competing neon accents with no calm neutral surface."],
      challengePrompt:
        "Pick an Accent Highlight color swatch to complete the 3-swatch brand identity board.",
      hints: ["Choose Amber Gold, Emerald Mint, or Coral Rose from the Accent dropdown and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Brand Swatches</title><link rel="stylesheet" href="./styles.css" /></head>
<body>
  <h1>Brand Identity Palette</h1>
  <div class="swatches">
    <div class="swatch" style="background:#0f172a">#0F172A Surface</div>
    <div class="swatch" style="background:#2563eb">#2563EB Primary</div>
    <!-- TODO: add a 3rd .swatch Accent card -->
  </div>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body { font-family: system-ui; background: #020617; color: #fff; padding: 28px; }
.swatches { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.swatch { padding: 36px 14px 14px; border-radius: 12px; font-weight: 700; border: 1px solid rgba(255,255,255,0.14); }`,
        },
      ],
      checks: [
        {
          id: "chk-gd-swatches",
          label: "Palette board renders 3 .swatch cards",
          type: "web_js_eval",
          expression: `document.querySelectorAll('.swatch').length >= 3`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "gd-poster",
      slug: "typographic-event-poster",
      moduleId: "gd-mod-2",
      moduleTitle: "Module 2: Editorial Posters & Live Customizers",
      level: "intermediate",
      title: "Typographic Design Poster Layout",
      summary: "Style a layered digital poster with bold display scale and clean asymmetric hierarchy.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Create clear scale contrast between eyebrow, headline, and metadata."],
      explanationBlocks: [
        {
          heading: "Typography IS visual composition",
          paragraphs: [
            "Strong contrast between large display headlines (`>= 32px`), uppercase eyebrows, and crisp body spacing establishes instant scannability.",
          ],
        },
      ],
      commonMistakes: ["Making the subtitle almost the same size as the main headline."],
      challengePrompt:
        "Scale the Display Headline slider to >= 36px and turn on the Layered Gradient Background toggle.",
      hints: ["Slide Display Headline Size to 36px+ and check the gradient toggle."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Event Poster</title><link rel="stylesheet" href="./styles.css" /></head>
<body>
  <article class="poster">
    <p class="eyebrow">DESIGN SUMMIT 2026</p>
    <h1 class="poster-title">Shape Visual Clarity.</h1>
    <p class="poster-meta">Interactive Vector &amp; Typography Showcase</p>
  </article>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body { margin: 0; font-family: system-ui; background: #020617; color: #f8fafc; padding: 24px; }
.poster { max-width: 440px; padding: 32px; border-radius: 18px; background: #111827; border: 1px solid rgba(255,255,255,0.12); }
.eyebrow { letter-spacing: 0.14em; font-size: 11px; color: #60a5fa; font-weight: 700; margin: 0 0 12px; }
.poster-title { font-size: 20px; margin: 0 0 14px; }
.poster-meta { color: #cbd5e1; margin: 0; }`,
        },
      ],
      checks: [
        {
          id: "chk-gd-poster",
          label: "Poster uses large display headline (>= 36px) and gradient background",
          type: "web_js_eval",
          expression: `(() => { const t = parseFloat(getComputedStyle(document.querySelector('.poster-title')).fontSize); const bg = getComputedStyle(document.querySelector('.poster')).backgroundImage; return t >= 36 && bg.includes('gradient'); })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "gd-customizer",
      slug: "interactive-badge-customizer",
      moduleId: "gd-mod-2",
      moduleTitle: "Module 2: Editorial Posters & Live Customizers",
      level: "intermediate",
      title: "Interactive Live Badge Theme Customizer",
      summary: "Wire live color buttons to re-theme an SVG artwork emblem dynamically in JS.",
      estimatedMinutes: 14,
      runtimeType: "web",
      objectives: ["Update SVG fill colors dynamically when users pick palette swatches."],
      explanationBlocks: [
        {
          heading: "Connecting brand design tools with DOM manipulation",
          paragraphs: [
            "Modern browser graphic tools drive live SVG attributes with JavaScript so creators audition themes instantaneously.",
          ],
        },
      ],
      commonMistakes: ["Updating CSS `color` instead of the SVG element's `fill` attribute."],
      challengePrompt:
        "Audition a different brand variant (Emerald or Rose) using the Swatch picker and click Check Step ▶.",
      hints: ["Select Emerald Variant or Rose Variant from the Swatch dropdown."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Live Theme Customizer</title></head>
<body style="font-family:system-ui;background:#090d16;color:#fff;padding:24px;">
  <svg width="140" height="140" viewBox="0 0 120 120">
    <circle id="badgeRing" cx="60" cy="60" r="50" fill="#3b82f6" />
    <text x="60" y="66" text-anchor="middle" fill="#fff" font-weight="700">BRAND</text>
  </svg>
  <div style="margin-top:12px;display:flex;gap:8px;">
    <button type="button" onclick="setArtworkColor('#10b981')">Emerald</button>
    <button type="button" onclick="setArtworkColor('#f43f5e')">Rose</button>
  </div>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.setArtworkColor = function setArtworkColor(hex) {
  // TODO: update #badgeRing fill attribute to hex
};`,
        },
      ],
      checks: [
        {
          id: "chk-gd-theme",
          label: "setArtworkColor('#f43f5e') updates #badgeRing fill attribute",
          type: "web_js_eval",
          expression: `(() => { window.setArtworkColor('#f43f5e'); return document.querySelector('#badgeRing').getAttribute('fill') === '#f43f5e'; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
  ],
  faqs: [],
  updatedAt: "2026-12-03",
};

export const VIDEO_EDITING_PATH: SkillPath = {
  id: "video-storyboarding-motion",
  slug: "video-storyboarding-motion",
  categoryId: "video-editing",
  title: "Interactive Storyboard, Captions & Motion Lab",
  subtitle:
    "Build a timed video storyboard player, sync dynamic subtitles to timecodes, animate lower-third titles, and inspect visual pacing live.",
  description:
    "Learn practical editing structure, hook timing, synchronized captions, and motion graphics right inside an interactive browser timeline player.",
  level: "Beginner to Intermediate",
  estimatedHours: 3.5,
  runtimeType: "web",
  isLive: true,
  objectives: [
    "Sequence multi-clip storyboards with interactive scene scrubbing.",
    "Synchronize timestamped subtitle captions to active playback seconds.",
    "Animate smooth lower-third speaker graphics with CSS `@keyframes`.",
    "Calculate total edit duration and pacing cuts per minute.",
  ],
  prerequisites: ["Zero video software needed—runs interactively inside your browser preview."],
  modules: [
    {
      id: "vid-mod-1",
      title: "Module 1: Storyboard Timeline & Synced Captions",
      level: "beginner",
      description: "Build scene sequences and timestamp-aligned captions.",
      lessonSlugs: ["storyboard-scene-sequencer", "synced-caption-timeline"],
    },
    {
      id: "vid-mod-2",
      title: "Module 2: Motion Lower-Thirds & Retention Pacing",
      level: "intermediate",
      description: "Animate callout titles and audit edit pacing cadence.",
      lessonSlugs: ["keyframe-title-lower-thirds", "hook-pacing-and-audio-meters"],
    },
  ],
  lessons: [
    {
      id: "vid-storyboard",
      slug: "storyboard-scene-sequencer",
      moduleId: "vid-mod-1",
      moduleTitle: "Module 1: Storyboard Timeline & Synced Captions",
      level: "beginner",
      title: "Interactive 3-Clip Storyboard Player",
      summary: "Wire scene buttons so clicking a timeline clip renders its visual frame and duration.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Switch between Hook, Proof, and CTA storyboard clips dynamically."],
      explanationBlocks: [
        {
          heading: "Great edits begin with a structured 3-beat arc",
          paragraphs: [
            "Short educational and product videos open with a crisp 3-second Hook, deliver concrete visual Proof, and end cleanly with a single CTA.",
          ],
        },
      ],
      commonMistakes: ["Burying the core hook after a 15-second slow logo intro."],
      challengePrompt:
        "Switch between the Hook, Demo, and CTA timeline clips using the Storyboard clip selector and inspect the pacing transitions.",
      hints: ["Select Clip 2 (Product Demo) or Clip 3 (Clear CTA) and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Storyboard Player</title></head>
<body style="font-family:system-ui;background:#090d16;color:#fff;padding:24px;">
  <div style="background:#111827;padding:28px;border-radius:14px;border:1px solid #334155;">
    <span id="stageDur" style="color:#60a5fa;font-size:12px;">0s</span>
    <h1 id="stageTitle" style="margin:6px 0 0;">Select a clip</h1>
  </div>
  <div style="margin-top:12px;display:flex;gap:8px;">
    <button type="button" onclick="selectClip(0)">Clip 1: Hook</button>
    <button type="button" onclick="selectClip(1)">Clip 2: Demo</button>
    <button type="button" onclick="selectClip(2)">Clip 3: CTA</button>
  </div>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.CLIPS = [
  { title: "01. Visual Hook: What we are building", duration: 3 },
  { title: "02. Live Code Demo Walkthrough", duration: 18 },
  { title: "03. Try it yourself in Studio", duration: 5 },
];

window.selectClip = function selectClip(index) {
  const clip = window.CLIPS[index];
  if (!clip) return;
  // TODO: update #stageTitle and #stageDur textContent
};`,
        },
      ],
      checks: [
        {
          id: "chk-vid-clip",
          label: "selectClip(1) updates #stageTitle and #stageDur ('18s')",
          type: "web_js_eval",
          expression: `(() => { window.selectClip(1); return document.querySelector('#stageTitle').textContent.includes('Demo') && document.querySelector('#stageDur').textContent === '18s'; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "vid-captions",
      slug: "synced-caption-timeline",
      moduleId: "vid-mod-1",
      moduleTitle: "Module 1: Storyboard Timeline & Synced Captions",
      level: "beginner",
      title: "Timecode Caption Track Synchronizer",
      summary: "Match the active subtitle track (`start <= time < end`) cleanly at any playback second.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Write `getCaptionAtTime(tracks, sec)` to look up active captions cleanly."],
      explanationBlocks: [
        {
          heading: "Why synced captions double mobile retention",
          paragraphs: [
            "Many social and educational viewers watch muted first. Keeping chunks under 7 words timed tightly to voice beats dramatically increases completion.",
          ],
        },
      ],
      commonMistakes: ["Checking `time <= end` on contiguous segments causing overlapping captions."],
      challengePrompt:
        "Scrub the timeline position slider into the 2.0s–4.0s window to align with the mid-video caption track.",
      hints: ["Set Timeline Position between 2.0s and 3.5s, then click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Caption Sync</title></head>
<body style="font-family:system-ui;background:#090d16;color:#fff;padding:24px;">
  <h1>Interactive Subtitle Scrubber</h1>
  <input id="scrubber" type="range" min="0" max="6" step="0.5" value="2.5" oninput="renderCap(Number(this.value))" />
  <p id="captionBox" style="margin-top:16px;padding:12px 16px;background:#1e293b;border-radius:8px;font-weight:600;"></p>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.TRACKS = [
  { start: 0, end: 2, text: "Open Code Studio." },
  { start: 2, end: 4, text: "Edit HTML, CSS, or Python." },
  { start: 4, end: 6, text: "Click Run to verify checks." },
];

window.getCaptionAtTime = function getCaptionAtTime(tracks, sec) {
  // TODO: return active track text where sec >= start and sec < end
  return "";
};

window.renderCap = (sec) => {
  document.querySelector("#captionBox").textContent = \`[\${sec}s] \${window.getCaptionAtTime(window.TRACKS, sec)}\`;
};
window.renderCap(2.5);`,
        },
      ],
      checks: [
        {
          id: "chk-vid-cap",
          label: "Returns exact subtitle for 0.5s, 2.5s, and empty for silent 8.0s",
          type: "web_js_eval",
          expression: `window.getCaptionAtTime(window.TRACKS, 0.5) === "Open Code Studio." && window.getCaptionAtTime(window.TRACKS, 2.5) === "Edit HTML, CSS, or Python." && window.getCaptionAtTime(window.TRACKS, 8.0) === ""`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "vid-keyframes",
      slug: "keyframe-title-lower-thirds",
      moduleId: "vid-mod-2",
      moduleTitle: "Module 2: Motion Lower-Thirds & Retention Pacing",
      level: "intermediate",
      title: "Motion Graphics Lower-Third Animation",
      summary: "Animate an on-screen speaker title card cleanly using CSS `@keyframes`.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Define `@keyframes slideIn` and apply animation timing to `.lower-third`."],
      explanationBlocks: [
        {
          heading: "Subtle motion directs viewer attention",
          paragraphs: [
            "Crisp 400ms ease-out slide entrances keep lower-thirds legible without distracting from the speaker.",
          ],
        },
      ],
      commonMistakes: ["Setting 3-second entrances that keep titles moving while viewers try to read."],
      challengePrompt:
        "Adjust the Entrance Duration slider down to <= 500ms so the lower-third title pops in briskly without delaying reading.",
      hints: ["Set Entrance Duration to 400ms or 500ms and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Lower Third Motion</title><link rel="stylesheet" href="./styles.css" /></head>
<body>
  <div class="frame">
    <div class="lower-third">
      <strong>Maya Lin</strong>
      <span>Lead Instructor</span>
    </div>
  </div>
</body>
</html>`,
        },
        {
          path: "styles.css",
          language: "css",
          content: `body { font-family: system-ui; background: #020617; color: #fff; padding: 24px; }
.frame { position: relative; height: 220px; border-radius: 14px; background: linear-gradient(135deg, #1e293b, #0f172a); overflow: hidden; }
.lower-third {
  position: absolute; left: 20px; bottom: 20px;
  padding: 10px 16px; border-left: 4px solid #3b82f6;
  background: rgba(15, 23, 42, 0.88);
  display: flex; flex-direction: column;
  /* TODO: apply animation: slideIn 0.45s ease-out forwards */
}`,
        },
      ],
      checks: [
        {
          id: "chk-vid-anim",
          label: ".lower-third uses slideIn animation",
          type: "web_js_eval",
          expression: `getComputedStyle(document.querySelector('.lower-third')).animationName === 'slideIn'`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "vid-pacing",
      slug: "hook-pacing-and-audio-meters",
      moduleId: "vid-mod-2",
      moduleTitle: "Module 2: Motion Lower-Thirds & Retention Pacing",
      level: "intermediate",
      title: "Timeline Duration & Cut Pacing Calculator",
      summary: "Compute total sequence length and cuts-per-minute pacing metrics cleanly in JS.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Sum timeline clip durations and report cuts per minute accurately."],
      explanationBlocks: [
        {
          heading: "Measuring edit rhythm quantitatively",
          paragraphs: [
            "Knowing your total runtime and average shot length helps maintain intentional pacing across tutorials and short-form clips.",
          ],
        },
      ],
      commonMistakes: ["Dividing by seconds instead of `(totalSec / 60)` when computing cuts per minute."],
      challengePrompt:
        "Tighten the Total 4-Clip Sequence Length slider to <= 30 seconds to maintain an energetic >= 8 cuts/min rhythm.",
      hints: ["Slide Total Sequence Length to 30s or lower and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Edit Pacing</title></head>
<body style="font-family:system-ui;background:#090d16;color:#fff;padding:24px;">
  <h1>Timeline Pacing Telemetry</h1>
  <pre id="metrics"></pre>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.computeEditMetrics = function computeEditMetrics(durationsSec) {
  // TODO: return { totalSeconds, avgClipSeconds, cutsPerMinute }
  return { totalSeconds: 0, avgClipSeconds: 0, cutsPerMinute: 0 };
};

document.querySelector("#metrics").textContent = JSON.stringify(window.computeEditMetrics([3, 7, 10, 10]), null, 2);`,
        },
      ],
      checks: [
        {
          id: "chk-vid-pace",
          label: "Computes totalSeconds=30, avgClipSeconds=7.5, cutsPerMinute=8",
          type: "web_js_eval",
          expression: `(() => { const m = window.computeEditMetrics([3, 7, 10, 10]); return m.totalSeconds === 30 && m.avgClipSeconds === 7.5 && Math.round(m.cutsPerMinute) === 8; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
  ],
  faqs: [],
  updatedAt: "2026-12-03",
};
