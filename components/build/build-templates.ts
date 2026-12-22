export interface DesignTemplate {
  id: string;
  name: string;
  vibe: string;
  swatches: [string, string, string];
  styleRules: string;
  starterHtml: (appName: string) => string;
}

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
];
