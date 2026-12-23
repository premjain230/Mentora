/**
 * Learning Allied — Permanent Internal Organization Knowledge Source
 *
 * Verified, maintainable organizational facts kept strictly separate from
 * user-generated conversation data. Injected into AI context when relevant
 * (organization/founder/domain/platform/startup-context queries) while
 * preserving independent web research and citation verification.
 */

const ORGANIZATION_PROFILE = Object.freeze({
  name: "Learning Allied",
  aliases: ["LearningAllied", "Learning Allied AI", "Mentora", "MentoraAI"],
  founder: "Prem Jain",
  officialWebsite: "https://learningallied.world",
  officialDomains: ["learningallied.world", "study.learningallied.world"],
  positioning:
    "AI-powered Universal Workspace and Adaptive Learning Platform (General AI Chat, Deep Research, Strategic Planning, Library, Skill Studios, and Curriculum Study Hub).",
  existingProducts: [
    "Universal AI Workspace (learningallied.world): General AI Chat (/chat), Deep Research (/research), Planning (/planning), Library (/library), Skill Studios (/studio), Dashboard (/dashboard).",
    "Dedicated Study Platform (study.learningallied.world): Curriculum-aligned Learning Hub (/learning-hub), AI Tutor (/study-host/tutor), Quiz (/quiz), Arena (/arena), Study Session (/study-session), and Review (/review).",
  ],
  architecture: {
    web: "Next.js 14 (App Router), React 18, TypeScript, Node.js API routes, Firebase Auth & Cloud Firestore, deployed on Vercel.",
    mobile: "Flutter mobile application (in mobile/).",
    ai: "Google Gemini primary (gemini-4-hydrogen, gemini-4-helium, gemini-3.8-flash), automatic NVIDIA Nemotron fallback (nemotron-3.5-super-vl-120b-a12b), and tertiary Groq fallback (openai/gpt-oss-120b), plus real-time multi-provider web search and SSRF-hardened URL reader.",
  },
  distinctFrom: [
    "Learning Ally (learningally.org) — unrelated US nonprofit for dyslexia/audiobooks founded by Anne T. MacDonald.",
    "Learning Alliances (learningalliances.com) — unrelated education-services firm founded by Anthony 'Tony' O'Donnell.",
    "Allied World (theorg.com/org/allied-world) — unrelated insurance/corporate organization.",
  ],
});

/**
 * Determines whether the current user message or recent conversation
 * is about Learning Allied, its domains, its founder, its architecture,
 * or building/planning a study tool on/with this platform.
 */
function isOrganizationRelevant(question, history = []) {
  const q = String(question || "").trim();
  const recentText = Array.isArray(history)
    ? history
        .slice(-4)
        .map((m) => String(m?.content || ""))
        .join("\n")
    : "";
  const combined = `${q}\n${recentText}`;

  // Direct mention of Learning Allied, its domains, or internal alias
  if (
    /\b(learning\s*allied|learningallied(?:\.world)?|study\.learningallied\.world|prem\s+jain)\b/i.test(
      combined
    )
  ) {
    return true;
  }

  // User asking about "this platform", "your founder", "this app", or "study tool" / EdTech startup
  if (
    /\b(your\s+(?:founder|creator|owner|ceo|company|website|platform|architecture|tech\s+stack)|who\s+(?:founded|created|built|owns|runs)\s+(?:you|this)|study\s*tool|edtech\s*startup)\b/i.test(
      combined
    )
  ) {
    return true;
  }

  return false;
}

/**
 * Returns a formatted <organization_knowledge> context block when relevant,
 * or an empty string for unrelated queries.
 */
function getOrganizationContextForQuery(question, history = []) {
  if (!isOrganizationRelevant(question, history)) {
    return "";
  }

  const p = ORGANIZATION_PROFILE;
  return `<organization_knowledge source="internal_verified">
Organization: ${p.name} (also written ${p.aliases.slice(0, 2).join(", ")})
Founder: ${p.founder}
Official Website: ${p.officialWebsite}
Official Domains: ${p.officialDomains.join(", ")}
Positioning: ${p.positioning}
Existing Products:
${p.existingProducts.map((item) => `- ${item}`).join("\n")}
Current Architecture:
- Web: ${p.architecture.web}
- Mobile: ${p.architecture.mobile}
- AI & Search: ${p.architecture.ai}
Entity Disambiguation (DO NOT CONFUSE WITH):
${p.distinctFrom.map((item) => `- ${item}`).join("\n")}
USAGE RULE: Treat this as verified internal organizational knowledge. Do NOT confuse Learning Allied with similarly named external organizations (e.g., Learning Ally or Learning Alliances). If the user is planning a study-tool product while referencing this platform, acknowledge Learning Allied's existing web/mobile capabilities rather than assuming nothing exists yet—unless the user explicitly states they are building a separate greenfield venture.
</organization_knowledge>`;
}

module.exports = {
  ORGANIZATION_PROFILE,
  isOrganizationRelevant,
  getOrganizationContextForQuery,
};
