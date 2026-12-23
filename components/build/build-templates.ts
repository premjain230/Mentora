export type TemplateCategory = "landing" | "3d" | "normal";

export interface TemplateItemSlot {
  title: string;
  body: string;
  meta?: string;
}

export interface TemplateSlots {
  brandName?: string;
  eyebrow?: string;
  headline?: string;
  subheadline?: string;
  primaryCta?: string;
  secondaryCta?: string;
  sectionTitle?: string;
  sectionSubtitle?: string;
  items?: TemplateItemSlot[];
  proofText?: string;
  footerNote?: string;
  accent?: string;
  codeSnippet?: string;
}

export interface DesignTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  referenceSite: string;
  referenceUrl: string;
  vibe: string;
  swatches: [string, string, string];
  is3D?: boolean;
  styleRules: string;
  starterHtml: (appName: string, slots?: TemplateSlots) => string;
}

export const THREE_D_WEB_BLUEPRINT = `
3D WEBSITE ENGINEERING RULES (PRODUCTION-GRADE — NO TOKEN LIMIT, BUILD YOUR ABSOLUTE BEST):
- Load Three.js cleanly from CDN (https://unpkg.com/three@0.160.0/build/three.min.js) in a <script> tag — NO broken local asset paths.
- Use PBR materials (MeshStandardMaterial / MeshPhysicalMaterial with metalness, roughness, clearcoat, transmission) + 3-point lighting (ambient/hemisphere + directional key light + colored rim light).
- Cap renderer DPR: renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)) for smooth 60fps on Retina & mobile.
- Include layered geometry (hero sculpture + floating particles/orbital rings/ambient field) with smooth mouse parallax + scroll-linked camera choreography (lerp camera & mesh rotation on scroll).
- Handle window resize cleanly and provide a graceful CSS gradient/HTML fallback if WebGL fails to initialize.
- Keep ALL headlines, copy, CTAs, feature cards, and navigation as real accessible HTML DOM overlaid cleanly on top of the canvas (z-index: 2, pointer-events: none on wrapper, pointer-events: auto on buttons/links/cards).
- Add polished glassmorphic cards, interactive controls (e.g. orbit pause/reset, theme/material switcher, scroll chapters), and responsive layout down to 375px mobile width.
`;

function esc(raw: unknown, fallback = ""): string {
  const str = typeof raw === "string" && raw.trim() ? raw.trim() : fallback;
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeAccent(raw: unknown, fallback: string): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
}

function getItems(slots: TemplateSlots | undefined, defaults: TemplateItemSlot[]): TemplateItemSlot[] {
  if (!Array.isArray(slots?.items) || slots.items.length === 0) return defaults;
  return defaults.map((def, i) => {
    const incoming = slots.items?.[i];
    if (!incoming) return def;
    return {
      title: esc(incoming.title, def.title),
      body: esc(incoming.body, def.body),
      meta: esc(incoming.meta, def.meta || ""),
    };
  });
}

interface LayoutOpts {
  bg: string;
  surface: string;
  border: string;
  fg: string;
  muted: string;
  accent: string;
  accentFg: string;
  heroBg?: string;
  font?: string;
  mono?: boolean;
  brutalist?: boolean;
  centered?: boolean;
  badge?: string;
  headline: string;
  subheadline: string;
  primaryCta: string;
  secondaryCta: string;
  sectionTitle: string;
  sectionSubtitle: string;
  items: TemplateItemSlot[];
  proofText: string;
  footerNote: string;
  codeSnippet?: string;
  extraHeroHtml?: (accent: string, fg: string, surface: string, border: string) => string;
}

function renderStandardSite(appName: string, o: LayoutOpts, slots?: TemplateSlots): string {
  const brand = esc(slots?.brandName, appName || "Brand");
  const eyebrow = esc(slots?.eyebrow, o.badge || "2026 Edition");
  const h1 = esc(slots?.headline, o.headline);
  const sub = esc(slots?.subheadline, o.subheadline);
  const cta1 = esc(slots?.primaryCta, o.primaryCta);
  const cta2 = esc(slots?.secondaryCta, o.secondaryCta);
  const secTitle = esc(slots?.sectionTitle, o.sectionTitle);
  const secSub = esc(slots?.sectionSubtitle, o.sectionSubtitle);
  const proof = esc(slots?.proofText, o.proofText);
  const foot = esc(slots?.footerNote, o.footerNote);
  const accent = safeAccent(slots?.accent, o.accent);
  const items = getItems(slots, o.items);
  const snippet = esc(slots?.codeSnippet, o.codeSnippet || "");
  const font =
    o.font ||
    '-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Helvetica,Arial,sans-serif';
  const radius = o.brutalist ? "0px" : "16px";
  const btnRadius = o.brutalist ? "0px" : "999px";
  const borderStyle = o.brutalist ? `3px solid ${o.fg}` : `1px solid ${o.border}`;
  const shadowStyle = o.brutalist ? `box-shadow:6px 6px 0 ${o.fg};` : "";
  const heroBgCss = o.heroBg || o.bg;

  const cardsHtml = items
    .map(
      (item, idx) => `
      <article class="card">
        <div class="card-meta">${esc(item.meta, `0${idx + 1}`)}</div>
        <h3>${item.title}</h3>
        <p>${item.body}</p>
      </article>`
    )
    .join("");

  const codeBlockHtml = snippet
    ? `<pre class="code-box"><code>${snippet}</code></pre>`
    : "";

  const heroExtra = o.extraHeroHtml ? o.extraHeroHtml(accent, o.fg, o.surface, o.border) : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${brand}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  html{scroll-behavior:smooth}
  body{background:${o.bg};color:${o.fg};font-family:${font};line-height:1.6;-webkit-font-smoothing:antialiased}
  a{color:inherit;text-decoration:none}
  .wrap{max-width:1160px;margin:0 auto;padding:0 6vw}
  header{position:sticky;top:0;z-index:20;background:${o.bg}e6;backdrop-filter:blur(12px);border-bottom:${o.brutalist ? `3px solid ${o.fg}` : `1px solid ${o.border}`}}
  nav{display:flex;align-items:center;justify-content:space-between;height:68px;gap:16px}
  .brand{font-weight:800;font-size:18px;letter-spacing:-.03em;display:flex;align-items:center;gap:8px}
  .brand-dot{width:10px;height:10px;border-radius:999px;background:${accent};display:inline-block}
  .nav-links{display:flex;gap:24px;font-size:14px;color:${o.muted}}
  .nav-links a:hover{color:${o.fg}}
  .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 24px;border-radius:${btnRadius};font-weight:650;font-size:14px;cursor:pointer;border:${borderStyle};transition:transform .18s ease,opacity .18s ease}
  .btn:hover{transform:translateY(-1px)}
  .btn-primary{background:${accent};color:${o.accentFg};border-color:${o.brutalist ? o.fg : accent};${o.brutalist ? `box-shadow:4px 4px 0 ${o.fg};` : ""}}
  .btn-ghost{background:transparent;color:${o.fg}}
  .btn-sm{padding:8px 16px;font-size:13px}
  .hero-band{background:${heroBgCss};padding:96px 0 84px;border-bottom:1px solid ${o.border}}
  .hero-inner{${o.centered ? "text-align:center;max-width:780px;margin:0 auto;" : "display:grid;grid-template-columns:1.15fr .85fr;gap:48px;align-items:center;"}}
  .eyebrow{display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:${btnRadius};border:${borderStyle};font-size:12px;font-weight:650;letter-spacing:.04em;text-transform:uppercase;color:${o.fg};background:${o.surface};margin-bottom:22px}
  h1{font-size:clamp(40px,6.2vw,76px);line-height:1.0;letter-spacing:-.04em;font-weight:${o.mono ? "500" : "750"};margin-bottom:20px}
  .sub{font-size:clamp(16px,2vw,19px);color:${o.muted};max-width:58ch;margin-bottom:30px;${o.centered ? "margin-left:auto;margin-right:auto;" : ""}}
  .actions{display:flex;gap:12px;flex-wrap:wrap;${o.centered ? "justify-content:center;" : ""}}
  .proof{margin-top:26px;font-size:13px;color:${o.muted}}
  .code-box{background:#09090b;color:#e4e4e7;border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:22px;overflow:auto;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;line-height:1.65;text-align:left;${o.centered ? "max-width:560px;margin:36px auto 0;" : ""}}
  .section{padding:88px 0}
  .sec-head{max-width:680px;margin-bottom:44px;${o.centered ? "margin-left:auto;margin-right:auto;text-align:center;" : ""}}
  .sec-head h2{font-size:clamp(28px,4vw,44px);letter-spacing:-.03em;line-height:1.08;margin-bottom:12px}
  .sec-head p{color:${o.muted};font-size:16px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px}
  .card{background:${o.surface};border:${borderStyle};border-radius:${radius};padding:28px;${shadowStyle}transition:transform .2s ease}
  .card:hover{transform:translateY(-3px)}
  .card-meta{font-family:ui-monospace,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${accent};font-weight:700;margin-bottom:12px}
  .card h3{font-size:19px;letter-spacing:-.02em;margin-bottom:10px}
  .card p{font-size:14.5px;color:${o.muted}}
  .cta-band{margin:0 0 88px;background:${o.surface};border:${borderStyle};border-radius:${radius};padding:48px 36px;display:flex;align-items:center;justify-content:space-between;gap:24px;flex-wrap:wrap;${shadowStyle}}
  .cta-band h2{font-size:clamp(24px,3.2vw,34px);letter-spacing:-.03em;margin-bottom:6px}
  .cta-band p{color:${o.muted};font-size:15px}
  footer{border-top:1px solid ${o.border};padding:32px 0;font-size:13px;color:${o.muted}}
  .foot-row{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px}
  .toast{position:fixed;bottom:24px;right:24px;background:${accent};color:${o.accentFg};padding:12px 20px;border-radius:10px;font-weight:650;font-size:13px;opacity:0;transform:translateY(12px);pointer-events:none;transition:all .22s ease;z-index:50}
  .toast.show{opacity:1;transform:translateY(0)}
  @media(max-width:860px){.hero-inner{grid-template-columns:1fr}.nav-links{display:none}.hero-band{padding:64px 0}}
</style>
</head>
<body>
  <header>
    <div class="wrap">
      <nav>
        <a class="brand" href="#"><span class="brand-dot"></span>${brand}</a>
        <div class="nav-links">
          <a href="#features">Features</a>
          <a href="#details">Overview</a>
          <a href="#start">Get Started</a>
        </div>
        <button class="btn btn-primary btn-sm" onclick="ping('${cta1}')">${cta1}</button>
      </nav>
    </div>
  </header>

  <section class="hero-band">
    <div class="wrap">
      <div class="hero-inner">
        <div>
          <div class="eyebrow">${eyebrow}</div>
          <h1>${h1}</h1>
          <p class="sub">${sub}</p>
          <div class="actions">
            <button class="btn btn-primary" onclick="ping('${cta1}')">${cta1}</button>
            <a class="btn btn-ghost" href="#features">${cta2} →</a>
          </div>
          <div class="proof">${proof}</div>
        </div>
        ${o.centered ? `${heroExtra}${codeBlockHtml}` : `<div>${heroExtra || codeBlockHtml}</div>`}
      </div>
    </div>
  </section>

  <section class="section" id="features">
    <div class="wrap">
      <div class="sec-head">
        <h2>${secTitle}</h2>
        <p>${secSub}</p>
      </div>
      <div class="grid">${cardsHtml}</div>
    </div>
  </section>

  <section class="wrap" id="start">
    <div class="cta-band">
      <div>
        <h2>Ready to explore ${brand}?</h2>
        <p>${secSub}</p>
      </div>
      <button class="btn btn-primary" onclick="ping('${cta1}')">${cta1} →</button>
    </div>
  </section>

  <footer id="details">
    <div class="wrap">
      <div class="foot-row">
        <strong>${brand}</strong>
        <span>${foot}</span>
      </div>
    </div>
  </footer>

  <div class="toast" id="toast"></div>
  <script>
    function ping(label){
      const el = document.getElementById('toast');
      el.textContent = label + ' — ready on ${brand}';
      el.classList.add('show');
      clearTimeout(window.__t);
      window.__t = setTimeout(() => el.classList.remove('show'), 2600);
    }
  </script>
</body>
</html>`;
}

interface ThreeDOpts {
  bg: string;
  fg: string;
  muted: string;
  accent: string;
  accentHex: string;
  rimHex?: string;
  geometryCode: string;
  eyebrow: string;
  headline: string;
  subheadline: string;
  primaryCta: string;
  secondaryCta: string;
  sectionTitle: string;
  sectionSubtitle: string;
  items: TemplateItemSlot[];
  proofText: string;
  footerNote: string;
}

function make3DStarter(appName: string, o: ThreeDOpts, slots?: TemplateSlots): string {
  const brand = esc(slots?.brandName, appName || "Studio 3D");
  const eyebrow = esc(slots?.eyebrow, o.eyebrow);
  const h1 = esc(slots?.headline, o.headline);
  const sub = esc(slots?.subheadline, o.subheadline);
  const cta1 = esc(slots?.primaryCta, o.primaryCta);
  const cta2 = esc(slots?.secondaryCta, o.secondaryCta);
  const secTitle = esc(slots?.sectionTitle, o.sectionTitle);
  const secSub = esc(slots?.sectionSubtitle, o.sectionSubtitle);
  const proof = esc(slots?.proofText, o.proofText);
  const foot = esc(slots?.footerNote, o.footerNote);
  const accent = safeAccent(slots?.accent, o.accent);
  const items = getItems(slots, o.items);
  const rimHex = o.rimHex || o.accentHex;

  const cardsHtml = items
    .map(
      (item, idx) => `
      <div class="glass-card">
        <div class="card-meta">${esc(item.meta, `0${idx + 1}`)}</div>
        <h3>${item.title}</h3>
        <p>${item.body}</p>
      </div>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${brand}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  html{scroll-behavior:smooth}
  body{background:${o.bg};color:${o.fg};font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;overflow-x:hidden;line-height:1.55}
  #scene{position:fixed;inset:0;width:100vw;height:100vh;z-index:0;display:block}
  .overlay{position:relative;z-index:2;min-height:220vh;padding:24px 6vw 64px;pointer-events:none}
  nav,.btn,.glass-card,footer{pointer-events:auto}
  nav{display:flex;justify-content:space-between;align-items:center;padding:12px 0;max-width:1200px;margin:0 auto}
  .brand{font-weight:800;font-size:18px;letter-spacing:-.03em;display:flex;align-items:center;gap:8px}
  .dot{width:10px;height:10px;border-radius:999px;background:${accent};box-shadow:0 0 18px ${accent}}
  .nav-controls{display:flex;gap:10px;align-items:center}
  .hero{min-height:88vh;display:flex;flex-direction:column;justify-content:center;max-width:660px;margin:0 auto 0 0;padding-left:max(0px,calc(50vw - 600px))}
  .eyebrow{display:inline-block;width:fit-content;padding:6px 14px;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(10px);font-size:12px;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:${accent};margin-bottom:20px}
  h1{font-size:clamp(42px,6.8vw,86px);line-height:.96;letter-spacing:-.045em;margin-bottom:18px;text-shadow:0 12px 36px rgba(0,0,0,.45)}
  .sub{font-size:clamp(16px,2vw,19px);color:${o.muted};max-width:520px;margin-bottom:28px}
  .actions{display:flex;gap:12px;flex-wrap:wrap}
  .btn{display:inline-flex;align-items:center;gap:8px;padding:12px 24px;border-radius:999px;font-weight:700;font-size:13.5px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:${o.fg};backdrop-filter:blur(10px);cursor:pointer;text-decoration:none;transition:transform .18s ease,background .18s ease}
  .btn:hover{transform:translateY(-2px)}
  .btn-primary{background:${accent};color:#050507;border-color:${accent}}
  .proof{margin-top:22px;font-size:12.5px;color:${o.muted}}
  .section{max-width:1200px;margin:0 auto;padding:96px 0}
  .sec-head{max-width:600px;margin-bottom:36px}
  .sec-head h2{font-size:clamp(28px,4vw,44px);letter-spacing:-.035em;margin-bottom:10px}
  .sec-head p{color:${o.muted};font-size:16px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}
  .glass-card{padding:26px;border-radius:18px;background:rgba(12,12,18,.62);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(16px);transition:transform .2s ease,border-color .2s ease}
  .glass-card:hover{transform:translateY(-3px);border-color:${accent}88}
  .card-meta{font-family:ui-monospace,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${accent};font-weight:700;margin-bottom:10px}
  .glass-card h3{font-size:19px;margin-bottom:8px;letter-spacing:-.02em}
  .glass-card p{font-size:14px;color:${o.muted}}
  footer{max-width:1200px;margin:48px auto 0;padding:24px 0;border-top:1px solid rgba(255,255,255,.12);display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;font-size:13px;color:${o.muted}}
  @media(max-width:768px){.hero{padding-left:0}.nav-controls .btn-ghost{display:none}}
</style>
</head>
<body>
  <canvas id="scene"></canvas>
  <div class="overlay">
    <nav>
      <div class="brand"><span class="dot"></span>${brand}</div>
      <div class="nav-controls">
        <button class="btn btn-ghost" id="toggleMotion" style="padding:8px 14px;font-size:12px">Pause 3D</button>
        <a class="btn btn-primary" style="padding:9px 18px;font-size:13px" href="#explore">${cta1}</a>
      </div>
    </nav>

    <section class="hero">
      <span class="eyebrow">${eyebrow}</span>
      <h1>${h1}</h1>
      <p class="sub">${sub}</p>
      <div class="actions">
        <a class="btn btn-primary" href="#explore">${cta1}</a>
        <a class="btn" href="#explore">${cta2} ↓</a>
      </div>
      <div class="proof">${proof}</div>
    </section>

    <section class="section" id="explore">
      <div class="sec-head">
        <h2>${secTitle}</h2>
        <p>${secSub}</p>
      </div>
      <div class="grid">${cardsHtml}</div>
    </section>

    <footer>
      <strong>${brand}</strong>
      <span>${foot}</span>
    </footer>
  </div>

  <script src="https://unpkg.com/three@0.160.0/build/three.min.js"></script>
  <script>
    (function(){
      try {
        const canvas = document.getElementById('scene');
        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(window.innerWidth, window.innerHeight);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
        camera.position.set(0, 0, 5.8);

        scene.add(new THREE.AmbientLight(0xffffff, 0.55));
        const key = new THREE.DirectionalLight(0xffffff, 2.0);
        key.position.set(4, 5, 5);
        scene.add(key);
        const rim = new THREE.PointLight(${rimHex}, 2.8, 22);
        rim.position.set(-4, -2, 3);
        scene.add(rim);

        const group = new THREE.Group();
        scene.add(group);
        ${o.geometryCode}
        if (typeof mesh !== 'undefined') group.add(mesh);

        // Ambient particle starfield for spatial depth
        const pCount = 320;
        const pPos = new Float32Array(pCount * 3);
        for (let i = 0; i < pCount * 3; i++) pPos[i] = (Math.random() - 0.5) * 18;
        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
        const pMat = new THREE.PointsMaterial({ color: ${o.accentHex}, size: 0.035, transparent: true, opacity: 0.72 });
        const stars = new THREE.Points(pGeo, pMat);
        scene.add(stars);

        let mx = 0, my = 0, sy = 0, paused = false;
        window.addEventListener('mousemove', e => {
          mx = (e.clientX / window.innerWidth - 0.5) * 2;
          my = (e.clientY / window.innerHeight - 0.5) * 2;
        });
        window.addEventListener('scroll', () => {
          const max = Math.max(1, document.body.scrollHeight - window.innerHeight);
          sy = window.scrollY / max;
        });
        window.addEventListener('resize', () => {
          camera.aspect = window.innerWidth / window.innerHeight;
          camera.updateProjectionMatrix();
          renderer.setSize(window.innerWidth, window.innerHeight);
        });
        const btn = document.getElementById('toggleMotion');
        if (btn) btn.addEventListener('click', () => {
          paused = !paused;
          btn.textContent = paused ? 'Resume 3D' : 'Pause 3D';
        });

        function tick() {
          requestAnimationFrame(tick);
          if (!paused) {
            group.rotation.y += 0.005;
            stars.rotation.y -= 0.0009;
          }
          group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, my * 0.35 + sy * 1.6, 0.05);
          group.position.x = THREE.MathUtils.lerp(group.position.x, mx * 0.45 - sy * 1.3 + 1.05, 0.05);
          camera.position.z = THREE.MathUtils.lerp(camera.position.z, 5.8 - sy * 1.1, 0.05);
          renderer.render(scene, camera);
        }
        tick();
      } catch (err) {
        console.warn('WebGL fallback active', err);
      }
    })();
  </script>
</body>
</html>`;
}

// ============================================================================
// 30 CURATED WEBSITE TEMPLATES
// - 10 Best Landing Page Websites (category: "landing")
// - 10 Best 3D Websites (category: "3d")
// - 10 Best Normal Websites (category: "normal")
// ============================================================================

export const DESIGN_TEMPLATES: DesignTemplate[] = [
  // -------------------- 10 BEST LANDING PAGES --------------------
  {
    id: "landing_linear",
    name: "Linear Velocity",
    category: "landing",
    referenceSite: "Linear",
    referenceUrl: "https://linear.app",
    vibe: "Dark dev tool · Crisp 1px hairlines · Indigo accent",
    swatches: ["#08090a", "#5e6ad2", "#f7f8f8"],
    styleRules: "Landing page (Linear-inspired). Near-black #08090a canvas, crisp 1px borders, indigo accent #5e6ad2, tight Inter display type, Bento feature cards. Best for SaaS, dev tools, issue trackers, AI apps.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#08090a",
          surface: "#0f1013",
          border: "rgba(255,255,255,0.09)",
          fg: "#f7f8f8",
          muted: "#8a8f98",
          accent: "#5e6ad2",
          accentFg: "#ffffff",
          heroBg: "radial-gradient(circle at 50% -10%, rgba(94,106,210,0.22), transparent 55%), #08090a",
          centered: true,
          badge: "Purpose-Built",
          headline: "Built for teams that ship fast.",
          subheadline: "Streamline projects, roadmaps, and daily execution in one razor-sharp workspace engineered for speed.",
          primaryCta: "Start building",
          secondaryCta: "Explore features",
          sectionTitle: "Designed for momentum",
          sectionSubtitle: "Every workflow removes friction so your team stays focused on what actually matters.",
          items: [
            { meta: "Speed", title: "Sub-50ms interactions", body: "Instant updates across views, filters, and keyboard shortcuts." },
            { meta: "Clarity", title: "Structured cycles", body: "Plan sprints cleanly with automated progress signals." },
            { meta: "Focus", title: "Zero busywork", body: "Trim noise with smart triage and crisp team alignment." },
          ],
          proofText: "Trusted by modern product and engineering teams worldwide",
          footerNote: "Crafted for high-velocity teams.",
        },
        slots
      ),
  },
  {
    id: "landing_stripe",
    name: "Stripe Enterprise",
    category: "landing",
    referenceSite: "Stripe",
    referenceUrl: "https://stripe.com",
    vibe: "Mesh gradient hero · Dark navy type · Code proof",
    swatches: ["#635bff", "#0a2540", "#ffffff"],
    styleRules: "Landing page (Stripe-inspired). Vivid mesh gradient hero, deep navy typography #0a2540 on clean white body, embedded API snippet, indigo CTA #635bff. Best for fintech, APIs, B2B platforms.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#ffffff",
          surface: "#f6f9fc",
          border: "#e3e8ee",
          fg: "#0a2540",
          muted: "#425466",
          accent: "#635bff",
          accentFg: "#ffffff",
          heroBg: "linear-gradient(135deg,#f8faff 0%,#eef2ff 50%,#fff5f5 100%)",
          badge: "Global Infrastructure",
          headline: "Infrastructure built for growth.",
          subheadline: "Unified APIs, transparent pricing, and enterprise reliability designed to scale from day one.",
          primaryCta: "Start now",
          secondaryCta: "Read docs",
          sectionTitle: "A fully integrated suite",
          sectionSubtitle: "Everything you need to launch, monetize, and expand across global markets.",
          items: [
            { meta: "01 · API", title: "Developer-first SDKs", body: "Ship cleanly in minutes with typed libraries and predictable webhooks." },
            { meta: "02 · Scale", title: "99.99% uptime", body: "Built on resilient multi-region systems ready for peak traffic." },
            { meta: "03 · Trust", title: "Built-in compliance", body: "Security, audit logs, and automated controls right out of the box." },
          ],
          proofText: "Powering ambitious startups and global enterprises",
          footerNote: "Enterprise-grade infrastructure.",
          codeSnippet: `const res = await fetch('/api/launch', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json' },\n  body: JSON.stringify({ plan: 'global' })\n});`,
        },
        slots
      ),
  },
  {
    id: "landing_vercel",
    name: "Vercel Monochrome",
    category: "landing",
    referenceSite: "Vercel",
    referenceUrl: "https://vercel.com",
    vibe: "Pure black/white · Subtle grid · Ship-first",
    swatches: ["#000000", "#ededed", "#262626"],
    styleRules: "Landing page (Vercel-inspired). Pure #000 canvas, #0a0a0a cards, crisp 1px #222 borders, stark #ededed white CTA pill. Best for cloud platforms, AI frameworks, developer products.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#000000",
          surface: "#0a0a0a",
          border: "#222222",
          fg: "#ededed",
          muted: "#888888",
          accent: "#ededed",
          accentFg: "#000000",
          heroBg: "radial-gradient(circle at 50% 0%, rgba(255,255,255,0.08), transparent 50%), #000000",
          centered: true,
          badge: "Deploy Globally",
          headline: "Build and ship without friction.",
          subheadline: "Go from idea to production URL in seconds with instant previews, edge speed, and zero config.",
          primaryCta: "Start Deploying",
          secondaryCta: "Documentation",
          sectionTitle: "Engineered for speed",
          sectionSubtitle: "Every push triggers fast, reliable builds deployed close to your users.",
          items: [
            { meta: "Edge", title: "Global CDN", body: "Low-latency delivery across regions automatically." },
            { meta: "Preview", title: "Instant branches", body: "Share live preview links before merging to production." },
            { meta: "Scale", title: "Zero ops", body: "Focus on product craft while infrastructure scales silently." },
          ],
          proofText: "Loved by developers shipping production web apps daily",
          footerNote: "Develop. Preview. Ship.",
        },
        slots
      ),
  },
  {
    id: "landing_raycast",
    name: "Raycast Command",
    category: "landing",
    referenceSite: "Raycast",
    referenceUrl: "https://raycast.com",
    vibe: "Charcoal dark · Coral glow · ⌘K launcher",
    swatches: ["#0d0d0d", "#ff6363", "#262626"],
    styleRules: "Landing page (Raycast-inspired). Deep charcoal #0d0d0d, coral-red ambient glow #ff6363, keyboard-first command launcher card. Best for productivity tools, desktop utilities, extensions.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#0d0d0d",
          surface: "#161616",
          border: "#282828",
          fg: "#ffffff",
          muted: "#a1a1aa",
          accent: "#ff6363",
          accentFg: "#0d0d0d",
          heroBg: "radial-gradient(circle at 50% 0%, rgba(255,99,99,0.22), transparent 55%), #0d0d0d",
          centered: true,
          badge: "⌘K Ready",
          headline: "Your shortcut to everything.",
          subheadline: "A blazingly fast command bar that keeps your tools, notes, and actions one keystroke away.",
          primaryCta: "Download free",
          secondaryCta: "Explore extensions",
          sectionTitle: "Built for keyboard speed",
          sectionSubtitle: "Replace context-switching with crisp, repeatable actions.",
          items: [
            { meta: "⌘ Space", title: "Instant launch", body: "Open files, workflows, and snippets in milliseconds." },
            { meta: "Store", title: "Rich extensions", body: "Connect your favorite tools with modular plugins." },
            { meta: "Custom", title: "Scriptable power", body: "Automate daily routines with clean quick-links." },
          ],
          proofText: "Designed for builders who care about every millisecond",
          footerNote: "Stay in flow.",
        },
        slots
      ),
  },
  {
    id: "landing_resend",
    name: "Resend Clarity",
    category: "landing",
    referenceSite: "Resend",
    referenceUrl: "https://resend.com",
    vibe: "Dark obsidian · Crisp editorial · Code-led",
    swatches: ["#050505", "#22d3ee", "#fafafa"],
    styleRules: "Landing page (Resend-inspired). Ultra-minimal obsidian #050505, crystal clear 3-word style headline, concise code proof block, subtle cyan accent #22d3ee. Best for email/API/infra startups.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#050505",
          surface: "#0d0d0f",
          border: "rgba(255,255,255,0.1)",
          fg: "#fafafa",
          muted: "#9ca3af",
          accent: "#22d3ee",
          accentFg: "#050505",
          heroBg: "radial-gradient(circle at 75% 20%, rgba(34,211,238,0.16), transparent 50%), #050505",
          badge: "Developer First",
          headline: "Built for developers.",
          subheadline: "The simplest way to deliver reliable, high-craft experiences to your users without fighting legacy tools.",
          primaryCta: "Get started",
          secondaryCta: "View API",
          sectionTitle: "Simple API, real craft",
          sectionSubtitle: "Clear documentation, fast testing, and transparent delivery logs.",
          items: [
            { meta: "SDK", title: "Clean integration", body: "Go live with a few lines of readable, modern code." },
            { meta: "Logs", title: "Live observability", body: "Inspect every event and troubleshoot in seconds." },
            { meta: "Design", title: "Component templates", body: "Ship responsive experiences that look great everywhere." },
          ],
          proofText: "Trusted by fast-moving engineering teams",
          footerNote: "Simple. Reliable. Developer-ready.",
          codeSnippet: `await client.send({\n  from: 'hello@brand.com',\n  to: ['user@domain.com'],\n  subject: 'Welcome aboard'\n});`,
        },
        slots
      ),
  },
  {
    id: "landing_supabase",
    name: "Supabase Emerald",
    category: "landing",
    referenceSite: "Supabase",
    referenceUrl: "https://supabase.com",
    vibe: "Deep slate · Emerald green · Modular platform",
    swatches: ["#121212", "#3ecf8e", "#ffffff"],
    styleRules: "Landing page (Supabase-inspired). Deep charcoal #121212, signature emerald #3ecf8e, modular product cards (Database, Auth, Storage). Best for backend, data, open-source platforms.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#121212",
          surface: "#1a1a1a",
          border: "#2a2a2a",
          fg: "#fafafa",
          muted: "#a3a3a3",
          accent: "#3ecf8e",
          accentFg: "#071a12",
          heroBg: "radial-gradient(circle at 50% 0%, rgba(62,207,142,0.18), transparent 55%), #121212",
          centered: true,
          badge: "Open Source",
          headline: "Build in a weekend. Scale to millions.",
          subheadline: "Start your project with a complete backend, instant APIs, authentication, and real-time updates.",
          primaryCta: "Start your project",
          secondaryCta: "Explore platform",
          sectionTitle: "Modular by design",
          sectionSubtitle: "Use one service or combine them all inside a unified dashboard.",
          items: [
            { meta: "Database", title: "Structured & fast", body: "Reliable relational data with real-time subscriptions." },
            { meta: "Auth", title: "Built-in security", body: "Protect users and data with row-level permissions." },
            { meta: "Storage", title: "Media at scale", body: "Store, transform, and serve large assets globally." },
          ],
          proofText: "Open source · No lock-in · Scales effortlessly",
          footerNote: "Start free, grow globally.",
        },
        slots
      ),
  },
  {
    id: "landing_cal",
    name: "Cal.com Clean",
    category: "landing",
    referenceSite: "Cal.com",
    referenceUrl: "https://cal.com",
    vibe: "Crisp white · Neutral borders · Transparent pricing",
    swatches: ["#ffffff", "#111827", "#f3f4f6"],
    styleRules: "Landing page (Cal.com-inspired). Crisp white #fff canvas, sharp #111827 dark CTAs, upfront free-tier cue, clean scheduling/utility aesthetic. Best for booking, SaaS, tools, agencies.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#ffffff",
          surface: "#f9fafb",
          border: "#e5e7eb",
          fg: "#111827",
          muted: "#4b5563",
          accent: "#111827",
          accentFg: "#ffffff",
          badge: "Free for individuals",
          headline: "A smarter way to schedule everything.",
          subheadline: "A clean, flexible platform that handles availability, reminders, and team routing automatically.",
          primaryCta: "Claim your link",
          secondaryCta: "See how it works",
          sectionTitle: "Simple from the first click",
          sectionSubtitle: "Connect your tools once and let automation do the rest.",
          items: [
            { meta: "Sync", title: "Real-time availability", body: "Never double-book with instant calendar sync." },
            { meta: "Teams", title: "Smart routing", body: "Assign requests fairly with round-robin rules." },
            { meta: "Open", title: "No credit card required", body: "Transparent plans built to grow with your team." },
          ],
          proofText: "Free forever for personal use · Setup in 2 minutes",
          footerNote: "Time back for what matters.",
        },
        slots
      ),
  },
  {
    id: "landing_clerk",
    name: "Clerk Segmented",
    category: "landing",
    referenceSite: "Clerk",
    referenceUrl: "https://clerk.com",
    vibe: "Soft violet/indigo · Clean UI preview · High trust",
    swatches: ["#ffffff", "#6c47ff", "#131316"],
    styleRules: "Landing page (Clerk-inspired). Crisp white surface with soft violet #6c47ff accent, sharp UI preview focus, clear segment cards. Best for auth, B2B SaaS, user management, fintech.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#fafafa",
          surface: "#ffffff",
          border: "#e4e4e7",
          fg: "#131316",
          muted: "#52525b",
          accent: "#6c47ff",
          accentFg: "#ffffff",
          heroBg: "radial-gradient(circle at 80% 10%, rgba(108,71,255,0.14), transparent 50%), #fafafa",
          badge: "Drop-in Components",
          headline: "More than just authentication.",
          subheadline: "Beautiful, customizable user flows built for modern web apps, teams, and enterprise security.",
          primaryCta: "Start building free",
          secondaryCta: "Explore UI kit",
          sectionTitle: "Built for every stage",
          sectionSubtitle: "From solo launch to enterprise multi-tenancy without rewriting your stack.",
          items: [
            { meta: "Users", title: "Effortless onboarding", body: "Polished sign-in experiences that convert on mobile and desktop." },
            { meta: "Teams", title: "Organizations built-in", body: "Roles, invites, and workspace switching out of the box." },
            { meta: "Security", title: "Session protection", body: "Modern token verification and anomaly checks enabled by default." },
          ],
          proofText: "Drop-in components ready in under 10 minutes",
          footerNote: "Identity crafted with care.",
        },
        slots
      ),
  },
  {
    id: "landing_cursor",
    name: "Cursor AI-Native",
    category: "landing",
    referenceSite: "Cursor",
    referenceUrl: "https://cursor.com",
    vibe: "Graphite dark · Silver contrast · Agentic workflow",
    swatches: ["#0b0b0c", "#e5e5e5", "#1c1c1f"],
    styleRules: "Landing page (Cursor-inspired). Sleek graphite dark #0b0b0c, crisp silver/white contrast, subtle warm highlights, code/editor proof box. Best for AI products, copilots, coding tools.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#0b0b0c",
          surface: "#141416",
          border: "#26262a",
          fg: "#f4f4f5",
          muted: "#9a9aa2",
          accent: "#f4f4f5",
          accentFg: "#0b0b0c",
          heroBg: "radial-gradient(circle at 25% 20%, rgba(255,255,255,0.08), transparent 45%), #0b0b0c",
          badge: "AI-Native Workflow",
          headline: "The intelligent way to create.",
          subheadline: "Collaborate with context-aware intelligence that understands your entire project and ships faster with you.",
          primaryCta: "Try it free",
          secondaryCta: "See demo",
          sectionTitle: "Intelligence inside every step",
          sectionSubtitle: "Designed to feel instantaneous, natural, and deeply aware of your context.",
          items: [
            { meta: "Context", title: "Whole-project memory", body: "Understands relationships across files and goals automatically." },
            { meta: "Speed", title: "One-keystroke edits", body: "Generate, refine, and verify changes without breaking flow." },
            { meta: "Control", title: "Always transparent", body: "Review clean diffs before anything goes live." },
          ],
          proofText: "Built for creators, engineers, and product teams",
          footerNote: "Made for extraordinary speed.",
          codeSnippet: `> "Add responsive pricing cards with billing toggle"\n✓ Updated index.html\n✓ Verified mobile layout (375px)\n✓ Ready to preview live`,
        },
        slots
      ),
  },
  {
    id: "landing_posthog",
    name: "PostHog Brutal Pop",
    category: "landing",
    referenceSite: "PostHog",
    referenceUrl: "https://posthog.com",
    vibe: "Warm cream · Hard black borders · Acid yellow pop",
    swatches: ["#f5f3ea", "#000000", "#facc15"],
    styleRules: "Landing page (PostHog-inspired). Warm cream paper #f5f3ea, bold 3px solid black borders, hard offset drop shadows, vivid yellow accent #facc15, witty human voice. Best for indie apps, bold SaaS, creative tools.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#f5f3ea",
          surface: "#ffffff",
          border: "#000000",
          fg: "#000000",
          muted: "#3f3f46",
          accent: "#facc15",
          accentFg: "#000000",
          brutalist: true,
          badge: "No Fluff",
          headline: "Build products people actually love.",
          subheadline: "Honest tools, sharp insights, and zero boring corporate jargon. Everything you need in one place.",
          primaryCta: "Try it free",
          secondaryCta: "Why us",
          sectionTitle: "Why teams switch",
          sectionSubtitle: "Transparent pricing, generous free tier, and unmistakable personality.",
          items: [
            { meta: "Honest", title: "Clear metrics", body: "See what actually moves the needle without guessing." },
            { meta: "Fast", title: "Zero setup drama", body: "Ship in minutes and tweak as you learn." },
            { meta: "Bold", title: "Distinct voice", body: "Stand out from cookie-cutter templates everywhere." },
          ],
          proofText: "Zero credit card needed · Generous free plan",
          footerNote: "Made with zero boring vibes.",
        },
        slots
      ),
  },

  // -------------------- 10 BEST 3D WEBSITES --------------------
  {
    id: "3d_lusion",
    name: "Lusion Fluid Torus",
    category: "3d",
    referenceSite: "Lusion",
    referenceUrl: "https://lusion.co",
    vibe: "3D Three.js · Iridescent torus knot · Cyan rim",
    swatches: ["#05070e", "#38bdf8", "#e0f2fe"],
    is3D: true,
    styleRules: "3D website (Lusion-inspired). Interactive glossy WebGL torus knot with clearcoat PBR shader, cyan rim light #38bdf8, deep navy void #05070e, mouse parallax + scroll orbit. Best for creative agencies, AI labs, futuristic launches.",
    starterHtml: (appName, slots) =>
      make3DStarter(
        appName,
        {
          bg: "#05070e",
          fg: "#e0f2fe",
          muted: "#94a3b8",
          accent: "#38bdf8",
          accentHex: "0x38bdf8",
          geometryCode: "const mesh = new THREE.Mesh(new THREE.TorusKnotGeometry(1.15, 0.34, 160, 36), new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, metalness: 0.22, roughness: 0.12, clearcoat: 1.0, clearcoatRoughness: 0.08 }));",
          eyebrow: "Interactive WebGL",
          headline: "Fluid worlds built for the web.",
          subheadline: "Real-time Three.js PBR sculpture reacting smoothly to cursor parallax and scroll depth at 60fps.",
          primaryCta: "Explore 3D",
          secondaryCta: "Scroll to orbit",
          sectionTitle: "Motion with physical weight",
          sectionSubtitle: "Every frame blends crisp typography with real-time WebGL lighting.",
          items: [
            { meta: "PBR", title: "Clearcoat shaders", body: "Physical reflections driven by 3-point studio lighting." },
            { meta: "Scroll", title: "Camera choreography", body: "Smooth scroll-linked rotation and depth transitions." },
            { meta: "60fps", title: "Capped DPR", body: "Crisp visuals on Retina screens without melting mobile GPUs." },
          ],
          proofText: "Interactive Three.js · Graceful WebGL fallback",
          footerNote: "Real-time 3D digital craft.",
        },
        slots
      ),
  },
  {
    id: "3d_bruno_simon",
    name: "Bruno Simon Toy World",
    category: "3d",
    referenceSite: "Bruno Simon",
    referenceUrl: "https://bruno-simon.com",
    vibe: "3D Three.js · Warm terracotta blocks · Playful",
    swatches: ["#1a110d", "#fb923c", "#fff7ed"],
    is3D: true,
    styleRules: "3D website (Bruno Simon-inspired). Playful low-poly floating 3D sculpture cluster on warm dark espresso #1a110d with tangerine accent #fb923c. Best for developer portfolios, indie games, creative builders.",
    starterHtml: (appName, slots) =>
      make3DStarter(
        appName,
        {
          bg: "#1a110d",
          fg: "#fff7ed",
          muted: "#fdba74",
          accent: "#fb923c",
          accentHex: "0xfb923c",
          geometryCode: "const mesh = new THREE.Group(); const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.2,1.2,1.2), new THREE.MeshStandardMaterial({color:0xfb923c,roughness:0.35})); b1.rotation.set(0.4,0.5,0); const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65), new THREE.MeshStandardMaterial({color:0xfef08a,roughness:0.3})); b2.position.set(1.4,0.7,-0.4); mesh.add(b1,b2);",
          eyebrow: "Playful Portfolio",
          headline: "Explore a world I built.",
          subheadline: "A playful interactive 3D showcase where creativity meets crisp engineering.",
          primaryCta: "See projects",
          secondaryCta: "Scroll down",
          sectionTitle: "Selected experiments",
          sectionSubtitle: "Built to be clicked, rotated, and remembered.",
          items: [
            { meta: "01", title: "Interactive 3D", body: "Tactile objects floating in a live WebGL sandbox." },
            { meta: "02", title: "Creative code", body: "Custom geometry, lighting, and fluid motion." },
            { meta: "03", title: "Playful UX", body: "Unforgettable navigation that breaks boring grids." },
          ],
          proofText: "Mouse parallax · Scroll-linked physics feel",
          footerNote: "Made for curious minds.",
        },
        slots
      ),
  },
  {
    id: "3d_active_theory",
    name: "Active Theory Lattice",
    category: "3d",
    referenceSite: "Active Theory",
    referenceUrl: "https://activetheory.net",
    vibe: "3D Three.js · Emerald cyber lattice · Futuristic",
    swatches: ["#030908", "#34d399", "#ecfdf5"],
    is3D: true,
    styleRules: "3D website (Active Theory-inspired). Dark matrix charcoal #030908 with glowing emerald wireframe torus #34d399 and deep particle field. Best for Web3, cyber, audio-visual, tech showcases.",
    starterHtml: (appName, slots) =>
      make3DStarter(
        appName,
        {
          bg: "#030908",
          fg: "#ecfdf5",
          muted: "#9ca3af",
          accent: "#34d399",
          accentHex: "0x34d399",
          geometryCode: "const mesh = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.48, 20, 56), new THREE.MeshBasicMaterial({ color: 0x34d399, wireframe: true }));",
          eyebrow: "WebGL Engine",
          headline: "Digital worlds at light speed.",
          subheadline: "Wireframe WebGL architecture engineered for ultra-fast interactive experiences across desktop and mobile.",
          primaryCta: "Enter space",
          secondaryCta: "Inspect grid",
          sectionTitle: "Precision geometry",
          sectionSubtitle: "Lightweight shaders paired with crisp technical typography.",
          items: [
            { meta: "Grid", title: "Wireframe clarity", body: "Minimal polygon overhead with unmistakable spatial depth." },
            { meta: "Sync", title: "Live responsiveness", body: "Camera responds instantly to cursor and scroll velocity." },
            { meta: "Core", title: "Cross-device ready", body: "Adaptive pixel ratio keeps frame rates silky smooth." },
          ],
          proofText: "Lightweight WebGL · Zero heavy textures",
          footerNote: "Interactive digital production.",
        },
        slots
      ),
  },
  {
    id: "3d_igloo",
    name: "Igloo Crystal Realm",
    category: "3d",
    referenceSite: "Igloo Inc.",
    referenceUrl: "https://igloo.inc",
    vibe: "3D Three.js · Arctic crystal icosahedron · Glass",
    swatches: ["#070b14", "#bae6fd", "#f0f9ff"],
    is3D: true,
    styleRules: "3D website (Igloo Inc.-inspired). Atmospheric arctic slate #070b14, faceted glass-chrome icosahedron with icy sky rim light #bae6fd. Best for brand worlds, collectibles, design studios.",
    starterHtml: (appName, slots) =>
      make3DStarter(
        appName,
        {
          bg: "#070b14",
          fg: "#f0f9ff",
          muted: "#cbd5e1",
          accent: "#bae6fd",
          accentHex: "0xbae6fd",
          geometryCode: "const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, metalness: 0.3, roughness: 0.08, flatShading: true, clearcoat: 1 }));",
          eyebrow: "Arctic Spatial",
          headline: "Crafted in crystalline depth.",
          subheadline: "Atmospheric 3D storytelling combining faceted geometry, icy lighting, and serene editorial clarity.",
          primaryCta: "Explore world",
          secondaryCta: "Discover more",
          sectionTitle: "Atmosphere first",
          sectionSubtitle: "Restrained palettes and sculptural lighting create instant immersion.",
          items: [
            { meta: "Form", title: "Faceted crystal", body: "Sharp low-poly planes catch specular light from every angle." },
            { meta: "Mood", title: "Cool minimalism", body: "Generous negative space lets the hero sculpture breathe." },
            { meta: "UX", title: "Accessible DOM", body: "Crisp HTML text stays sharp and selectable above WebGL." },
          ],
          proofText: "Three.js Physical Material · Smooth scroll camera",
          footerNote: "Quiet spatial luxury.",
        },
        slots
      ),
  },
  {
    id: "3d_lando_norris",
    name: "Lando Kinetic Rings",
    category: "3d",
    referenceSite: "Lando Norris",
    referenceUrl: "https://landonorris.com",
    vibe: "3D Three.js · High-voltage lime · Motorsport speed",
    swatches: ["#090a07", "#d2ff00", "#ffffff"],
    is3D: true,
    styleRules: "3D website (Lando Norris-inspired). Obsidian motorsport black #090a07, electric neon-lime #d2ff00 concentric dynamic 3D rings, high-energy typography. Best for athletes, streetwear, launches.",
    starterHtml: (appName, slots) =>
      make3DStarter(
        appName,
        {
          bg: "#090a07",
          fg: "#f7fee7",
          muted: "#a3a3a3",
          accent: "#d2ff00",
          accentHex: "0xd2ff00",
          geometryCode: "const mesh = new THREE.Group(); const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.5,0.12,20,80), new THREE.MeshStandardMaterial({color:0xd2ff00,metalness:0.6,roughness:0.2})); const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.05,0.09,20,64), new THREE.MeshStandardMaterial({color:0xffffff,metalness:0.8,roughness:0.15})); r2.rotation.x = Math.PI/2.3; mesh.add(r1,r2);",
          eyebrow: "High Velocity",
          headline: "Built for full throttle.",
          subheadline: "Dynamic kinetic 3D rings and razor-sharp contrast capturing pure speed and personality.",
          primaryCta: "Enter pit lane",
          secondaryCta: "See highlights",
          sectionTitle: "Performance culture",
          sectionSubtitle: "Bold motion, zero clutter, unmistakable identity.",
          items: [
            { meta: "01", title: "Kinetic energy", body: "Concentric orbital rings accelerate smoothly with scroll." },
            { meta: "02", title: "Sharp contrast", body: "Volt lime meets matte obsidian for instant recall." },
            { meta: "03", title: "Mobile tuned", body: "Fast loading across phones and desktop monitors." },
          ],
          proofText: "Awwwards-inspired kinetic web design",
          footerNote: "Always chasing the next tenth.",
        },
        slots
      ),
  },
  {
    id: "3d_cartier",
    name: "Cartier Gold Gyro",
    category: "3d",
    referenceSite: "Cartier",
    referenceUrl: "https://cartier.com",
    vibe: "3D Three.js · Champagne gold rings · Luxury macro",
    swatches: ["#0a0705", "#eab308", "#fefce8"],
    is3D: true,
    styleRules: "3D website (Cartier-inspired). Deep velvet espresso black #0a0705, gleaming metallic gold mechanical rings #eab308, refined luxury spacing. Best for jewelry, watches, luxury brands, fintech.",
    starterHtml: (appName, slots) =>
      make3DStarter(
        appName,
        {
          bg: "#0a0705",
          fg: "#fefce8",
          muted: "#d6d3d1",
          accent: "#e8c9a8",
          accentHex: "0xe8c9a8",
          geometryCode: "const mesh = new THREE.Group(); const gMat = new THREE.MeshStandardMaterial({color:0xe8c9a8,metalness:0.95,roughness:0.16}); const outer = new THREE.Mesh(new THREE.TorusGeometry(1.45,0.16,28,96), gMat); const inner = new THREE.Mesh(new THREE.TorusGeometry(0.95,0.12,24,72), gMat); inner.rotation.y = Math.PI/2; mesh.add(outer, inner);",
          eyebrow: "Atelier Edition",
          headline: "Timeless form in motion.",
          subheadline: "Precision-crafted metallic rings illuminated by warm studio rim lighting in real-time WebGL.",
          primaryCta: "Discover piece",
          secondaryCta: "Explore craft",
          sectionTitle: "Mastery in every detail",
          sectionSubtitle: "Quiet luxury backed by tactile reflections and poised typography.",
          items: [
            { meta: "Metal", title: "Brushed gold finish", body: "High metalness PBR material catches soft directional highlights." },
            { meta: "Light", title: "Three-point studio", body: "Warm champagne rim light separates geometry from velvet black." },
            { meta: "Poise", title: "Editorial pacing", body: "Generous vertical scroll turns browsing into an exhibition." },
          ],
          proofText: "Luxury macro 3D · Real-time reflections",
          footerNote: "Crafted to endure.",
        },
        slots
      ),
  },
  {
    id: "3d_shopify_globe",
    name: "Shopify Data Globe",
    category: "3d",
    referenceSite: "Shopify Globe",
    referenceUrl: "https://shopify.com",
    vibe: "3D Three.js · Connected wireframe globe · Teal",
    swatches: ["#040b0e", "#2dd4bf", "#f0fdfa"],
    is3D: true,
    styleRules: "3D website (Shopify Live Globe-inspired). Deep oceanic black #040b0e, glowing teal latitude/longitude sphere #2dd4bf with orbiting data ring. Best for global platforms, logistics, SaaS metrics.",
    starterHtml: (appName, slots) =>
      make3DStarter(
        appName,
        {
          bg: "#040b0e",
          fg: "#f0fdfa",
          muted: "#99f6e4",
          accent: "#2dd4bf",
          accentHex: "0x2dd4bf",
          geometryCode: "const mesh = new THREE.Group(); const globe = new THREE.Mesh(new THREE.SphereGeometry(1.45, 28, 22), new THREE.MeshBasicMaterial({color:0x2dd4bf,wireframe:true,transparent:true,opacity:0.65})); const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9,0.03,12,80), new THREE.MeshStandardMaterial({color:0xffffff,metalness:0.8,roughness:0.2})); ring.rotation.x = 1.15; mesh.add(globe, ring);",
          eyebrow: "Live Global Network",
          headline: "Commerce without borders.",
          subheadline: "An interactive 3D global network visualizing reach, speed, and real-time connections across continents.",
          primaryCta: "Launch global",
          secondaryCta: "View network",
          sectionTitle: "Every market, one platform",
          sectionSubtitle: "Designed to handle global scale with effortless clarity.",
          items: [
            { meta: "Reach", title: "170+ regions", body: "Localized experiences served close to every customer." },
            { meta: "Speed", title: "Real-time pulse", body: "Instant feedback across orders, traffic, and analytics." },
            { meta: "Scale", title: "Built for peaks", body: "Smooth performance from first launch to global surges." },
          ],
          proofText: "Interactive WebGL globe · Smooth orbit response",
          footerNote: "Connecting creators everywhere.",
        },
        slots
      ),
  },
  {
    id: "3d_spline_glass",
    name: "Spline Violet Orbs",
    category: "3d",
    referenceSite: "Spline",
    referenceUrl: "https://spline.design",
    vibe: "3D Three.js · Metallic chrome orb · Violet aura",
    swatches: ["#090512", "#a78bfa", "#f5f3ff"],
    is3D: true,
    styleRules: "3D website (Spline-inspired). Deep obsidian-violet #090512, smooth metallic chrome sphere cluster with soft lavender rim light #a78bfa. Best for design tools, AI products, modern startups.",
    starterHtml: (appName, slots) =>
      make3DStarter(
        appName,
        {
          bg: "#090512",
          fg: "#f5f3ff",
          muted: "#c4b5fd",
          accent: "#a78bfa",
          accentHex: "0xa78bfa",
          geometryCode: "const mesh = new THREE.Group(); const main = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 5), new THREE.MeshStandardMaterial({color:0xe5e7eb,metalness:0.9,roughness:0.14})); const sat = new THREE.Mesh(new THREE.SphereGeometry(0.45,32,32), new THREE.MeshPhysicalMaterial({color:0xa78bfa,metalness:0.2,roughness:0.1,clearcoat:1})); sat.position.set(1.55,0.85,0.2); mesh.add(main, sat);",
          eyebrow: "Spatial Design",
          headline: "Design in three dimensions.",
          subheadline: "Soft lighting, liquid chrome surfaces, and frosted glass cards crafted directly for the browser.",
          primaryCta: "Start creating",
          secondaryCta: "Explore scenes",
          sectionTitle: "Tactile web experiences",
          sectionSubtitle: "Bring warmth and depth to modern product storytelling.",
          items: [
            { meta: "Surface", title: "Liquid chrome", body: "Balanced roughness and metalness give believable reflections." },
            { meta: "UI", title: "Frosted overlays", body: "Crisp backdrop-blur cards keep text ultra-readable." },
            { meta: "Flow", title: "Responsive depth", body: "Works seamlessly across desktop, tablet, and mobile." },
          ],
          proofText: "Three.js PBR lighting · Interactive cursor parallax",
          footerNote: "Interactive beauty, zero bloat.",
        },
        slots
      ),
  },
  {
    id: "3d_disc_archive",
    name: "DISC™ Spatial Vinyl",
    category: "3d",
    referenceSite: "DISC™ Archive",
    referenceUrl: "https://awwwards.com",
    vibe: "3D Three.js · Silver spinning disc · Rose rim",
    swatches: ["#0d090e", "#f472b6", "#fdf2f8"],
    is3D: true,
    styleRules: "3D website (DISC™ 3D Archive-inspired). Dark plum-black #0d090e, sleek rotating metallic disc/ring sculpture with rose-pink accent #f472b6. Best for music, podcasts, archives, media apps.",
    starterHtml: (appName, slots) =>
      make3DStarter(
        appName,
        {
          bg: "#0d090e",
          fg: "#fdf2f8",
          muted: "#fbcfe8",
          accent: "#f472b6",
          accentHex: "0xf472b6",
          geometryCode: "const mesh = new THREE.Group(); const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.65,1.65,0.08,64), new THREE.MeshStandardMaterial({color:0xf3f4f6,metalness:0.95,roughness:0.2})); disc.rotation.x = 1.1; const hole = new THREE.Mesh(new THREE.TorusGeometry(0.45,0.08,20,48), new THREE.MeshStandardMaterial({color:0xf472b6,metalness:0.5,roughness:0.2})); hole.rotation.x = 1.1; mesh.add(disc, hole);",
          eyebrow: "Spatial Archive",
          headline: "Physical nostalgia, live in 3D.",
          subheadline: "Browse albums, stories, and curated collections inside an interactive spinning archive.",
          primaryCta: "Open archive",
          secondaryCta: "Browse tracks",
          sectionTitle: "Curated tactile media",
          sectionSubtitle: "Every release feels like holding something real in your hands.",
          items: [
            { meta: "Track 01", title: "Metallic sheen", body: "Reflective disc geometry glides with your cursor." },
            { meta: "Track 02", title: "Smooth motion", body: "Pause or resume the turntable with one click." },
            { meta: "Track 03", title: "Editorial notes", body: "Clean glass cards showcase metadata clearly." },
          ],
          proofText: "Retro-spatial WebGL · Accessible overlay",
          footerNote: "Press play on the future.",
        },
        slots
      ),
  },
  {
    id: "3d_oryzo_ai",
    name: "Oryzo AI Sculpture",
    category: "3d",
    referenceSite: "Oryzo AI",
    referenceUrl: "https://awwwards.com",
    vibe: "3D Three.js · Amber neural knot · Deep obsidian",
    swatches: ["#0c0704", "#fbbf24", "#fffbeb"],
    is3D: true,
    styleRules: "3D website (Oryzo AI-inspired). Deep obsidian espresso #0c0704, warm amber-gold sculptural torus #fbbf24 with crisp directional + rim lighting. Best for AI platforms, robotics, deep-tech launches.",
    starterHtml: (appName, slots) =>
      make3DStarter(
        appName,
        {
          bg: "#0c0704",
          fg: "#fffbeb",
          muted: "#fde68a",
          accent: "#fbbf24",
          accentHex: "0xfbbf24",
          geometryCode: "const mesh = new THREE.Mesh(new THREE.TorusKnotGeometry(1.1, 0.28, 140, 28, 3, 5), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.2 }));",
          eyebrow: "Applied Intelligence",
          headline: "Built to stand out.",
          subheadline: "A warm, futuristic 3D presence that gives AI and deep-tech brands instant credibility and craft.",
          primaryCta: "Explore AI",
          secondaryCta: "Scroll down",
          sectionTitle: "Tactile AI aesthetics",
          sectionSubtitle: "Move beyond generic purple gradients with sculptural lighting and precision.",
          items: [
            { meta: "Core", title: "Neural sculpture", body: "Harmonic torus-knot geometry symbolizes connected intelligence." },
            { meta: "Tone", title: "Warm obsidian", body: "Amber gold on deep espresso feels unmistakably elevated." },
            { meta: "Speed", title: "Instant render", body: "Pure procedural Three.js with zero heavy 3D downloads." },
          ],
          proofText: "Zero external model lag · Instant 60fps",
          footerNote: "Intelligence with taste.",
        },
        slots
      ),
  },

  // -------------------- 10 BEST NORMAL WEBSITES --------------------
  {
    id: "normal_apple",
    name: "Apple Minimalist",
    category: "normal",
    referenceSite: "Apple",
    referenceUrl: "https://apple.com",
    vibe: "Titanium black · Massive centered type · Pure clarity",
    swatches: ["#000000", "#2997ff", "#f5f5f7"],
    styleRules: "Normal website (Apple-inspired). Pure black #000, titanium silver #f5f5f7, whisper-quiet #86868b subcopy, clean blue link CTA #2997ff. Best for hardware, flagship products, clean brand sites.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#000000",
          surface: "#111113",
          border: "#262629",
          fg: "#f5f5f7",
          muted: "#86868b",
          accent: "#2997ff",
          accentFg: "#ffffff",
          centered: true,
          badge: "Pro Edition",
          headline: "Designed to disappear. Built to endure.",
          subheadline: "So light. So capable. So unmistakably simple from the very first moment.",
          primaryCta: "Learn more",
          secondaryCta: "View specs",
          sectionTitle: "Precision in every detail",
          sectionSubtitle: "Thoughtful engineering paired with effortless everyday usability.",
          items: [
            { meta: "Display", title: "Crisp clarity", body: "Balanced contrast and sharp hierarchy built for long reading." },
            { meta: "Speed", title: "Effortless flow", body: "Instant transitions without visual clutter or distraction." },
            { meta: "Craft", title: "Made to last", body: "Timeless minimalism that ages gracefully." },
          ],
          proofText: "Engineered with obsessive attention to detail",
          footerNote: "Simplicity is the ultimate sophistication.",
        },
        slots
      ),
  },
  {
    id: "normal_notion",
    name: "Notion Calm Docs",
    category: "normal",
    referenceSite: "Notion",
    referenceUrl: "https://notion.so",
    vibe: "Crisp white · Warm ink · Organized clarity",
    swatches: ["#ffffff", "#191918", "#2383e2"],
    styleRules: "Normal website (Notion-inspired). Pure white #fff canvas, warm charcoal #191918, soft neutral cards #f7f6f3, cobalt CTA #2383e2. Best for docs, wikis, schools, productivity, blogs.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#ffffff",
          surface: "#f7f6f3",
          border: "#e9e8e4",
          fg: "#191918",
          muted: "#62605d",
          accent: "#2383e2",
          accentFg: "#ffffff",
          centered: true,
          badge: "Connected Workspace",
          headline: "Write, plan, organize.",
          subheadline: "Keep your notes, projects, and team knowledge connected inside one calm, distraction-free space.",
          primaryCta: "Get started free",
          secondaryCta: "Explore templates",
          sectionTitle: "One calm home for your work",
          sectionSubtitle: "Flexible enough for personal notes, structured enough for whole teams.",
          items: [
            { meta: "Docs", title: "Clean writing", body: "Simple pages that link seamlessly across topics." },
            { meta: "Projects", title: "Clear milestones", body: "Track progress without endless status meetings." },
            { meta: "Wiki", title: "Shared knowledge", body: "One reliable source of truth everyone can search." },
          ],
          proofText: "Calm design built for focus and clarity",
          footerNote: "Organize your thinking.",
        },
        slots
      ),
  },
  {
    id: "normal_airbnb",
    name: "Airbnb Warm Discovery",
    category: "normal",
    referenceSite: "Airbnb",
    referenceUrl: "https://airbnb.com",
    vibe: "Editorial white · Coral rose accent · Rounded cards",
    swatches: ["#ffffff", "#ff385c", "#222222"],
    styleRules: "Normal website (Airbnb-inspired). Clean bright white #fff, warm charcoal #222, signature coral-rose #ff385c accent, generous rounded cards. Best for marketplaces, travel, hospitality, local businesses.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#ffffff",
          surface: "#f7f7f7",
          border: "#ebebeb",
          fg: "#222222",
          muted: "#717171",
          accent: "#ff385c",
          accentFg: "#ffffff",
          badge: "Discover",
          headline: "Find places worth remembering.",
          subheadline: "Curated experiences, warm storytelling, and effortless discovery tailored around real people.",
          primaryCta: "Start exploring",
          secondaryCta: "How it works",
          sectionTitle: "Popular highlights",
          sectionSubtitle: "Handpicked choices ready to explore on desktop or mobile.",
          items: [
            { meta: "Featured", title: "Curated picks", body: "Quality spaces reviewed by a trusted community." },
            { meta: "Flexible", title: "Simple booking", body: "Transparent details and instant confirmation." },
            { meta: "Global", title: "Everywhere you go", body: "Consistent hospitality wherever curiosity takes you." },
          ],
          proofText: "Trusted by millions of explorers worldwide",
          footerNote: "Belong anywhere.",
        },
        slots
      ),
  },
  {
    id: "normal_arc",
    name: "Arc Vibrant Manifesto",
    category: "normal",
    referenceSite: "Arc",
    referenceUrl: "https://arc.net",
    vibe: "Soft lavender cream · Electric indigo · Bold energy",
    swatches: ["#f4f1ff", "#4f46e5", "#1e1b4b"],
    styleRules: "Normal website (Arc-inspired). Playful warm lavender canvas #f4f1ff, deep ink #1e1b4b, electric indigo CTA #4f46e5, expressive brand personality. Best for consumer apps, communities, creator products.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#f4f1ff",
          surface: "#ffffff",
          border: "#e0d7ff",
          fg: "#1e1b4b",
          muted: "#4c4775",
          accent: "#4f46e5",
          accentFg: "#ffffff",
          heroBg: "linear-gradient(160deg,#ede9fe 0%,#fdf2f8 55%,#eff6ff 100%)",
          centered: true,
          badge: "A Fresh Start",
          headline: "A calmer, brighter way online.",
          subheadline: "Thoughtfully designed to feel personal, playful, and genuinely refreshing every single day.",
          primaryCta: "Try it today",
          secondaryCta: "Read our story",
          sectionTitle: "Made for humans, not tabs",
          sectionSubtitle: "Little details that turn everyday habits into something joyful.",
          items: [
            { meta: "Tidy", title: "Organized by default", body: "Keep your favorite spaces clean without constant sorting." },
            { meta: "Expressive", title: "Your own style", body: "Warm colors and crisp typography tuned to your taste." },
            { meta: "Fast", title: "Light on your mind", body: "Less noise means more room for real ideas." },
          ],
          proofText: "Designed with personality and care",
          footerNote: "Welcome to a better web.",
        },
        slots
      ),
  },
  {
    id: "normal_pitch",
    name: "Pitch Editorial Dark",
    category: "normal",
    referenceSite: "Pitch",
    referenceUrl: "https://pitch.com",
    vibe: "Deep violet-slate · Refined contrast · Presentation",
    swatches: ["#0f0a1a", "#7c3aed", "#f5f3ff"],
    styleRules: "Normal website (Pitch-inspired). Deep plum-slate #0f0a1a, crisp violet accent #7c3aed, editorial alignment and modern deck polish. Best for creative agencies, slide/content tools, startups.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#0f0a1a",
          surface: "#1a132b",
          border: "#2e224d",
          fg: "#f5f3ff",
          muted: "#b8a8db",
          accent: "#7c3aed",
          accentFg: "#ffffff",
          heroBg: "radial-gradient(circle at 80% 15%, rgba(124,58,237,0.28), transparent 55%), #0f0a1a",
          badge: "Editorial Craft",
          headline: "Win every room with clarity.",
          subheadline: "Craft polished stories, decks, and ideas that look like they came straight from a design studio.",
          primaryCta: "Start creating",
          secondaryCta: "See examples",
          sectionTitle: "Designed to impress",
          sectionSubtitle: "Smart layouts keep every section balanced and effortlessly readable.",
          items: [
            { meta: "Style", title: "Studio-grade polish", body: "Clean typography and harmonious spacing out of the box." },
            { meta: "Team", title: "Seamless collaboration", body: "Share drafts and finalize ideas together in real time." },
            { meta: "Impact", title: "Clear storytelling", body: "Guide attention smoothly from problem to takeaway." },
          ],
          proofText: "Built for teams that care about presentation",
          footerNote: "Tell stories that stick.",
        },
        slots
      ),
  },
  {
    id: "normal_loom",
    name: "Loom Direct Value",
    category: "normal",
    referenceSite: "Loom",
    referenceUrl: "https://loom.com",
    vibe: "Crisp white · Indigo-blue · Friendly demo-first",
    swatches: ["#ffffff", "#625df5", "#1b1c2e"],
    styleRules: "Normal website (Loom-inspired). Friendly crisp white #fff, soft slate ink #1b1c2e, vibrant iris-indigo #625df5, immediate value clarity. Best for education, courses, communication, SaaS.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#ffffff",
          surface: "#f5f5ff",
          border: "#e2e1fc",
          fg: "#1b1c2e",
          muted: "#585a73",
          accent: "#625df5",
          accentFg: "#ffffff",
          badge: "Show, Don't Tell",
          headline: "One clear message beats ten meetings.",
          subheadline: "Share updates, walkthroughs, and ideas quickly so everyone stays aligned without filling calendars.",
          primaryCta: "Get started free",
          secondaryCta: "Watch overview",
          sectionTitle: "Clearer communication daily",
          sectionSubtitle: "Move faster with async clarity built for modern teams.",
          items: [
            { meta: "Quick", title: "Instant sharing", body: "Record or write once and drop a clean link anywhere." },
            { meta: "Clear", title: "Rich context", body: "Walk through details visually so nothing gets lost." },
            { meta: "Async", title: "Respect everyone's time", body: "Let teammates catch up when it works best for them." },
          ],
          proofText: "Simple enough for anyone to use on day one",
          footerNote: "Communicate with clarity.",
        },
        slots
      ),
  },
  {
    id: "normal_framer",
    name: "Framer Neo-Editorial",
    category: "normal",
    referenceSite: "Framer",
    referenceUrl: "https://framer.com",
    vibe: "Warm paper · Swiss serif · Burnt orange accent",
    swatches: ["#f4f2ec", "#111111", "#d94f2b"],
    styleRules: "Normal website (Framer Neo-Editorial). Warm off-white paper #f4f2ec, stark black ink #111, burnt-orange editorial accent #d94f2b, classic serif display type. Best for studios, magazines, portfolios, architecture.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#f4f2ec",
          surface: "#ece9e0",
          border: "#111111",
          fg: "#111111",
          muted: "#4b4942",
          accent: "#d94f2b",
          accentFg: "#ffffff",
          font: 'Georgia, "Times New Roman", serif',
          mono: true,
          badge: "Issue 01 — 2026",
          headline: "Crafted for bold, lasting ideas.",
          subheadline: "An editorial digital home pairing timeless serif typography with calm modern structure.",
          primaryCta: "Explore work",
          secondaryCta: "Read journal",
          sectionTitle: "Selected chapters",
          sectionSubtitle: "Stories, case studies, and craft told with restraint and rhythm.",
          items: [
            { meta: "Chapter I", title: "Timeless typography", body: "Expressive display headlines balanced with calm margins." },
            { meta: "Chapter II", title: "Warm materiality", body: "Soft paper tones feel inviting compared to sterile white." },
            { meta: "Chapter III", title: "Deliberate rhythm", body: "Hairline rules guide readers cleanly down the page." },
          ],
          proofText: "Independent editorial design · Built for longevity",
          footerNote: "Form follows meaning.",
        },
        slots
      ),
  },
  {
    id: "normal_intercom",
    name: "Intercom Corporate",
    category: "normal",
    referenceSite: "Intercom",
    referenceUrl: "https://intercom.com",
    vibe: "Clean neutral · Trustworthy blue · Structured B2B",
    swatches: ["#f8f9fb", "#2563eb", "#0f172a"],
    styleRules: "Normal website (Intercom-inspired). Balanced corporate neutral #f8f9fb, deep slate ink #0f172a, confident blue #2563eb, friendly structured B2B layout. Best for company websites, support, consulting, services.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#f8f9fb",
          surface: "#ffffff",
          border: "#e2e8f0",
          fg: "#0f172a",
          muted: "#475569",
          accent: "#2563eb",
          accentFg: "#ffffff",
          badge: "Customer First",
          headline: "Support that feels genuinely human.",
          subheadline: "Deliver faster answers, build lasting trust, and help every customer succeed effortlessly.",
          primaryCta: "Book a demo",
          secondaryCta: "Learn more",
          sectionTitle: "Everything your team needs",
          sectionSubtitle: "A reliable foundation built for growing organizations.",
          items: [
            { meta: "Service", title: "Fast resolution", body: "Keep conversations organized and respond in seconds." },
            { meta: "Scale", title: "Smart automation", body: "Handle routine requests while keeping a human touch." },
            { meta: "Insight", title: "Clear reporting", body: "Track satisfaction and improve continuously." },
          ],
          proofText: "Built for dependable corporate operations",
          footerNote: "Trusted partnerships at every scale.",
        },
        slots
      ),
  },
  {
    id: "normal_duolingo",
    name: "Duolingo Friendly",
    category: "normal",
    referenceSite: "Duolingo",
    referenceUrl: "https://duolingo.com",
    vibe: "Bright white · Cheerful green · Friendly rounded",
    swatches: ["#ffffff", "#58cc02", "#1f2937"],
    styleRules: "Normal website (Duolingo-inspired). Bright friendly white #fff, vibrant green #58cc02, dark charcoal ink #1f2937, joyful rounded simplicity. Best for education, learning apps, fitness, habits.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#ffffff",
          surface: "#f7fee7",
          border: "#d9f99d",
          fg: "#1f2937",
          muted: "#4b5563",
          accent: "#58cc02",
          accentFg: "#ffffff",
          centered: true,
          badge: "Fun & Effective",
          headline: "The fun, easy way to learn daily.",
          subheadline: "Build real habits with bite-sized lessons, instant feedback, and steady motivation that actually sticks.",
          primaryCta: "Get started",
          secondaryCta: "See how it works",
          sectionTitle: "Why learners keep coming back",
          sectionSubtitle: "Short, rewarding sessions designed for busy schedules.",
          items: [
            { meta: "Daily", title: "Bite-sized progress", body: "Five focused minutes a day beats cramming once a week." },
            { meta: "Playful", title: "Stay motivated", body: "Clear streaks and milestones celebrate every win." },
            { meta: "Smart", title: "Adapts to you", body: "Practice what needs love and skip what you already know." },
          ],
          proofText: "Free to start · Loved by curious learners everywhere",
          footerNote: "Keep your streak alive.",
        },
        slots
      ),
  },
  {
    id: "normal_spotify",
    name: "Spotify Dark Hub",
    category: "normal",
    referenceSite: "Spotify",
    referenceUrl: "https://spotify.com",
    vibe: "Charcoal black · Signature green · Media cards",
    swatches: ["#121212", "#1db954", "#ffffff"],
    styleRules: "Normal website (Spotify-inspired). Rich dark #121212 canvas, #181818 elevated cards, unmistakable green accent #1db954, bold media-hub aesthetic. Best for music, podcasts, video, streaming, communities.",
    starterHtml: (appName, slots) =>
      renderStandardSite(
        appName,
        {
          bg: "#121212",
          surface: "#181818",
          border: "#282828",
          fg: "#ffffff",
          muted: "#b3b3b3",
          accent: "#1db954",
          accentFg: "#000000",
          heroBg: "linear-gradient(180deg,#1f3b28 0%,#121212 65%)",
          badge: "Now Streaming",
          headline: "Everything you love, always on.",
          subheadline: "Discover fresh favorites, curated playlists, and stories tailored to your exact mood.",
          primaryCta: "Listen free",
          secondaryCta: "Explore catalog",
          sectionTitle: "Curated for your day",
          sectionSubtitle: "Fresh picks updated automatically to keep the momentum going.",
          items: [
            { meta: "Mix", title: "Personalized picks", body: "Discover new voices and creators matched to your taste." },
            { meta: "Live", title: "Seamless playback", body: "Jump effortlessly across phone, desktop, and web." },
            { meta: "Share", title: "Built for fans", body: "Collect favorites and share highlights in one tap." },
          ],
          proofText: "Dark-mode entertainment crafted for immersion",
          footerNote: "Press play anytime.",
        },
        slots
      ),
  },
];

export function getTemplateById(id: string): DesignTemplate | undefined {
  return DESIGN_TEMPLATES.find((t) => t.id === id);
}

/**
 * Hydrates a curated template using lightweight sentence-work JSON slots.
 * Never asks the LLM to rewrite full HTML/CSS/JS when a template matches.
 */
export function hydrateTemplate(
  templateId: string,
  slots: TemplateSlots,
  fallbackAppName = "My App"
): string {
  const tpl = getTemplateById(templateId);
  if (!tpl) return "";
  const brand =
    typeof slots?.brandName === "string" && slots.brandName.trim()
      ? slots.brandName.trim()
      : fallbackAppName;
  return tpl.starterHtml(brand, slots);
}

export function buildCompactTemplateCatalog(): string {
  const groups: Record<TemplateCategory, string[]> = { landing: [], "3d": [], normal: [] };
  for (const t of DESIGN_TEMPLATES) {
    groups[t.category].push(
      `- ${t.id} (${t.referenceSite}): ${t.vibe}`
    );
  }
  return [
    "10 LANDING PAGE TEMPLATES:",
    ...groups.landing,
    "10 3D WEBSITE TEMPLATES (interactive Three.js WebGL):",
    ...groups["3d"],
    "10 NORMAL WEBSITE TEMPLATES:",
    ...groups.normal,
  ].join("\n");
}
