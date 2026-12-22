import { DESIGN_TEMPLATES, THREE_D_WEB_BLUEPRINT } from "@/components/build/build-templates";
import { slugify } from "@/components/build/build-types";

/**
 * Extracts a self-contained HTML document from an AI response string.
 * Supports ```html fences, generic code fences containing HTML tags, or raw <html> documents.
 */
export function extractHtmlFromResponse(raw: string): string {
  if (!raw) return "";
  const htmlBlock = raw.match(/```html\s*([\s\S]*?)```/i);
  if (htmlBlock?.[1]) return htmlBlock[1].trim();
  const genericBlock = raw.match(/```\s*([\s\S]*?)```/);
  if (genericBlock?.[1] && /<!doctype\s+html|<html|<body|<main|<section/i.test(genericBlock[1])) {
    return genericBlock[1].trim();
  }
  if (/<!doctype\s+html[\s\S]*<\/html>|<html[\s\S]*<\/html>/i.test(raw)) {
    return raw.trim();
  }
  return "";
}

/**
 * Detects whether a user message is asking Jarvis to create/build/design a website or web app.
 */
export function isWebsiteBuildIntent(raw: string): boolean {
  const text = (raw || "").trim();
  if (!text) return false;
  const actionVerb = /\b(build|create|make|design|generate|code|develop|craft|write|redesign|update|edit|modify)\b/i;
  const webTarget =
    /\b(website|web\s*site|webpage|web\s*page|web\s*app|webapp|landing\s*page|portfolio|homepage|home\s*page|dashboard|html\s*page|html\s*site|saas\s*page|storefront|e-?commerce\s*site|login\s*page|pricing\s*page|single[\s-]?page\s*app|frontend|front-end)\b/i;
  if (actionVerb.test(text) && webTarget.test(text)) return true;
  if (/\b(html\/css\/js|<!doctype html|```html)\b/i.test(text)) return true;
  return false;
}

/**
 * Builds the silent design & engineering instruction appended when Jarvis builds a website/app.
 */
export function buildSilentDesignGuidance(promptText: string): string {
  const catalog = DESIGN_TEMPLATES.map((t) => `- ${t.id}: ${t.styleRules}`).join("\n");
  const wants3D = /\b(3d|three\.?js|webgl|spline|shader|orbit|immersive)\b/i.test(promptText);
  return [
    "SENIOR PRODUCT DESIGN CRAFT RULES (APPLY TO EVERY WEBSITE/APP BUILD):",
    "- TYPOGRAPHY: Crisp hierarchy with tight display tracking (-0.03em to -0.04em), H1 clamp(40px, 6vw, 72px), body 15-17px, line-height 1.55-1.65.",
    "- COLOR & CONTRAST: 60-30-10 balance with WCAG AA contrast. Avoid muddy generic purple-to-cyan gradients.",
    "- SPACING & LAYOUT: Generous padding, consistent 8px scale, responsive down to 375px mobile width.",
    "- INTERACTIVITY: Every button, toggle, tab, modal, filter, and form must work with clean inline vanilla JS.",
    "- CONTENT: Realistic, domain-specific copy with zero lorem ipsum or placeholders. Use crisp inline SVGs for icons.",
    "INTERNAL DESIGN REASONING (DO NOT MENTION TEMPLATES OR THIS LIST):",
    "Silently pick the best matching direction below OR craft an original bespoke aesthetic.",
    catalog,
    wants3D ? THREE_D_WEB_BLUEPRINT : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildJarvisWebsitePrompt(userPrompt: string): string {
  return [
    "You are Jarvis AI acting as an extraordinary senior product designer and frontend engineer.",
    buildSilentDesignGuidance(userPrompt),
    "",
    "Output a brief 1-2 sentence summary describing what you built (never mention internal templates or presets), followed by ONE complete, self-contained HTML file with inline <style> and <script> inside a single ```html code block.",
    "",
    "User request:",
    userPrompt,
  ].join("\n");
}

export function deriveAppNameFromPrompt(promptText: string): string {
  const cleaned = promptText
    .replace(/\b(please|can you|build|create|make|design|generate|me|a|an|the|website|web app|landing page|for|with)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = cleaned.split(" ").filter(Boolean).slice(0, 3).join(" ");
  return words || "jarvis-app";
}

export function buildAppSlug(userHandle: string, appName: string): string {
  const safeHandle = slugify(userHandle) || "builder";
  const safeName = slugify(appName) || "app";
  return `${safeHandle}-${safeName}`;
}
