/**
 * One-time migration helper to extract existing international tracks & subjects
 * from server/_international-curriculum.js and lib/learning/curriculum/global-curriculum.json
 * into modular per-country files under lib/learning/curriculum/catalog/<cc>.json.
 */
import fs from "fs";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { INTERNATIONAL_CURRICULUM } = require("../server/_international-curriculum.js");
const globalCurriculum = require("../lib/learning/curriculum/global-curriculum.json");

const OUT_DIR = path.resolve("lib/learning/curriculum/catalog");
fs.mkdirSync(OUT_DIR, { recursive: true });

const TRACK_COUNTRY_OVERRIDE = {
  au_nsw_hsc: "AU",
  intl_cambridge: "INTL",
  intl_ib: "INTL",
};

const byIdTrackMeta = new Map(globalCurriculum.tracks.map((t) => [t.id, t]));

// Group tracks by country code
const countryBuckets = new Map();
for (const c of globalCurriculum.countries) {
  countryBuckets.set(c.code.toLowerCase(), {
    countryCode: c.code,
    countryName: c.name,
    tracks: [],
  });
}
countryBuckets.set("intl", {
  countryCode: "INTL",
  countryName: "International Curricula",
  tracks: [],
});

// Add tracks from global-curriculum.json first (including Indian tracks)
for (const t of globalCurriculum.tracks) {
  const cc = (t.countryCode || "IN").toLowerCase();
  const bucket = countryBuckets.get(cc) || countryBuckets.get("intl");
  const intlData = INTERNATIONAL_CURRICULUM[t.id];
  const subjects = [];

  if (intlData && Array.isArray(intlData.subjects)) {
    for (const s of intlData.subjects) {
      const chs = (intlData.chapters && intlData.chapters[s.name]) || [];
      subjects.push({
        id: s.id,
        name: s.name,
        code: s.code || "",
        category: s.category || "stem",
        requirement: "core",
        verificationStatus: s.verificationStatus || t.verificationStatus || "partially_verified",
        academicYear: s.academicYear || "2026-2027",
        sourceUrl: s.sourceUrl || t.officialUrl || "",
        description: s.description || "",
        chapters: chs.map((ch) => ({
          conceptId: ch.conceptId,
          name: ch.name,
          topic: ch.topic || s.name,
          difficulty: ch.difficulty ?? 0.5,
          difficultyLabel: ch.difficultyLabel || "Intermediate",
          prerequisites: ch.prerequisites || [],
          number: ch.number || 1,
          verificationStatus: ch.verificationStatus || "officially_verified",
          officialSource: ch.officialSource || s.sourceUrl || t.officialUrl || "",
          estimatedMinutes: ch.estimatedMinutes || 45,
          learningObjectives: ch.learningObjectives || [],
          topics: ch.topics || [],
        })),
      });
    }
  }

  bucket.tracks.push({
    id: t.id,
    countryCode: t.countryCode,
    name: t.name,
    shortName: t.shortName,
    slug: t.slug,
    authorityType: t.authorityType,
    description: t.description,
    officialUrl: t.officialUrl,
    academicYear: t.academicYear || "2026-2027",
    verificationStatus: t.verificationStatus || "partially_verified",
    supportedLocales: t.supportedLocales || ["en"],
    regionalConventions: t.regionalConventions,
    hierarchyTerminology: t.hierarchyTerminology,
    grades: t.id === "us_ap" || t.id === "us_sat" || t.id.startsWith("in_jee") || t.id === "in_neet" ? [] : undefined,
    subjects,
  });
}

// Add tracks present only in INTERNATIONAL_CURRICULUM (au_nsw_hsc, intl_cambridge, intl_ib)
for (const [tId, intlData] of Object.entries(INTERNATIONAL_CURRICULUM)) {
  if (byIdTrackMeta.has(tId)) continue;
  const cc = (TRACK_COUNTRY_OVERRIDE[tId] || "INTL").toLowerCase();
  const bucket = countryBuckets.get(cc);
  const subjects = (intlData.subjects || []).map((s) => {
    const chs = (intlData.chapters && intlData.chapters[s.name]) || [];
    return {
      id: s.id,
      name: s.name,
      code: s.code || "",
      category: s.category || "stem",
      requirement: "elective",
      verificationStatus: s.verificationStatus || "officially_verified",
      academicYear: s.academicYear || "2026-2027",
      sourceUrl: s.sourceUrl || intlData.officialUrl || "",
      description: s.description || "",
      chapters: chs.map((ch) => ({
        conceptId: ch.conceptId,
        name: ch.name,
        topic: ch.topic || s.name,
        difficulty: ch.difficulty ?? 0.5,
        difficultyLabel: ch.difficultyLabel || "Intermediate",
        prerequisites: ch.prerequisites || [],
        number: ch.number || 1,
        verificationStatus: ch.verificationStatus || "officially_verified",
        officialSource: ch.officialSource || s.sourceUrl || intlData.officialUrl || "",
        estimatedMinutes: ch.estimatedMinutes || 45,
        learningObjectives: ch.learningObjectives || [],
        topics: ch.topics || [],
      })),
    };
  });

  bucket.tracks.push({
    id: tId,
    countryCode: TRACK_COUNTRY_OVERRIDE[tId] || "INTL",
    name:
      tId === "au_nsw_hsc"
        ? "NSW Higher School Certificate (NESA HSC)"
        : tId === "intl_cambridge"
        ? "Cambridge International (IGCSE & International AS/A-Level)"
        : "International Baccalaureate (IB MYP & Diploma Programme)",
    shortName:
      tId === "au_nsw_hsc"
        ? "NSW HSC"
        : tId === "intl_cambridge"
        ? "Cambridge IGCSE / A-Level"
        : "IB DP / MYP",
    slug: tId.replace(/_/g, "-"),
    authorityType: "awarding_body_exam_board",
    description:
      tId === "au_nsw_hsc"
        ? "New South Wales Education Standards Authority (NESA) Preliminary & HSC courses."
        : tId === "intl_cambridge"
        ? "Cambridge Assessment International Education syllabi for IGCSE and International A-Level."
        : "International Baccalaureate Diploma Programme (SL/HL) and Middle Years Programme.",
    officialUrl: intlData.officialUrl || "",
    academicYear: "2026-2027",
    verificationStatus: "officially_verified",
    supportedLocales: ["en-GB"],
    subjects,
  });
}

for (const [cc, data] of countryBuckets.entries()) {
  const filePath = path.join(OUT_DIR, `${cc}.json`);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  console.log(`Wrote ${cc}.json (${data.tracks.length} tracks)`);
}
