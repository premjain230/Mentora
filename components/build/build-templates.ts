export interface DesignTemplate {
  id: string;
  name: string;
  vibe: string;
  swatches: [string, string, string];
  is3D?: boolean;
  styleRules: string;
  starterHtml: (appName: string) => string;
}

export const THREE_D_WEB_BLUEPRINT = `
3D WEBSITE ENGINEERING RULES (PRODUCTION-GRADE):
- Load Three.js cleanly from CDN (https://unpkg.com/three@0.160.0/build/three.min.js) in a <script> tag — NO broken local asset paths.
- Use PBR materials (MeshStandardMaterial / MeshPhysicalMaterial with metalness, roughness, transmission) + 3-point lighting (ambient/hemisphere + directional key light + colored rim light).
- Cap renderer DPR: renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)) for smooth 60fps on Retina & mobile.
- Add mouse parallax + scroll-linked camera/object choreography (listen to window 'scroll' and lerp camera position smoothly).
- Handle window resize cleanly and provide a graceful CSS gradient/HTML fallback if WebGL fails to initialize.
- Keep ALL headlines, copy, CTAs, and navigation as real accessible HTML DOM overlaid cleanly on top of the canvas (z-index: 2, pointer-events: none on wrapper, pointer-events: auto on buttons/links).
`;

const make3DStarter = (
  appName: string,
  bg: string,
  fg: string,
  accent: string,
  accentHex: string,
  geometryCode: string,
  headline: string,
  sub: string
) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${appName}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:${bg};color:${fg};font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;overflow-x:hidden}
  #scene{position:fixed;inset:0;width:100vw;height:100vh;z-index:0}
  .overlay{position:relative;z-index:2;min-height:200vh;padding:28px 6vw;pointer-events:none}
  nav,.cta,.card{pointer-events:auto}
  nav{display:flex;justify-content:space-between;align-items:center}
  .brand{font-weight:800;font-size:17px;letter-spacing:-.02em}
  .hero{min-height:92vh;display:flex;flex-direction:column;justify-content:center;max-width:640px}
  h1{font-size:clamp(42px,6.8vw,82px);line-height:.98;letter-spacing:-.04em;margin:0 0 16px}
  p{font-size:17px;line-height:1.6;opacity:.8;margin:0 0 26px}
  .cta{display:inline-block;padding:13px 26px;border-radius:999px;background:${accent};color:#050505;font-weight:700;text-decoration:none;width:fit-content}
  .section{min-height:80vh;display:flex;align-items:center;justify-content:flex-end}
  .card{max-width:440px;padding:28px;border-radius:18px;background:rgba(15,15,20,.65);border:1px solid rgba(255,255,255,.12);backdrop-filter:blur(14px)}
</style>
</head>
<body>
  <canvas id="scene"></canvas>
  <div class="overlay">
    <nav><div class="brand">${appName}</div><a class="cta" style="padding:9px 18px;font-size:13px" href="#explore">Explore 3D</a></nav>
    <section class="hero">
      <h1>${headline}</h1>
      <p>${sub}</p>
      <a class="cta" href="#explore">Scroll to orbit ↓</a>
    </section>
    <section class="section" id="explore">
      <div class="card">
        <h2 style="margin:0 0 10px;font-size:24px">Scroll-choreographed WebGL</h2>
        <p style="margin:0;font-size:14.5px">Live Three.js PBR scene with capped DPR, mouse parallax, rim lighting, and accessible HTML overlay.</p>
      </div>
    </section>
  </div>
  <script src="https://unpkg.com/three@0.160.0/build/three.min.js"></script>
  <script>
    try {
      const canvas = document.getElementById('scene');
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
      camera.position.set(0, 0, 5.5);
      scene.add(new THREE.AmbientLight(0xffffff, 0.55));
      const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(4, 5, 5); scene.add(key);
      const rim = new THREE.PointLight(${accentHex}, 2.4, 20); rim.position.set(-4, -2, 3); scene.add(rim);
      ${geometryCode}
      let mx = 0, my = 0, sy = 0;
      window.addEventListener('mousemove', e => { mx = (e.clientX / window.innerWidth - .5) * 2; my = (e.clientY / window.innerHeight - .5) * 2; });
      window.addEventListener('scroll', () => { sy = window.scrollY / Math.max(1, document.body.scrollHeight - window.innerHeight); });
      window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });
      function tick(){ requestAnimationFrame(tick); mesh.rotation.y += 0.005; mesh.rotation.x = my * 0.35 + sy * 1.6; mesh.position.x = THREE.MathUtils.lerp(mesh.position.x, mx * 0.4 - sy * 1.2 + 0.9, 0.05); renderer.render(scene, camera); }
      tick();
    } catch (e) { console.warn('WebGL fallback active'); }
  </script>
</body>
</html>`;

export const DESIGN_TEMPLATES: DesignTemplate[] = [
  {
    id: "obsidian_fintech",
    name: "Obsidian Luxury",
    vibe: "Matte black · Champagne accent · High-fashion minimal",
    swatches: ["#070707", "#f3ead8", "#e8c9a8"],
    styleRules:
      "Design style: Obsidian Luxury (inspired by Savvy fintech). Pure matte black background (#070707), off-white crisp thin display typography (#f3ead8), warm champagne CTA buttons (#e8c9a8 with #070707 text), ultra-minimal underline email capture input, generous asymmetric negative space, and a sleek dark device mockup frame on the right. NO generic neon gradients or cluttered boxes.",
    starterHtml: (appName) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${appName}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#070707;color:#f3ead8;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;min-height:100vh;padding:28px 6vw;display:flex;flex-direction:column}
  nav{display:flex;justify-content:space-between;align-items:center;font-size:12px;letter-spacing:.08em;text-transform:uppercase}
  .brand{font-weight:700;font-size:16px;text-transform:none;letter-spacing:-.02em}
  .pill{background:#e8c9a8;color:#070707;padding:10px 18px;border-radius:4px;font-weight:600;text-decoration:none;font-size:12px}
  main{flex:1;display:grid;grid-template-columns:1.1fr .9fr;gap:40px;align-items:center;max-width:1180px;margin:0 auto;width:100%}
  h1{font-size:clamp(44px,7vw,84px);line-height:.95;font-weight:300;letter-spacing:-.04em;margin:0 0 28px}
  .form{display:flex;gap:12px;align-items:center;max-width:380px}
  input{flex:1;background:transparent;border:none;border-bottom:1px solid #444;color:#f3ead8;padding:10px 0;font-size:14px;outline:none}
  button{background:#e8c9a8;color:#070707;border:none;padding:11px 22px;border-radius:4px;font-weight:600;cursor:pointer}
  .phone{width:280px;height:520px;margin:0 auto;border:2px solid #2b2b2b;border-radius:36px;padding:22px;background:#0c0c0c;display:flex;flex-direction:column;justify-content:space-between}
  .bal{font-size:44px;font-weight:300;letter-spacing:-.03em;margin-top:24px}
  @media(max-width:780px){main{grid-template-columns:1fr;padding-top:40px}}
</style>
</head>
<body>
  <nav><div class="brand">${appName}</div><a class="pill" href="#join">Get Early Access</a></nav>
  <main>
    <div>
      <h1>Save<br/>your<br/>momentum.</h1>
      <form class="form" id="join" onsubmit="event.preventDefault();this.innerHTML='<span style=&quot;color:#e8c9a8&quot;>You are on the list.</span>'">
        <input type="email" placeholder="your@email.com" required/><button type="submit">Sign up</button>
      </form>
    </div>
    <div class="phone">
      <div style="font-size:12px;color:#888">${appName}</div>
      <div><div style="font-size:11px;color:#777">BALANCE</div><div class="bal">$10,941</div></div>
      <div style="border-top:1px solid #222;padding-top:14px;font-size:12px;color:#999">Minimal. Quiet. Built for focus.</div>
    </div>
  </main>
</body>
</html>`,
  },
  {
    id: "editorial_sunset",
    name: "Sunset Horizon",
    vibe: "Warm peach sky · Bold berry headline · Scenic vector layers",
    swatches: ["#ffe6d1", "#b00050", "#4a0427"],
    styleRules:
      "Design style: Editorial Sunset Landscape. Warm peach-to-cream sky gradient (#ffe6d1 to #fff5eb), bold deep berry/magenta display headline (#b00050), crisp single-row navigation with pill CTA, clean centered copy, and bold layered vector mountain silhouettes at the bottom. Airy, optimistic, memorable.",
    starterHtml: (appName) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${appName}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:linear-gradient(180deg,#ffe4cc 0%,#fff6ed 62%,#fff 100%);color:#4a0427;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;min-height:100vh;display:flex;flex-direction:column;justify-content:space-between;overflow-x:hidden}
  nav{display:flex;justify-content:space-between;align-items:center;padding:24px 6vw}
  .brand{font-weight:800;font-size:18px;color:#9d0248}
  .cta{background:#b00050;color:#fff;padding:10px 20px;border-radius:999px;font-weight:700;text-decoration:none;font-size:13px}
  .hero{text-align:center;max-width:660px;margin:48px auto 24px;padding:0 20px}
  h1{font-size:clamp(40px,6vw,68px);line-height:1.02;letter-spacing:-.03em;color:#9d0248;margin:0 0 14px}
  p{font-size:16px;line-height:1.6;color:#5c203e;margin:0 auto 24px}
  svg.hills{width:100%;height:220px;display:block}
</style>
</head>
<body>
  <nav><div class="brand">${appName}</div><a class="cta" href="#">Get Started</a></nav>
  <section class="hero">
    <h1>Design Without Limits</h1>
    <p>Warm storytelling, crisp typography, and bold visual clarity built for modern products and creators.</p>
    <a class="cta" href="#">Learn More →</a>
  </section>
  <svg class="hills" viewBox="0 0 1200 220" preserveAspectRatio="none">
    <path d="M0 150 L210 60 L430 145 L680 75 L940 155 L1200 65 L1200 220 L0 220 Z" fill="#b00050"/>
    <path d="M0 185 L290 110 L580 185 L860 115 L1200 180 L1200 220 L0 220 Z" fill="#4a0427"/>
  </svg>
</body>
</html>`,
  },
  {
    id: "midnight_cobalt",
    name: "Midnight Cobalt",
    vibe: "Deep black · Electric blue glass cards · Agency precision",
    swatches: ["#000000", "#2563eb", "#93c5fd"],
    styleRules:
      "Design style: Midnight Electric Agency. Pure black base (#000000), sharp electric cobalt-to-sky gradient feature cards (linear-gradient(165deg,#0f2a5c,#2563eb,#93c5fd)), crisp uppercase bold card titles, white body text, high-contrast centered section headline, and bright blue rectangular primary buttons. Zero clutter.",
    starterHtml: (appName) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${appName}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#000;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:40px 6vw}
  .top{max-width:1080px;margin:0 auto 56px;display:flex;justify-content:space-between;align-items:center}
  .hero{max-width:1080px;margin:0 auto 56px;display:grid;grid-template-columns:1fr 1fr;gap:28px;align-items:center}
  .hero-card{border-radius:22px;padding:38px;background:linear-gradient(160deg,#60a5fa 0%,#2563eb 55%,#0a192f 100%)}
  h1{font-size:clamp(36px,5vw,56px);margin:0 0 14px;letter-spacing:-.03em;line-height:1.02}
  .btn{display:inline-block;background:#2563eb;color:#fff;padding:11px 22px;border-radius:6px;font-weight:700;text-decoration:none;font-size:12px;letter-spacing:.06em;text-transform:uppercase;margin-top:14px}
  .grid{max-width:1080px;margin:0 auto;display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
  .card{border:1px solid rgba(147,197,253,.35);border-radius:16px;padding:24px;background:linear-gradient(180deg,#08152d 0%,#1d4ed8 65%,#bfdbfe 100%);min-height:220px}
  .card h3{margin:0 0 10px;font-size:13px;letter-spacing:.04em;text-transform:uppercase}
  .card p{margin:0;font-size:13.5px;line-height:1.55;color:#eff6ff}
  @media(max-width:820px){.hero,.grid{grid-template-columns:1fr}}
</style>
</head>
<body>
  <div class="top"><strong>${appName}</strong><a class="btn" style="margin:0" href="#">Learn More</a></div>
  <section class="hero">
    <div class="hero-card">
      <h1>Let&apos;s get digital.</h1>
      <p style="margin:0;font-size:14px;line-height:1.6">High-contrast design systems engineered to convert attention into trust.</p>
      <a class="btn" style="background:#fff;color:#0f172a" href="#">Start Now</a>
    </div>
    <div>
      <h2 style="font-size:28px;margin:0 0 10px">Built for clarity, speed &amp; scale.</h2>
      <p style="color:#a1a1aa;line-height:1.6">Stop shipping generic cut-and-paste templates. Launch something unmistakable.</p>
    </div>
  </section>
  <section class="grid">
    <div class="card"><h3>01 · Clear Strategy</h3><p>Cut noise and lead with the single problem your users care about most.</p></div>
    <div class="card"><h3>02 · Tailored Craft</h3><p>Bold visual identity tuned to your audience instead of cookie-cutter layouts.</p></div>
    <div class="card"><h3>03 · Live Proof</h3><p>Real metrics, crisp shipping velocity, and transparent results.</p></div>
  </section>
</body>
</html>`,
  },
  {
    id: "cinematic_terracotta",
    name: "Cinematic Mars",
    vibe: "Burnt sienna hero · Ivory display type · Social proof strip",
    swatches: ["#5b1d12", "#f5efe6", "#210906"],
    styleRules:
      "Design style: Cinematic Terracotta Hero (inspired by Alter Space). Full-bleed warm burnt-sienna/mars gradient (#5b1d12 to #210906), bold crisp ivory sans-serif headline (#f5efe6), rounded light-ivory primary pill button + minimal ghost secondary 'Watch a video' link, and subtle bottom social-proof strip ('★ 4.8 of 1,230+ customers').",
    starterHtml: (appName) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${appName}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:radial-gradient(circle at 75% 30%,#8a3324 0%,#3d120b 48%,#1b0704 100%);color:#f5efe6;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;min-height:100vh;padding:48px 7vw;display:flex;flex-direction:column;justify-content:space-between}
  .brand{font-weight:700;font-size:16px;letter-spacing:.01em}
  h1{font-size:clamp(42px,6.8vw,78px);line-height:1.02;letter-spacing:-.03em;max-width:680px;margin:0 0 28px}
  .actions{display:flex;gap:16px;align-items:center;flex-wrap:wrap}
  .pill{background:#f5efe6;color:#210906;padding:13px 26px;border-radius:999px;font-weight:700;text-decoration:none;font-size:14px}
  .ghost{color:#f5efe6;text-decoration:none;font-weight:600;font-size:14px}
  .proof{font-size:13px;color:rgba(245,239,230,.8)}
</style>
</head>
<body>
  <div class="brand">↓ ${appName}</div>
  <div>
    <h1>Transforming challenges into triumphs</h1>
    <div class="actions">
      <a class="pill" href="#">Start today</a>
      <a class="ghost" href="#">▸ Watch a video</a>
    </div>
  </div>
  <div class="proof">★ Rating 4.8 from 1,230+ customers</div>
</body>
</html>`,
  },
  {
    id: "linear_velocity",
    name: "Linear Velocity",
    vibe: "Dark dev tool · Crisp hairlines · Bento product window",
    swatches: ["#08090a", "#5e6ad2", "#f7f8f8"],
    styleRules:
      "Design style: Linear-inspired high-velocity developer tool. Near-black canvas (#08090a), crisp 1px borders (rgba(255,255,255,0.08)), restrained Inter/Geist sans typography, product-window hero preview, asymmetric Bento grid feature cards, indigo accent (#5e6ad2). Zero corporate clichés.",
    starterHtml: (appName) => `<!DOCTYPE html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${appName}</title><style>body{margin:0;background:#08090a;color:#f7f8f8;font-family:Inter,-apple-system,sans-serif;padding:36px 6vw}h1{font-size:clamp(38px,6vw,64px);letter-spacing:-.04em;margin:48px 0 14px;max-width:760px}p{color:#8a8f98;font-size:17px;max-width:560px;line-height:1.55}.cta{display:inline-block;margin:20px 0 42px;padding:10px 20px;background:#f7f8f8;color:#08090a;border-radius:8px;font-weight:600;text-decoration:none}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}.card{border:1px solid rgba(255,255,255,.09);background:#0f1012;border-radius:12px;padding:22px}</style></head><body><strong>${appName}</strong><h1>Purpose-built for modern product teams.</h1><p>High-velocity workflows, keyboard-first precision, and crystal-clear progress in one razor-sharp workspace.</p><a class="cta" href="#">Start building →</a><div class="grid"><div class="card"><h3>Sub-50ms Speed</h3><p>Designed for zero friction and instant interaction.</p></div><div class="card"><h3>Bento Clarity</h3><p>Structured modularity that scales cleanly.</p></div><div class="card"><h3>Built for Teams</h3><p>Cycles, roadmaps, and real shipping velocity.</p></div></div></body></html>`,
  },
  {
    id: "stripe_mesh",
    name: "Stripe Enterprise",
    vibe: "Mesh gradient hero · Crisp white body · Live code snippet",
    swatches: ["#635bff", "#0a2540", "#ffffff"],
    styleRules:
      "Design style: Stripe enterprise fintech. Vivid fluid mesh gradient header (#635bff, #00d4ff, #ff7a59), crisp dark-navy headings (#0a2540), clean white body background, embedded syntax-styled API code block beside hero copy, sharp tabular metrics, polished trust bar.",
    starterHtml: (appName) => `<!DOCTYPE html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${appName}</title><style>body{margin:0;background:#fff;color:#0a2540;font-family:-apple-system,sans-serif}.hero{padding:54px 6vw 72px;background:radial-gradient(circle at 20% 20%,#a960ee,#ff333d 45%,#ffcb57 80%,#90e0ff);color:#fff}h1{font-size:clamp(38px,6vw,68px);letter-spacing:-.04em;margin:28px 0 12px;max-width:680px}pre{background:#0a2540;color:#c7d2fe;padding:20px;border-radius:14px;max-width:460px;overflow:auto;font-size:13px}.btn{display:inline-block;padding:11px 22px;border-radius:999px;background:#0a2540;color:#fff;text-decoration:none;font-weight:700;margin-top:16px}</style></head><body><section class="hero"><strong>${appName}</strong><h1>Infrastructure for the internet economy.</h1><p>Unified APIs, transparent pricing, and global reliability from day one.</p><pre>const res = await fetch('/api/launch', {\n  method: 'POST',\n  body: JSON.stringify({ plan: 'global' })\n});</pre><a class="btn" href="#">Start now →</a></section></body></html>`,
  },
  {
    id: "raycast_command",
    name: "Raycast Command",
    vibe: "Omnipresent ⌘K bar · Charcoal dark · Coral glow",
    swatches: ["#0d0d0d", "#ff6363", "#262626"],
    styleRules:
      "Design style: Raycast command-center utility. Deep charcoal (#0d0d0d), subtle coral-red ambient glow (#ff6363), floating ⌘K command launcher mockup centered in the hero with keyboard shortcut badges, dark glass extension cards.",
    starterHtml: (appName) => `<!DOCTYPE html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${appName}</title><style>body{margin:0;background:radial-gradient(circle at 50% 0%,#3a1313 0%,#0d0d0d 55%);color:#fff;font-family:-apple-system,sans-serif;padding:56px 6vw;text-align:center}h1{font-size:clamp(38px,6vw,64px);letter-spacing:-.04em;margin:0 0 12px}.cmd{max-width:560px;margin:32px auto;background:#171717;border:1px solid #2e2e2e;border-radius:16px;padding:16px;text-align:left;box-shadow:0 24px 60px rgba(0,0,0,.6)}.item{display:flex;justify-content:space-between;padding:10px 12px;border-radius:8px;font-size:13.5px}.item:hover{background:#232323}kbd{background:#2a2a2a;padding:2px 7px;border-radius:5px;font-size:11px;color:#ccc}</style></head><body><h1>Your shortcut to everything.</h1><p style="color:#a1a1aa">${appName} puts every tool one keystroke away.</p><div class="cmd"><div class="item"><span>✦ Compile app in English</span><kbd>⌘ Enter</kbd></div><div class="item"><span>⚡ Search docs &amp; files</span><kbd>⌘ K</kbd></div><div class="item"><span>🚀 Deploy live</span><kbd>⌘ ⇧ D</kbd></div></div></body></html>`,
  },
  {
    id: "apple_spatial",
    name: "Apple Spatial",
    vibe: "Titanium contrast · Massive centered type · Pure minimalism",
    swatches: ["#000000", "#86868b", "#f5f5f7"],
    styleRules:
      "Design style: Apple hardware & spatial minimalism. Monochromatic black/titanium (#000 / #f5f5f7 / #86868b), enormous tightly-tracked centered headlines, whisper-quiet sub-copy, clean rounded blue link CTA (#2997ff), generous vertical scroll breathing room.",
    starterHtml: (appName) => `<!DOCTYPE html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${appName}</title><style>body{margin:0;background:#000;color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,sans-serif;text-align:center;padding:88px 6vw}h1{font-size:clamp(44px,8vw,92px);letter-spacing:-.045em;margin:0 0 12px;font-weight:700}p{font-size:clamp(19px,2.4vw,26px);color:#86868b;margin:0 0 28px}a{color:#2997ff;font-size:17px;text-decoration:none;margin:0 12px;font-weight:500}</style></head><body><div style="font-size:13px;color:#86868b;margin-bottom:14px">${appName}</div><h1>Titanium. Reimagined.</h1><p>So light. So capable. So unmistakably simple.</p><a href="#">Learn more ›</a><a href="#">Get started ›</a></body></html>`,
  },
  {
    id: "framer_editorial",
    name: "Framer Neo-Editorial",
    vibe: "Swiss serif + mono · Asymmetrical grid · Creative agency",
    swatches: ["#f4f2ec", "#111111", "#d94f2b"],
    styleRules:
      "Design style: Awwwards/Framer Neo-Editorial magazine. Warm off-white paper (#f4f2ec), stark black ink (#111111), burnt-orange editorial accent (#d94f2b), oversized serif headline paired with crisp monospace metadata labels, clean hairline dividers, asymmetrical layout.",
    starterHtml: (appName) => `<!DOCTYPE html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${appName}</title><style>body{margin:0;background:#f4f2ec;color:#111;font-family:Georgia,serif;padding:32px 6vw}nav{display:flex;justify-content:space-between;font-family:ui-monospace,monospace;font-size:12px;border-bottom:1px solid #111;padding-bottom:14px}h1{font-size:clamp(46px,8vw,96px);line-height:.94;letter-spacing:-.03em;margin:48px 0 20px;font-weight:400}.accent{color:#d94f2b;font-style:italic}.meta{font-family:ui-monospace,monospace;font-size:13px;max-width:480px;line-height:1.6}</style></head><body><nav><span>${appName.toUpperCase()}</span><span>ISSUE 01 — 2026</span></nav><h1>Crafted for <span class="accent">bold</span> ideas.</h1><p class="meta">An editorial digital presence combining timeless typography with effortless modern execution.</p></body></html>`,
  },
  {
    id: "vercel_mono",
    name: "Vercel Monochrome",
    vibe: "Pure black/white · Zero noise · Ship-first developer page",
    swatches: ["#000000", "#ededed", "#262626"],
    styleRules:
      "Design style: Vercel monochrome developer precision. Pure #000 background, #0a0a0a cards, 1px #222 borders, stark #ededed white primary CTA pill, clean technical subtitle, subtle radial grid lines.",
    starterHtml: (appName) => `<!DOCTYPE html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${appName}</title><style>body{margin:0;background:#000;color:#ededed;font-family:-apple-system,sans-serif;text-align:center;padding:84px 6vw}h1{font-size:clamp(40px,6.5vw,72px);letter-spacing:-.04em;margin:0 0 16px}p{color:#888;font-size:18px;max-width:600px;margin:0 auto 28px;line-height:1.55}.cta{display:inline-block;padding:12px 24px;border-radius:999px;background:#ededed;color:#000;font-weight:600;text-decoration:none;margin:0 6px}.ghost{background:transparent;color:#ededed;border:1px solid #333}</style></head><body><h1>Build and deploy on ${appName}.</h1><p>The platform for rapid iteration. Write plain English or real code and ship globally in seconds.</p><a class="cta" href="#">Start Deploying</a><a class="cta ghost" href="#">Documentation</a></body></html>`,
  },
  {
    id: "notion_calm",
    name: "Notion Calm Docs",
    vibe: "Crisp white · Warm ink · Organized clarity",
    swatches: ["#ffffff", "#191918", "#2383e2"],
    styleRules:
      "Design style: Notion calm productivity. Pure white canvas (#fff), warm charcoal ink (#191918), soft neutral cards (#f7f6f3), crisp cobalt CTA (#2383e2), friendly rounded buttons, clean horizontal workspace preview.",
    starterHtml: (appName) => `<!DOCTYPE html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${appName}</title><style>body{margin:0;background:#fff;color:#191918;font-family:-apple-system,sans-serif;padding:56px 6vw;text-align:center}h1{font-size:clamp(38px,6vw,64px);letter-spacing:-.035em;margin:0 0 14px;max-width:700px;margin-inline:auto}p{font-size:18px;color:#62605d;max-width:540px;margin:0 auto 26px}.cta{display:inline-block;padding:11px 22px;border-radius:8px;background:#2383e2;color:#fff;font-weight:600;text-decoration:none}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;max-width:920px;margin:44px auto 0;text-align:left}.card{background:#f7f6f3;border-radius:12px;padding:20px}</style></head><body><h1>Write, plan, organize.</h1><p>${appName} keeps your notes, projects, and team knowledge connected in one calm space.</p><a class="cta" href="#">Get started free</a><div class="grid"><div class="card"><strong>Docs</strong><p style="font-size:14px;margin:6px 0 0">Simple, clean notes that link anywhere.</p></div><div class="card"><strong>Projects</strong><p style="font-size:14px;margin:6px 0 0">Track milestones without busywork.</p></div><div class="card"><strong>Wiki</strong><p style="font-size:14px;margin:6px 0 0">One source of truth for everything.</p></div></div></body></html>`,
  },
  {
    id: "brutalist_bold",
    name: "Neo-Brutalist Pop",
    vibe: "Hard black borders · Acid yellow · Zero subtlety",
    swatches: ["#fef08a", "#000000", "#ffffff"],
    styleRules:
      "Design style: Neo-Brutalist high-energy creative. Thick 3px solid black borders, hard offset drop-shadows (6px 6px 0 #000), acid yellow accent (#fef08a) on crisp white, bold uppercase grotesk headlines, punchy geometric cards.",
    starterHtml: (appName) => `<!DOCTYPE html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${appName}</title><style>body{margin:0;background:#fff;color:#000;font-family:-apple-system,sans-serif;padding:42px 6vw}h1{font-size:clamp(42px,7vw,78px);text-transform:uppercase;letter-spacing:-.04em;margin:32px 0 18px}.box{border:3px solid #000;box-shadow:6px 6px 0 #000;background:#fef08a;padding:24px;max-width:560px}.cta{display:inline-block;border:3px solid #000;box-shadow:4px 4px 0 #000;background:#000;color:#fff;padding:12px 24px;font-weight:800;text-decoration:none;margin-top:20px;text-transform:uppercase}</style></head><body><strong>${appName}</strong><h1>Break the boring web.</h1><div class="box">Bold borders, unmistakable contrast, and zero generic templates.</div><a class="cta" href="#">Ship Now →</a></body></html>`,
  },
  {
    id: "3d_glass_torus",
    name: "3D Glass Torus",
    vibe: "Interactive Three.js · Scroll camera · Cyan rim light",
    swatches: ["#05070e", "#38bdf8", "#e0f2fe"],
    is3D: true,
    styleRules:
      "Design style: Interactive 3D WebGL hero with floating glossy torus knot, Three.js PBR material, cyan rim light (#38bdf8), dark navy void (#05070e), mouse parallax, scroll-linked rotation, accessible overlaid HTML hero.",
    starterHtml: (appName) =>
      make3DStarter(
        appName,
        "#05070e",
        "#e0f2fe",
        "#38bdf8",
        "0x38bdf8",
        "const mesh = new THREE.Mesh(new THREE.TorusKnotGeometry(1.15, 0.34, 128, 32), new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, metalness: 0.2, roughness: 0.12, clearcoat: 1 })); scene.add(mesh);",
        "Depth you can feel.",
        "Real-time interactive 3D WebGL scene powered by Three.js with scroll choreography and smooth mouse parallax."
      ),
  },
  {
    id: "3d_chrome_sphere",
    name: "3D Chrome Orb",
    vibe: "Interactive Three.js · Metallic icosahedron · Violet aura",
    swatches: ["#090512", "#a78bfa", "#f5f3ff"],
    is3D: true,
    styleRules:
      "Design style: Interactive 3D liquid chrome hero on deep obsidian-violet (#090512), reflective icosahedron mesh with violet rim light (#a78bfa), scroll-linked camera glide, frosted glass overlay cards.",
    starterHtml: (appName) =>
      make3DStarter(
        appName,
        "#090512",
        "#f5f3ff",
        "#a78bfa",
        "0xa78bfa",
        "const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 4), new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.92, roughness: 0.14, wireframe: false })); scene.add(mesh);",
        "Crafted in three dimensions.",
        "Interactive PBR chrome orb reacting to your cursor and scroll depth at 60fps."
      ),
  },
  {
    id: "3d_wireframe_grid",
    name: "3D Cyber Lattice",
    vibe: "Interactive Three.js · Emerald wireframe · Tech showcase",
    swatches: ["#030908", "#34d399", "#ecfdf5"],
    is3D: true,
    styleRules:
      "Design style: High-precision 3D technical wireframe showcase on deep matrix charcoal (#030908), crisp emerald wireframe torus (#34d399), sharp monospace accents, scroll-linked rotation.",
    starterHtml: (appName) =>
      make3DStarter(
        appName,
        "#030908",
        "#ecfdf5",
        "#34d399",
        "0x34d399",
        "const mesh = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.45, 18, 48), new THREE.MeshBasicMaterial({ color: 0x34d399, wireframe: true })); scene.add(mesh);",
        "Precision at every angle.",
        "Lightweight wireframe WebGL geometry engineered for ultra-fast loading on desktop and mobile."
      ),
  },
  {
    id: "3d_solar_ring",
    name: "3D Solar Ring",
    vibe: "Interactive Three.js · Warm amber ring · Cinematic scroll",
    swatches: ["#0c0704", "#fb923c", "#fff7ed"],
    is3D: true,
    styleRules:
      "Design style: Warm cinematic 3D hero on deep espresso black (#0c0704), sculpted amber-gold metallic ring (#fb923c), dramatic directional + rim lighting, smooth scroll choreography.",
    starterHtml: (appName) =>
      make3DStarter(
        appName,
        "#0c0704",
        "#fff7ed",
        "#fb923c",
        "0xfb923c",
        "const mesh = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.28, 32, 96), new THREE.MeshStandardMaterial({ color: 0xfb923c, metalness: 0.78, roughness: 0.22 })); scene.add(mesh);",
        "Built to stand out.",
        "Cinematic scroll-driven 3D sculpture with real HTML semantics for SEO and accessibility."
      ),
  },
];
