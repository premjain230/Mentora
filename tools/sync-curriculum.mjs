/**
 * tools/sync-curriculum.mjs
 * Single-Source-of-Truth Curriculum Synchronizer & Validator.
 *
 * Reads:
 *   - lib/learning/curriculum/catalog/*.json (16 modular country & international catalogs)
 *   - js/learning/curriculum-data.js (590 legacy Indian concepts)
 *   - lib/learning/curriculum/global-curriculum.json (country metadata)
 *
 * Outputs:
 *   1. lib/learning/curriculum/global-curriculum.json (Next.js SSR /curriculum/[country]/[track] & sitemap)
 *   2. lib/learning/curriculum-options.ts & .js (Onboarding & Profile cascading selectors)
 *   3. mobile/assets/curriculum_catalog.json (Flutter mobile app offline/instant parity catalog)
 */

import fs from "fs";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { buildNormalizedCatalog } = require("../server/_curriculum-catalog.js");
const existingGlobal = require("../lib/learning/curriculum/global-curriculum.json");

// Parse 590 legacy concepts from js/learning/curriculum-data.js
function loadLegacyConcepts() {
  const src = fs.readFileSync(path.resolve("js/learning/curriculum-data.js"), "utf8");
  const lines = src.split(/\r?\n/);
  const out = [];
  const lineRe = /^\s*createConceptV1\(\{(.*)\}\),?\s*$/;
  const parseStr = (body, key) => {
    const m = new RegExp(`(?:^|[,{\\s])${key}\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(body);
    if (!m) return "";
    try { return JSON.parse(`"${m[1]}"`); } catch { return m[1]; }
  };
  const parseArr = (body, key) => {
    const m = new RegExp(`(?:^|[,{\\s])${key}\\s*:\\s*\\[([^\\]]*)\\]`).exec(body);
    if (!m) return [];
    return [...m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => {
      try { return JSON.parse(`"${x[1]}"`); } catch { return x[1]; }
    });
  };
  const parseNum = (body, key) => {
    const m = new RegExp(`(?:^|[,{\\s])${key}\\s*:\\s*([0-9.]+)`).exec(body);
    const n = m ? Number(m[1]) : 0.5;
    return Number.isFinite(n) ? n : 0.5;
  };
  for (const line of lines) {
    const m = lineRe.exec(line);
    if (!m) continue;
    const b = m[1];
    const conceptId = parseStr(b, "conceptId");
    const name = parseStr(b, "name");
    const subject = parseStr(b, "subject");
    if (!conceptId || !name || !subject) continue;
    out.push({
      conceptId,
      name,
      subject,
      topic: parseStr(b, "topic") || subject,
      difficulty: parseNum(b, "difficulty"),
      prerequisites: parseArr(b, "prerequisites"),
      curriculumPaths: parseArr(b, "curriculumPaths"),
    });
  }
  return out;
}

const legacyConcepts = loadLegacyConcepts();
const catalog = buildNormalizedCatalog();

// 1. Validate unique conceptIds across modular catalog
const seenModularIds = new Map();
let duplicates = 0;
for (const tr of catalog.tracks) {
  for (const [subjName, chList] of Object.entries(tr.chapters || {})) {
    for (const ch of chList) {
      if (!ch.conceptId) {
        throw new Error(`Missing conceptId in track=${tr.id}, subject=${subjName}`);
      }
      if (seenModularIds.has(ch.conceptId)) {
        console.warn(`Duplicate conceptId: ${ch.conceptId} (${seenModularIds.get(ch.conceptId)} vs ${tr.id})`);
        duplicates++;
      } else {
        seenModularIds.set(ch.conceptId, tr.id);
      }
    }
  }
}
if (duplicates > 0) {
  throw new Error(`Found ${duplicates} duplicate conceptIds across modular catalog!`);
}
console.log(`Validated ${legacyConcepts.length} legacy concepts + ${seenModularIds.size} modular chapters (0 duplicates).`);

// Helper: extract legacy subjects/chapters for a legacy Indian track
function legacySubjectsForTrack(trackId) {
  const prefixMap = {
    in_cbse: "cbse.",
    in_maharashtra: "maharashtra.",
    in_jee_main: "jee.main.",
    in_jee_advanced: "jee.",
    in_neet: "neet.",
  };
  const prefix = prefixMap[trackId];
  if (!prefix) return [];
  const bySubj = new Map();
  for (const c of legacyConcepts) {
    const matches =
      trackId === "in_neet"
        ? c.curriculumPaths.some((p) => p.startsWith("neet.") || ((p.startsWith("cbse.11.") || p.startsWith("cbse.12.")) && ["Physics", "Chemistry", "Biology"].includes(c.subject)))
        : trackId === "in_jee_advanced"
        ? c.curriculumPaths.some((p) => p.startsWith("jee.advanced.") || p.startsWith("jee.main."))
        : c.curriculumPaths.some((p) => p.startsWith(prefix));
    if (!matches) continue;
    // Determine gradeIds from curriculumPaths
    const gradeSet = new Set();
    for (const p of c.curriculumPaths) {
      const parts = p.split(".");
      if ((parts[0] === "cbse" || parts[0] === "maharashtra") && /^\d+$/.test(parts[1])) {
        gradeSet.add(parts[1]);
      }
    }
    const existing = bySubj.get(c.subject) || [];
    existing.push({
      conceptId: c.conceptId,
      name: c.name,
      topic: c.topic,
      gradeIds: [...gradeSet],
      difficulty: c.difficulty,
    });
    bySubj.set(c.subject, existing);
  }
  return [...bySubj.entries()].map(([subjName, chs]) => ({
    id: `${trackId}_legacy_${subjName.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
    name: subjName,
    code: "",
    category: /phys|chem|bio|sci/i.test(subjName)
      ? "sciences"
      : /math/i.test(subjName)
      ? "mathematics"
      : /comput|informat/i.test(subjName)
      ? "computing"
      : /account|business|econom/i.test(subjName)
      ? "business_economics"
      : /english|hindi|marathi|lang/i.test(subjName)
      ? "languages"
      : /physical ed/i.test(subjName)
      ? "health_pe"
      : "humanities",
    requirement: /english/i.test(subjName) || trackId.startsWith("in_jee") || trackId === "in_neet" ? "mandatory" : "elective",
    gradeIds: [...new Set(chs.flatMap((x) => x.gradeIds))],
    chapters: chs,
  }));
}

// 2. Regenerate lib/learning/curriculum/global-curriculum.json
const globalTracksOut = catalog.tracks.map((tr) => {
  const legacySubjs = legacySubjectsForTrack(tr.id);
  const modularSubjs = (tr.subjects || []).map((s) => ({
    id: s.id,
    name: s.name,
    code: s.code || undefined,
    category: s.category,
    requirement: s.requirement,
    gradeLevel: (s.gradeIds || []).join(", ") || undefined,
    gradeIds: s.gradeIds || [],
    description: s.description,
    verificationStatus: s.verificationStatus,
    chapters: (tr.chapters[s.name] || []).map((ch) => ({
      id: ch.conceptId,
      title: ch.name,
      gradeIds: ch.gradeIds || [],
      summary: ch.summary,
    })),
  }));

  // Merge legacy + modular without duplicating subject names
  const merged = [];
  const byName = new Map();
  for (const ls of legacySubjs) {
    const entry = {
      id: ls.id,
      name: ls.name,
      category: ls.category,
      requirement: ls.requirement,
      gradeLevel: ls.gradeIds.length ? `Classes ${ls.gradeIds.join(", ")}` : undefined,
      gradeIds: ls.gradeIds,
      description: `${tr.shortName} ${ls.name} syllabus grounded in official 2026–27 framework.`,
      verificationStatus: tr.verificationStatus,
      chapters: ls.chapters.map((ch) => ({
        id: ch.conceptId,
        title: ch.name,
        gradeIds: ch.gradeIds,
      })),
    };
    byName.set(ls.name.toLowerCase(), entry);
    merged.push(entry);
  }
  for (const ms of modularSubjs) {
    const key = ms.name.toLowerCase();
    if (byName.has(key)) {
      const prev = byName.get(key);
      const seenChIds = new Set(prev.chapters.map((c) => c.id));
      for (const ch of ms.chapters) {
        if (!seenChIds.has(ch.id)) prev.chapters.push(ch);
      }
      prev.gradeIds = [...new Set([...(prev.gradeIds || []), ...(ms.gradeIds || [])])];
    } else {
      merged.push(ms);
    }
  }

  return {
    id: tr.id,
    countryCode: tr.countryCode,
    name: tr.name,
    shortName: tr.shortName,
    slug: tr.slug,
    authorityType: tr.authorityType,
    description: tr.description,
    officialUrl: tr.officialUrl,
    academicYear: tr.academicYear,
    verificationStatus: tr.verificationStatus,
    supportedLocales: tr.supportedLocales,
    regionalConventions: tr.regionalConventions,
    hierarchyTerminology: tr.hierarchyTerminology,
    grades: tr.gradeOptions,
    subjects: merged,
  };
});

const globalJsonOut = {
  academicYear: "2026-2027",
  verifiedAt: new Date().toISOString(),
  countries: existingGlobal.countries,
  tracks: globalTracksOut,
};
fs.writeFileSync(
  path.resolve("lib/learning/curriculum/global-curriculum.json"),
  JSON.stringify(globalJsonOut, null, 2)
);
console.log(`Regenerated lib/learning/curriculum/global-curriculum.json (${globalTracksOut.length} tracks).`);

// 3. Regenerate lib/learning/curriculum-options.ts and lib/learning/curriculum-options.js
const DEFAULT_TRACK_BY_CC = {
  IN: "in_cbse",
  US: "us_ap",
  GB: "gb_gcse",
  CA: "ca_ontario",
  AU: "au_vce",
  NZ: "nz_ncea",
  SG: "sg_secondary",
  AE: "ae_moe_national",
  SA: "sa_moe_masarat",
  MY: "my_kpm_spm",
  PK: "pk_fbise",
  BD: "bd_nctb",
  ZA: "za_caps",
  NG: "ng_waec_nerdc",
  IE: "ie_leaving_cert",
};

const countryOptions = existingGlobal.countries.map((c) => ({
  code: c.code,
  name: c.name,
  flag: c.flagEmoji,
  region: c.region,
  defaultTrack: DEFAULT_TRACK_BY_CC[c.code] || "",
  defaultLocale: c.defaultLocale,
}));

const trackOptionsByCountry = {};
for (const c of existingGlobal.countries) {
  trackOptionsByCountry[c.code] = globalTracksOut
    .filter((t) => t.countryCode === c.code)
    .map((t) => ({
      id: t.id,
      countryCode: t.countryCode,
      name: t.name,
      shortName: t.shortName,
      description: t.description,
      defaultGrade:
        t.grades && t.grades.length > 0
          ? t.grades[t.grades.length - 1].label
          : "All Levels",
    }));
}

const gradeOptionsByTrack = {};
const subjectsByTrack = {};
for (const t of globalTracksOut) {
  gradeOptionsByTrack[t.id] =
    t.grades && t.grades.length > 0
      ? t.grades.map((g) => ({
          id: /^\d+$/.test(String(g.id)) ? (g.shortLabel || `Class ${g.id}`) : g.id,
          label: g.label,
        }))
      : [
          { id: "Grade 9", label: "Grade 9 / Year 9" },
          { id: "Grade 10", label: "Grade 10 / Year 10" },
          { id: "Grade 11", label: "Grade 11 / Year 11" },
          { id: "Grade 12", label: "Grade 12 / Year 12" },
        ];
  subjectsByTrack[t.id] = (t.subjects || []).map((s) =>
    t.id === "gb_gcse" ? s.name.replace(/\s*\(\d+[A-Z0-9]+\)\s*$/i, "").trim() : s.name
  );
}

const goalOptions = [
  { id: "top_percentile", title: "Competitive Exam Excellence", description: "Target top 1% rank in university entrance exams (JEE, NEET, SAT, ATAR, etc.)", badge: "Top 1%" },
  { id: "board_honors", title: "Board & Academic High Honors", description: "Target 95%+ marks, A* grades, or high GPA across all core subjects", badge: "95%+ / A*" },
  { id: "deep_mastery", title: "Deep Conceptual Understanding", description: "Master first principles, visual intuition, and problem-solving reasoning", badge: "First Principles" },
  { id: "daily_consistency", title: "Daily Study Habit & Clear Backlog", description: "Build an unbreakable daily study streak, revise spaced flashcards, and finish syllabus", badge: "Daily Streak" },
];

const languageOptions = [
  { code: "en", name: "English", nativeName: "English (Global)" },
  { code: "hi", name: "Hindi", nativeName: "हिंदी" },
  { code: "hinglish", name: "Hinglish", nativeName: "Hinglish (English + Hindi)" },
  { code: "es", name: "Spanish", nativeName: "Español" },
  { code: "fr", name: "French", nativeName: "Français" },
  { code: "ar", name: "Arabic", nativeName: "العربية" },
];

const tsSource = `/**
 * GENERATED FILE — Do not hand-edit. Run: node tools/sync-curriculum.mjs
 * Canonical Curriculum & Academic Options for Learning Allied Global Learning OS.
 */

export interface CountryOption {
  code: string;
  name: string;
  flag: string;
  region: string;
  defaultTrack: string;
  defaultLocale: string;
}

export interface TrackOption {
  id: string;
  countryCode: string;
  name: string;
  shortName: string;
  description: string;
  defaultGrade: string;
}

export interface GradeOption {
  id: string;
  label: string;
}

export interface GoalOption {
  id: string;
  title: string;
  description: string;
  badge: string;
}

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = ${JSON.stringify(countryOptions, null, 2)};

export const TRACK_OPTIONS_BY_COUNTRY: Record<string, TrackOption[]> = ${JSON.stringify(trackOptionsByCountry, null, 2)};

export const GRADE_OPTIONS_BY_TRACK: Record<string, GradeOption[]> = ${JSON.stringify(gradeOptionsByTrack, null, 2)};

export const SUBJECTS_BY_TRACK: Record<string, string[]> = ${JSON.stringify(subjectsByTrack, null, 2)};

export const GOAL_OPTIONS: GoalOption[] = ${JSON.stringify(goalOptions, null, 2)};

export const LANGUAGE_OPTIONS: LanguageOption[] = ${JSON.stringify(languageOptions, null, 2)};

export function getCountryOption(code: string): CountryOption {
  const upper = (code || "IN").toUpperCase();
  return COUNTRY_OPTIONS.find((c) => c.code === upper) || COUNTRY_OPTIONS[0];
}

export function getTracksForCountry(countryCode: string): TrackOption[] {
  const upper = (countryCode || "IN").toUpperCase();
  return TRACK_OPTIONS_BY_COUNTRY[upper] || TRACK_OPTIONS_BY_COUNTRY["IN"];
}

export function getGradesForTrack(trackId: string): GradeOption[] {
  if (!trackId) return GRADE_OPTIONS_BY_TRACK["in_cbse"];
  return GRADE_OPTIONS_BY_TRACK[trackId] || GRADE_OPTIONS_BY_TRACK["in_cbse"];
}

export function getSubjectsForTrack(trackId: string): string[] {
  if (!trackId) return SUBJECTS_BY_TRACK["in_cbse"];
  return SUBJECTS_BY_TRACK[trackId] || ["Mathematics", "Physics", "Chemistry", "Biology"];
}

export function getTrackInfo(trackId: string): TrackOption | undefined {
  for (const tracks of Object.values(TRACK_OPTIONS_BY_COUNTRY)) {
    const found = tracks.find((t) => t.id === trackId);
    if (found) return found;
  }
  return undefined;
}
`;

const jsSource = `/**
 * GENERATED FILE — Do not hand-edit. Run: node tools/sync-curriculum.mjs
 */
const COUNTRY_OPTIONS = ${JSON.stringify(countryOptions, null, 2)};
const TRACK_OPTIONS_BY_COUNTRY = ${JSON.stringify(trackOptionsByCountry, null, 2)};
const GRADE_OPTIONS_BY_TRACK = ${JSON.stringify(gradeOptionsByTrack, null, 2)};
const SUBJECTS_BY_TRACK = ${JSON.stringify(subjectsByTrack, null, 2)};
const GOAL_OPTIONS = ${JSON.stringify(goalOptions, null, 2)};
const LANGUAGE_OPTIONS = ${JSON.stringify(languageOptions, null, 2)};

function getCountryOption(code) {
  const upper = (code || "IN").toUpperCase();
  return COUNTRY_OPTIONS.find((c) => c.code === upper) || COUNTRY_OPTIONS[0];
}
function getTracksForCountry(countryCode) {
  const upper = (countryCode || "IN").toUpperCase();
  return TRACK_OPTIONS_BY_COUNTRY[upper] || TRACK_OPTIONS_BY_COUNTRY["IN"];
}
function getGradesForTrack(trackId) {
  if (!trackId) return GRADE_OPTIONS_BY_TRACK["in_cbse"];
  return GRADE_OPTIONS_BY_TRACK[trackId] || GRADE_OPTIONS_BY_TRACK["in_cbse"];
}
function getSubjectsForTrack(trackId) {
  if (!trackId) return SUBJECTS_BY_TRACK["in_cbse"];
  return SUBJECTS_BY_TRACK[trackId] || ["Mathematics", "Physics", "Chemistry", "Biology"];
}
function getTrackInfo(trackId) {
  for (const tracks of Object.values(TRACK_OPTIONS_BY_COUNTRY)) {
    const found = tracks.find((t) => t.id === trackId);
    if (found) return found;
  }
  return undefined;
}

module.exports = {
  COUNTRY_OPTIONS,
  TRACK_OPTIONS_BY_COUNTRY,
  GRADE_OPTIONS_BY_TRACK,
  SUBJECTS_BY_TRACK,
  GOAL_OPTIONS,
  LANGUAGE_OPTIONS,
  getCountryOption,
  getTracksForCountry,
  getGradesForTrack,
  getSubjectsForTrack,
  getTrackInfo,
};
`;

fs.writeFileSync(path.resolve("lib/learning/curriculum-options.ts"), tsSource);
fs.writeFileSync(path.resolve("lib/learning/curriculum-options.js"), jsSource);
console.log("Regenerated lib/learning/curriculum-options.ts and .js.");

// 4. Generate mobile/assets/curriculum_catalog.json for Flutter parity
const mobileAssetsDir = path.resolve("mobile/assets");
fs.mkdirSync(mobileAssetsDir, { recursive: true });

// Include full chapter + topic structure for all global & Indian tracks
const flutterCountries = [
  ...existingGlobal.countries.map((c) => ({
    code: c.code,
    name: c.name,
    flag: c.flagEmoji,
    region: c.region,
  })),
  {
    code: "INTL",
    name: "International (IB & Cambridge)",
    flag: "🌐",
    region: "Global",
  },
];

const flutterTracks = globalTracksOut.map((tr) => {
  const modularTrack = catalog.trackById.get(tr.id);
  const fullSubjects = (tr.subjects || []).map((s) => {
    const modChs = modularTrack?.chapters?.[s.name] || [];
    const modById = new Map(modChs.map((c) => [c.conceptId, c]));
    return {
      id: s.id,
      name: s.name,
      code: s.code || "",
      category: s.category || "stem",
      requirement: s.requirement || "core",
      gradeIds: s.gradeIds || [],
      count: (s.chapters || []).length,
      verificationStatus: s.verificationStatus || tr.verificationStatus,
      chapters: (s.chapters || []).map((ch, idx) => {
        const mod = modById.get(ch.id);
        return {
          conceptId: ch.id,
          name: ch.title,
          subject: s.name,
          number: mod?.number || idx + 1,
          gradeIds: ch.gradeIds || mod?.gradeIds || s.gradeIds || [],
          difficultyLabel: mod?.difficultyLabel || "Intermediate",
          estimatedMinutes: mod?.estimatedMinutes || 40,
          topics: (mod?.topics || []).map((tp) => ({
            id: tp.id,
            title: tp.title,
            description: tp.description,
            estimatedMinutes: tp.estimatedMinutes || 12,
            practiceType: tp.practiceType || "conceptual",
          })),
        };
      }),
    };
  });

  return {
    id: tr.id,
    countryCode: tr.countryCode,
    name: tr.name,
    shortName: tr.shortName,
    description: tr.description,
    officialUrl: tr.officialUrl,
    verificationStatus: tr.verificationStatus,
    grades: tr.grades || [],
    hierarchyTerminology: tr.hierarchyTerminology,
    subjects: fullSubjects,
  };
});

fs.writeFileSync(
  path.join(mobileAssetsDir, "curriculum_catalog.json"),
  JSON.stringify({
    academicYear: "2026-2027",
    countries: flutterCountries,
    tracks: flutterTracks,
  })
);
console.log(`Generated mobile/assets/curriculum_catalog.json (${flutterTracks.length} tracks).`);
