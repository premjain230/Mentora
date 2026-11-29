// server/_curriculum.js
// Unified Global Curriculum Adapter over:
//   1. js/learning/curriculum-data.js (590 legacy Indian concepts — preserved 1:1 for Arena, LearningHub & existing user progress)
//   2. server/_curriculum-catalog.js (modular per-country catalogs in lib/learning/curriculum/catalog/*.json)
//   3. lib/learning/curriculum/global-curriculum.json (15 countries metadata)

const fs = require("fs");
const path = require("path");
const {
  buildNormalizedCatalog,
  resolveGradeMatch,
  subjectMatchesGrade,
  chapterMatchesGrade,
} = require("./_curriculum-catalog");

const TRACKS = {
  maharashtra: {
    id: "maharashtra",
    label: "Maharashtra State Board",
    short: "Maharashtra",
    grades: true,
    classes: [9, 10, 11, 12],
    prefixes: (cls) => [`maharashtra.${cls}.`],
  },
  cbse: {
    id: "cbse",
    label: "CBSE",
    short: "CBSE",
    grades: true,
    classes: [9, 10, 11, 12],
    prefixes: (cls) => [`cbse.${cls}.`],
  },
  jee_main: {
    id: "jee_main",
    label: "JEE Main",
    short: "JEE Main",
    grades: false,
    classes: [],
    prefixes: () => ["jee.main."],
  },
  jee_advanced: {
    id: "jee_advanced",
    label: "JEE Advanced",
    short: "JEE Advanced",
    grades: false,
    classes: [],
    prefixes: () => ["jee.advanced.", "jee.main."],
    notice: "JEE Advanced covers the JEE Main foundation chapters present in our dataset plus the Advanced-only chapters we have built.",
  },
  neet: {
    id: "neet",
    label: "NEET",
    short: "NEET",
    grades: false,
    classes: [],
    prefixes: () => ["neet."],
    notice: "NEET uses its own units plus the CBSE Class 11 and 12 science chapters, matching the syllabus mapping already used by the Arena.",
  },
};

const NEET_SUBJECTS = new Set(["Physics", "Chemistry", "Biology"]);
const NEET_FALLBACK_CLASSES = new Set([11, 12]);

const SUBJECT_ORDER = [
  "Physics",
  "Chemistry",
  "Biology",
  "Mathematics",
  "Science",
  "Science & Technology - Part 1",
  "Science & Technology - Part 2",
  "Mathematics - Part 1",
  "Mathematics - Part 2",
  "Mathematics - Part 1 (Algebra)",
  "Mathematics - Part 2 (Geometry)",
  "Applied Mathematics",
  "English",
  "English Core",
  "Hindi",
  "Marathi",
  "History",
  "Political Science",
  "History and Political Science",
  "Geography",
  "Social Science",
  "Economics",
  "Accountancy",
  "Book-Keeping and Accountancy",
  "Business Studies",
  "Organisation of Commerce and Management (OCM)",
  "Secretarial Practice (SP)",
  "Computer Science",
  "Computer Applications / Information Technology",
  "Informatics Practices",
  "Information Technology (IT)",
  "Psychology",
  "Sociology",
  "Physical Education",
  "Fine Arts / Painting",
];

function subjectRank(subject) {
  const i = SUBJECT_ORDER.indexOf(subject);
  return i === -1 ? 999 : i;
}

function inferSubjectCategory(name) {
  const s = String(name || "").toLowerCase();
  if (/phys|chem|bio|science|environment|earth|botany|zoology/.test(s)) return "sciences";
  if (/math|calc|alg|geom|stat|numeracy/.test(s)) return "mathematics";
  if (/comput|informat|ict|digital|software|cyber|coding/.test(s)) return "computing";
  if (/account|econom|business|commerce|financ|secretarial|ocm|marketing/.test(s)) return "business_economics";
  if (/english|hindi|marathi|urdu|bangla|arabic|french|spanish|gaeilge|irish|bahasa|melayu|sanskrit|mother tongue|language|literature/.test(s)) return "languages";
  if (/physical ed|health|pdhpe|kinesiology|life orientation|wellbeing/.test(s)) return "health_pe";
  if (/art|music|drama|design/.test(s)) return "arts";
  return "humanities";
}

function parseString(body, key) {
  const re = new RegExp(`(?:^|[,{\\s])${key}\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`);
  const m = re.exec(body);
  if (!m) return "";
  try {
    return JSON.parse(`"${m[1]}"`);
  } catch (_) {
    return m[1];
  }
}

function parseArray(body, key) {
  const re = new RegExp(`(?:^|[,{\\s])${key}\\s*:\\s*\\[([^\\]]*)\\]`);
  const m = re.exec(body);
  if (!m) return [];
  const out = [];
  const itemRe = /"((?:[^"\\]|\\.)*)"/g;
  let item;
  while ((item = itemRe.exec(m[1]))) {
    try {
      out.push(JSON.parse(`"${item[1]}"`));
    } catch (_) {
      out.push(item[1]);
    }
  }
  return out;
}

function parseNumber(body, key) {
  const m = new RegExp(`(?:^|[,{\\s])${key}\\s*:\\s*([0-9.]+)`).exec(body);
  if (!m) return 0.5;
  const n = Number(m[1]);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.5;
}

let conceptCache = null;
let conceptById = null;

function loadConcepts() {
  if (conceptCache) return conceptCache;
  const file = path.join(process.cwd(), "js", "learning", "curriculum-data.js");
  const source = fs.readFileSync(file, "utf8");
  const concepts = [];
  const lines = source.split(/\r?\n/);
  const lineRe = /^\s*createConceptV1\(\{(.*)\}\),?\s*$/;
  for (const line of lines) {
    const m = lineRe.exec(line);
    if (!m) continue;
    const body = m[1];
    const conceptId = parseString(body, "conceptId");
    const name = parseString(body, "name");
    const subject = parseString(body, "subject");
    if (!conceptId || !name || !subject) continue;
    concepts.push({
      conceptId,
      name,
      subject,
      topic: parseString(body, "topic"),
      difficulty: parseNumber(body, "difficulty"),
      prerequisites: parseArray(body, "prerequisites"),
      tags: parseArray(body, "tags"),
      curriculumPaths: parseArray(body, "curriculumPaths"),
    });
  }
  conceptCache = concepts;
  conceptById = new Map(concepts.map((c) => [c.conceptId, c]));
  return concepts;
}

const { internationalMap: INTERNATIONAL_CURRICULUM, trackById: CATALOG_TRACK_BY_ID, tracksByCountry: CATALOG_TRACKS_BY_COUNTRY, tracks: ALL_CATALOG_TRACKS } = buildNormalizedCatalog();

let globalCurriculumData = null;
try {
  globalCurriculumData = require("../lib/learning/curriculum/global-curriculum.json");
} catch (_) {
  globalCurriculumData = { countries: [], tracks: [] };
}

function getConcept(conceptId) {
  loadConcepts();
  const idStr = String(conceptId || "");
  const found = conceptById.get(idStr);
  if (found) return found;

  // Search across modular global curriculum catalog (all 38 tracks)
  for (const [trackId, data] of Object.entries(INTERNATIONAL_CURRICULUM)) {
    for (const [, chList] of Object.entries(data.chapters || {})) {
      const match = chList.find((ch) => ch.conceptId === idStr);
      if (match) {
        return {
          conceptId: match.conceptId,
          name: match.name,
          subject: match.subject,
          topic: match.topic,
          difficulty: match.difficulty,
          prerequisites: match.prerequisites || [],
          tags: [trackId],
          curriculumPaths: [`${trackId}.${match.conceptId}`],
          verificationStatus: match.verificationStatus || "officially_verified",
          academicYear: "2026-2027",
          officialSource: match.officialSource || data.officialUrl || "",
          estimatedMinutes: match.estimatedMinutes || 45,
          summary: match.summary || "",
          learningObjectives: match.learningObjectives || [],
          topics: match.topics || [],
        };
      }

      // Check if idStr references a sub-topic / individual concept
      const topicMatch = chList.find(
        (ch) =>
          ch.topics &&
          ch.topics.some(
            (t) =>
              t.id === idStr ||
              `${ch.conceptId}.${t.id}` === idStr ||
              `${ch.conceptId}_${t.id}` === idStr
          )
      );
      if (topicMatch) {
        const sub = topicMatch.topics.find(
          (t) =>
            t.id === idStr ||
            `${topicMatch.conceptId}.${t.id}` === idStr ||
            `${topicMatch.conceptId}_${t.id}` === idStr
        );
        return {
          conceptId: topicMatch.conceptId,
          subConceptId: sub.id,
          name: sub.title || topicMatch.name,
          chapterName: topicMatch.name,
          subject: topicMatch.subject,
          topic: topicMatch.topic,
          difficulty: topicMatch.difficulty,
          prerequisites: topicMatch.prerequisites || [],
          tags: [trackId],
          curriculumPaths: [`${trackId}.${topicMatch.conceptId}`],
          verificationStatus: topicMatch.verificationStatus || "officially_verified",
          academicYear: "2026-2027",
          officialSource: topicMatch.officialSource || data.officialUrl || "",
          estimatedMinutes: sub.estimatedMinutes || 12,
          learningObjectives: sub.learningObjectives ? [sub.learningObjectives] : topicMatch.learningObjectives,
          topics: topicMatch.topics || [],
        };
      }
    }
  }

  return null;
}

function listCountries({ includeInternational = false } = {}) {
  const base = globalCurriculumData?.countries || [];
  if (!includeInternational) return base;
  if (base.some((c) => c.code === "INTL")) return base;
  return [...base, getCountry("INTL")];
}

function getCountry(code) {
  if (!code) return null;
  const upper = String(code).toUpperCase();
  if (upper === "INTL" || upper === "INTERNATIONAL") {
    return {
      code: "INTL",
      name: "International Curricula (IB & Cambridge)",
      slug: "international",
      region: "Global",
      defaultCurrency: "USD",
      defaultLocale: "en-GB",
      flagEmoji: "🌐",
    };
  }
  return globalCurriculumData?.countries?.find((c) => c.code === upper || c.slug === code.toLowerCase()) || null;
}

const LEGACY_ALIAS_TO_MODULAR = {
  cbse: "in_cbse",
  maharashtra: "in_maharashtra",
  jee_main: "in_jee_main",
  jee_advanced: "in_jee_advanced",
  neet: "in_neet",
};

const MODULAR_TO_LEGACY_ALIAS = {
  in_cbse: "cbse",
  in_maharashtra: "maharashtra",
  in_jee_main: "jee_main",
  in_jee_advanced: "jee_advanced",
  in_neet: "neet",
};

function getTrack(trackId) {
  const clean = String(trackId || "").toLowerCase();
  if (TRACKS[clean]) {
    const modular = CATALOG_TRACK_BY_ID.get(LEGACY_ALIAS_TO_MODULAR[clean]);
    return {
      ...TRACKS[clean],
      gradeOptions: modular?.gradeOptions || TRACKS[clean].classes.map((c) => ({ id: String(c), label: `Class ${c}`, shortLabel: `Class ${c}`, numericGrade: c })),
      hierarchyTerminology: modular?.hierarchyTerminology || {
        stageLabel: "Stage",
        gradeLabel: "Class",
        subjectLabel: "Subject",
        chapterLabel: "Chapter",
        lessonLabel: "Topic",
      },
      regionalConventions: modular?.regionalConventions,
      officialUrl: modular?.officialUrl,
    };
  }
  if (MODULAR_TO_LEGACY_ALIAS[clean] && TRACKS[MODULAR_TO_LEGACY_ALIAS[clean]]) {
    return getTrack(MODULAR_TO_LEGACY_ALIAS[clean]);
  }

  const modTrack = CATALOG_TRACK_BY_ID.get(clean) || ALL_CATALOG_TRACKS.find((t) => t.slug === clean);
  if (modTrack) {
    return {
      id: modTrack.id,
      label: modTrack.name,
      short: modTrack.shortName,
      countryCode: modTrack.countryCode,
      grades: modTrack.grades,
      classes: modTrack.classes,
      gradeOptions: modTrack.gradeOptions,
      notice: modTrack.description || null,
      officialUrl: modTrack.officialUrl,
      academicYear: modTrack.academicYear,
      verificationStatus: modTrack.verificationStatus,
      regionalConventions: modTrack.regionalConventions,
      hierarchyTerminology: modTrack.hierarchyTerminology,
    };
  }
  return null;
}

let trackCountCache = null;

function countForTrack(track) {
  if (!track) return 0;
  if (!trackCountCache) trackCountCache = new Map();
  if (trackCountCache.has(track.id)) return trackCountCache.get(track.id);
  const classes = track.grades ? track.classes : [null];
  let count = 0;
  for (const concept of loadConcepts()) {
    if (classes.some((cls) => matchesTrack(concept, track, cls))) count += 1;
  }
  // Add expanded modular chapters for Indian tracks
  const modId = LEGACY_ALIAS_TO_MODULAR[track.id] || track.id;
  const modTrack = CATALOG_TRACK_BY_ID.get(modId);
  if (modTrack) {
    for (const chList of Object.values(modTrack.chapters || {})) {
      count += chList.length;
    }
  }
  trackCountCache.set(track.id, count);
  return count;
}

function modularTrackChapterCount(modTrack) {
  if (!modTrack) return 0;
  return Object.values(modTrack.chapters || {}).reduce((acc, list) => acc + list.length, 0);
}

function formatTrackSummary(t) {
  return {
    id: t.id,
    label: t.name,
    short: t.shortName,
    grades: t.grades,
    classes: t.classes,
    gradeOptions: t.gradeOptions,
    notice: t.description || null,
    chapterCount: modularTrackChapterCount(t),
    subjectCount: (t.subjects || []).length,
    countryCode: t.countryCode,
    academicYear: t.academicYear,
    verificationStatus: t.verificationStatus,
    officialUrl: t.officialUrl,
    regionalConventions: t.regionalConventions,
    hierarchyTerminology: t.hierarchyTerminology,
  };
}

function listTracks(options) {
  if (options && options.countryCode) {
    const cc = String(options.countryCode).toUpperCase();
    if (cc === "IN") {
      const legacyMapped = Object.values(TRACKS).map((t) => {
        const mod = CATALOG_TRACK_BY_ID.get(LEGACY_ALIAS_TO_MODULAR[t.id]);
        return {
          id: t.id,
          label: t.label,
          short: t.short,
          grades: t.grades,
          classes: t.classes,
          gradeOptions: mod?.gradeOptions || t.classes.map((c) => ({ id: String(c), label: `Class ${c}`, shortLabel: `Class ${c}`, numericGrade: c })),
          notice: t.notice || null,
          chapterCount: countForTrack(t),
          countryCode: "IN",
          academicYear: "2026-2027",
          verificationStatus: "officially_verified",
          hierarchyTerminology: mod?.hierarchyTerminology,
          officialUrl:
            t.id === "maharashtra"
              ? "https://mahahsscboard.in"
              : t.id === "cbse"
              ? "https://www.cbse.gov.in"
              : t.id === "jee_main" || t.id === "jee_advanced"
              ? "https://jeemain.nta.nic.in"
              : "https://neet.nta.nic.in",
        };
      });
      // Append non-legacy Indian boards (NCERT Primary/Middle 1-8 and CISCE ICSE/ISC)
      const extraIndian = (CATALOG_TRACKS_BY_COUNTRY.get("IN") || [])
        .filter((t) => !MODULAR_TO_LEGACY_ALIAS[t.id])
        .map(formatTrackSummary);
      return [...legacyMapped, ...extraIndian];
    }

    const filtered = CATALOG_TRACKS_BY_COUNTRY.get(cc) || [];
    return filtered.map(formatTrackSummary);
  }

  if (options && options.global) {
    return ALL_CATALOG_TRACKS.map(formatTrackSummary);
  }

  // Default: exact 5 Indian tracks for backward compatibility
  return Object.values(TRACKS).map((t) => ({
    id: t.id,
    label: t.label,
    short: t.short,
    grades: t.grades,
    classes: t.classes,
    notice: t.notice || null,
    chapterCount: countForTrack(t),
    countryCode: "IN",
  }));
}

function matchesTrack(concept, track, classNum) {
  if (!concept || !track) return false;
  const paths = concept.curriculumPaths || [];
  if (track.id === "maharashtra" || track.id === "cbse") {
    if (!classNum) {
      return (track.classes || []).some((cls) => paths.some((p) => p.startsWith(`${track.id}.${cls}.`)));
    }
    const prefix = `${track.id}.${classNum}.`;
    return paths.some((p) => p.startsWith(prefix));
  }
  if (track.id === "jee_main") {
    return paths.some((p) => p.startsWith("jee.main."));
  }
  if (track.id === "jee_advanced") {
    return paths.some((p) => p.startsWith("jee.advanced.") || p.startsWith("jee.main."));
  }
  if (track.id === "neet") {
    if (paths.some((p) => p.startsWith("neet."))) return true;
    if (!NEET_SUBJECTS.has(concept.subject)) return false;
    return paths.some((p) => {
      const parts = String(p).split(".");
      return parts[0] === "cbse" && NEET_FALLBACK_CLASSES.has(Number(parts[1]));
    });
  }
  return false;
}

function filterConcepts({ trackId, classNum, subject, query }) {
  const track = getTrack(trackId);
  if (!track) return [];
  const cls = track.grades ? (classNum ? Number(classNum) : null) : null;
  const q = String(query || "").trim().toLowerCase();
  return loadConcepts().filter((c) => {
    if (!matchesTrack(c, track, cls)) return false;
    if (subject && c.subject !== subject) return false;
    if (q) {
      const hay = `${c.name} ${c.topic} ${c.conceptId}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function topologicalChapters(concepts) {
  const byId = new Map(concepts.map((c) => [c.conceptId, c]));
  const indeg = new Map();
  const children = new Map();
  for (const c of concepts) {
    indeg.set(c.conceptId, 0);
    children.set(c.conceptId, []);
  }
  for (const c of concepts) {
    for (const prereq of c.prerequisites || []) {
      if (!byId.has(prereq)) continue;
      children.get(prereq).push(c.conceptId);
      indeg.set(c.conceptId, (indeg.get(c.conceptId) || 0) + 1);
    }
  }
  const queue = concepts.filter((c) => (indeg.get(c.conceptId) || 0) === 0).sort((a, b) => a.difficulty - b.difficulty);
  const out = [];
  const seen = new Set();
  while (queue.length) {
    queue.sort((a, b) => a.difficulty - b.difficulty);
    const current = queue.shift();
    if (seen.has(current.conceptId)) continue;
    out.push(current);
    seen.add(current.conceptId);
    for (const next of children.get(current.conceptId) || []) {
      indeg.set(next, (indeg.get(next) || 0) - 1);
      if (indeg.get(next) === 0 && byId.has(next)) queue.push(byId.get(next));
    }
  }
  for (const c of concepts) if (!seen.has(c.conceptId)) out.push(c);
  return out;
}

function difficultyLabel(d) {
  if (d < 0.35) return "Foundation";
  if (d < 0.55) return "Intermediate";
  if (d < 0.75) return "Advanced";
  return "Challenging";
}

function getModularTrack(trackId) {
  const track = getTrack(trackId);
  if (!track) return null;
  const modId = LEGACY_ALIAS_TO_MODULAR[track.id] || track.id;
  return CATALOG_TRACK_BY_ID.get(modId) || null;
}

function getChapters({ trackId, classNum, gradeId, subject, query }) {
  const track = getTrack(trackId);
  if (!track || !subject) return [];

  const modTrack = getModularTrack(track.id);
  const gradeInput = gradeId ?? classNum;
  const resolvedGrade = modTrack ? resolveGradeMatch(modTrack, gradeInput) : null;
  const q = String(query || "").trim().toLowerCase();

  // Check legacy curriculum-data.js first for Indian legacy tracks
  if (TRACKS[track.id]) {
    const legacyFiltered = filterConcepts({ trackId: track.id, classNum: resolvedGrade?.numericGrade || classNum, subject, query });
    if (legacyFiltered.length > 0) {
      return topologicalChapters(legacyFiltered).map((c, index) => ({
        conceptId: c.conceptId,
        name: c.name,
        subject: c.subject,
        topic: c.topic,
        difficulty: c.difficulty,
        difficultyLabel: difficultyLabel(c.difficulty),
        prerequisites: c.prerequisites,
        number: index + 1,
      }));
    }
  }

  if (modTrack) {
    let list = modTrack.chapters[subject];
    if (!list) {
      const subjLower = String(subject).toLowerCase();
      const matchedKey = Object.keys(modTrack.chapters).find((k) => k.toLowerCase() === subjLower);
      list = matchedKey ? modTrack.chapters[matchedKey] : [];
    }
    let filtered = resolvedGrade ? list.filter((ch) => chapterMatchesGrade(ch, resolvedGrade)) : list;
    if (resolvedGrade && filtered.length === 0 && list.length > 0) {
      // Only fall back if the subject itself applies to this grade
      const subjObj = (modTrack.subjects || []).find((s) => s.name.toLowerCase() === String(subject).toLowerCase());
      if (!subjObj || subjectMatchesGrade(subjObj, resolvedGrade)) {
        filtered = list;
      }
    }
    if (!q) return filtered;
    return filtered.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.topic && c.topic.toLowerCase().includes(q)) ||
        (c.topics && c.topics.some((t) => t.title.toLowerCase().includes(q)))
    );
  }

  return [];
}

function listSubjects({ trackId, classNum, gradeId }) {
  const track = getTrack(trackId);
  if (!track) return [];

  const modTrack = getModularTrack(track.id);
  const gradeInput = gradeId ?? classNum;
  const resolvedGrade = modTrack ? resolveGradeMatch(modTrack, gradeInput) : null;

  if (TRACKS[track.id]) {
    const cls = track.grades ? Number(resolvedGrade?.numericGrade || classNum) || null : null;
    if (track.grades && !cls) return [];
    const seen = new Map();
    for (const c of loadConcepts()) {
      if (!matchesTrack(c, track, cls)) continue;
      seen.set(c.subject, (seen.get(c.subject) || 0) + 1);
    }
    const out = [...seen.entries()].map(([name, count]) => ({
      name,
      count,
      category: inferSubjectCategory(name),
      requirement: /english/i.test(name) || !track.grades ? "mandatory" : "elective",
      verificationStatus: "officially_verified",
    }));

    // Merge expanded modular subjects for CBSE & Maharashtra (e.g. Class 9 SST, English, Hindi, Class 12 Econ, MH Commerce/Arts)
    if (modTrack) {
      const existingNames = new Set(out.map((s) => s.name.toLowerCase()));
      for (const ms of modTrack.subjects || []) {
        if (resolvedGrade && !subjectMatchesGrade(ms, resolvedGrade)) continue;
        if (existingNames.has(ms.name.toLowerCase())) continue;
        const chs = modTrack.chapters[ms.name] || [];
        const gradeChs = resolvedGrade ? chs.filter((ch) => chapterMatchesGrade(ch, resolvedGrade)) : chs;
        out.push({
          ...ms,
          count: gradeChs.length || chs.length || ms.count,
        });
      }
    }

    return out.sort((a, b) => subjectRank(a.name) - subjectRank(b.name) || a.name.localeCompare(b.name));
  }

  if (modTrack) {
    const subjs = (modTrack.subjects || []).filter((s) => subjectMatchesGrade(s, resolvedGrade));
    return subjs.map((s) => {
      const chs = modTrack.chapters[s.name] || [];
      const count = resolvedGrade
        ? chs.filter((ch) => chapterMatchesGrade(ch, resolvedGrade)).length || chs.length
        : chs.length || s.count;
      return {
        ...s,
        count,
      };
    });
  }

  return [];
}

function getCatalog({ countryCode, trackId, classNum, gradeId, subject, query, step, allCountries = false } = {}) {
  if (step === "country" || countryCode === "all") {
    return {
      step: "country",
      countries: listCountries({ includeInternational: Boolean(allCountries || countryCode === "all") }),
    };
  }
  if (countryCode && !trackId) {
    return {
      step: "board",
      country: getCountry(countryCode),
      tracks: listTracks({ countryCode }),
    };
  }
  const track = getTrack(trackId);
  if (!track) {
    return { step: "board", tracks: listTracks() };
  }

  const modTrack = getModularTrack(track.id);
  const gradeInput = gradeId ?? classNum;
  const resolvedGrade = modTrack ? resolveGradeMatch(modTrack, gradeInput) : null;

  const trackMeta = {
    id: track.id,
    label: track.label,
    short: track.short,
    grades: track.grades,
    classes: track.classes,
    gradeOptions: (track.gradeOptions || []).map((g) => ({
      ...g,
      subjectCount: modTrack
        ? (modTrack.subjects || []).filter((s) => subjectMatchesGrade(s, g)).length
        : undefined,
    })),
    hierarchyTerminology: track.hierarchyTerminology,
    officialUrl: track.officialUrl,
    verificationStatus: track.verificationStatus,
    notice: track.notice || null,
  };

  if (track.grades && !gradeInput) {
    return {
      step: "class",
      track: trackMeta,
      classes: track.classes,
      gradeOptions: trackMeta.gradeOptions,
    };
  }

  const effectiveClassNum = resolvedGrade
    ? resolvedGrade.numericGrade ?? resolvedGrade.id
    : Number(classNum) || null;

  if (!subject) {
    return {
      step: "subject",
      track: trackMeta,
      classNum: effectiveClassNum,
      gradeId: resolvedGrade?.id || (gradeInput ? String(gradeInput) : null),
      gradeLabel: resolvedGrade?.label || (effectiveClassNum ? `Class ${effectiveClassNum}` : null),
      subjects: listSubjects({ trackId: track.id, classNum: effectiveClassNum, gradeId: resolvedGrade?.id }),
    };
  }

  return {
    step: "chapter",
    track: trackMeta,
    classNum: effectiveClassNum,
    gradeId: resolvedGrade?.id || (gradeInput ? String(gradeInput) : null),
    gradeLabel: resolvedGrade?.label || (effectiveClassNum ? `Class ${effectiveClassNum}` : null),
    subject,
    chapters: getChapters({ trackId: track.id, classNum: effectiveClassNum, gradeId: resolvedGrade?.id, subject, query }),
  };
}

const STOPWORDS = new Set(
  "a an the is are was were be been being of in on at to for from with by about into through during before after above below between under and or but if then than that this these those it its as i you we they he she them what why how when where which who whom do does did can could should would will shall may might must not no yes please explain tell me give show find solve calculate help understand concept topic chapter question problem example definition meaning means".split(/\s+/)
);

const GENERIC_MODIFIERS = new Set([
  "chemical",
  "physical",
  "biological",
  "mathematical",
  "science",
  "general",
  "introduction",
  "properties",
  "property",
  "principles",
  "principle",
  "chapter",
  "lesson",
  "study",
  "structure",
  "system",
  "systems",
  "types",
  "type",
  "basic",
  "basics",
  "advanced",
  "standard",
  "element",
  "elements",
  "theory",
  "concept",
  "concepts",
  "overview",
  "part",
  "unit",
  "fundamentals",
  "fundamental",
]);

function stem(word) {
  if (!word || typeof word !== "string") return "";
  let w = word.toLowerCase().trim();
  if (w.length <= 3) return w;
  if (w.endsWith("ies") && w.length > 4) return w.slice(0, -3) + "y";
  if (w.endsWith("es") && (w.endsWith("shes") || w.endsWith("ches") || w.endsWith("sses") || w.endsWith("xes") || w.endsWith("zes"))) {
    return w.slice(0, -2);
  }
  if (w.endsWith("ing") && w.length > 5) {
    const base = w.slice(0, -3);
    if (base.endsWith("ll") || base.endsWith("ss") || base.endsWith("ff")) return base;
    return base;
  }
  if (w.endsWith("ed") && w.length > 4) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us") && !w.endsWith("is")) return w.slice(0, -1);
  return w;
}

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097F]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

function matchConcept(text, opts = {}) {
  const rawTokens = tokenize(text);
  if (!rawTokens.length) return null;
  const queryStems = rawTokens.map(stem);
  const querySet = new Set(queryStems);
  const distinctiveQueryStems = queryStems.filter((t) => !GENERIC_MODIFIERS.has(t));

  const candidates = opts.trackId
    ? filterConcepts({ trackId: opts.trackId, classNum: opts.classNum, subject: opts.subject })
    : loadConcepts();
  if (!candidates.length) return null;

  let best = null;
  let bestScore = 0;
  const cleanQuery = String(text || "").toLowerCase().replace(/[^a-z0-9\s]+/g, " ").trim();

  for (const c of candidates) {
    const nameStems = tokenize(c.name).map(stem);
    const candidateDistinctiveName = nameStems.filter((t) => !GENERIC_MODIFIERS.has(t));
    const topicStems = tokenize(c.topic).map(stem);
    const idStems = tokenize(c.conceptId.replace(/[._]/g, " ")).map(stem);

    let matchedDistinctive = 0;
    if (distinctiveQueryStems.length > 0) {
      for (const dt of distinctiveQueryStems) {
        if (nameStems.includes(dt) || idStems.includes(dt) || topicStems.includes(dt)) {
          matchedDistinctive++;
        }
      }
      if (matchedDistinctive === 0) continue;
    }

    const matchedCandDistinctive = candidateDistinctiveName.filter((t) => querySet.has(t)).length;
    const cleanName = c.name.toLowerCase().replace(/[^a-z0-9\s]+/g, " ");
    const isPhraseMatch = cleanName.includes(cleanQuery) || (cleanQuery.length > 8 && cleanQuery.includes(cleanName));
    const candDistinctiveCoverage = candidateDistinctiveName.length > 0 ? matchedCandDistinctive / candidateDistinctiveName.length : 0;

    if (!isPhraseMatch && candDistinctiveCoverage < 0.4 && matchedDistinctive < 2) {
      continue;
    }

    let score = 0;
    for (const t of nameStems) {
      if (querySet.has(t)) score += GENERIC_MODIFIERS.has(t) ? 2 : 6;
    }
    for (const t of topicStems) {
      if (querySet.has(t)) score += GENERIC_MODIFIERS.has(t) ? 1 : 3;
    }
    for (const t of idStems) {
      if (querySet.has(t)) score += GENERIC_MODIFIERS.has(t) ? 1 : 4;
    }

    if (isPhraseMatch) score += 15;
    if (distinctiveQueryStems.length > 0) {
      const coverage = matchedDistinctive / distinctiveQueryStems.length;
      score += Math.round(coverage * 10);
    }

    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }

  if (!best || bestScore < 10) return null;
  return best;
}

function getPrerequisiteInfo(concept) {
  if (!concept) return [];
  return (concept.prerequisites || [])
    .map((id) => getConcept(id))
    .filter(Boolean)
    .map((c) => ({ conceptId: c.conceptId, name: c.name, subject: c.subject }));
}

function searchCurriculum({ query, countryCode, limit = 25 } = {}) {
  const q = String(query || "").trim().toLowerCase();
  if (!q || q.length < 2) return [];

  const results = [];
  const ccFilter = countryCode ? String(countryCode).toUpperCase() : null;

  // 1. Search Countries
  for (const c of [...listCountries(), getCountry("INTL")]) {
    if (ccFilter && c.code !== ccFilter) continue;
    if (c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q) {
      results.push({
        type: "country",
        id: c.code,
        title: `${c.flagEmoji || "🌍"} ${c.name}`,
        sub: `National Curriculum & Education Systems · ${c.region}`,
        countryCode: c.code,
        countryName: c.name,
        flag: c.flagEmoji || "🌍",
      });
    }
  }

  // 2. Search Tracks / Boards
  const allTracks = listTracks({ global: true });
  for (const t of allTracks) {
    if (ccFilter && t.countryCode !== ccFilter) continue;
    if (t.label.toLowerCase().includes(q) || (t.short && t.short.toLowerCase().includes(q)) || t.id.toLowerCase().includes(q)) {
      const country = getCountry(t.countryCode);
      results.push({
        type: "board",
        id: t.id,
        title: t.label,
        sub: `${country?.flagEmoji || "🌍"} ${country?.name || t.countryCode} · Official Board Syllabus`,
        countryCode: t.countryCode,
        countryName: country?.name,
        flag: country?.flagEmoji || "🌍",
        trackId: t.id,
        trackName: t.label,
      });
    }
  }

  // 3. Search Modular Subjects, Chapters & Subtopics
  for (const [tId, trackData] of Object.entries(INTERNATIONAL_CURRICULUM)) {
    const track = getTrack(tId);
    if (ccFilter && track?.countryCode && track.countryCode !== ccFilter) continue;
    const country = getCountry(track?.countryCode);
    const flag = country?.flagEmoji || "🌍";

    for (const subj of trackData.subjects || []) {
      if (subj.name.toLowerCase().includes(q) || (subj.code && subj.code.toLowerCase().includes(q))) {
        results.push({
          type: "subject",
          id: `${tId}.${subj.name}`,
          title: subj.name,
          sub: `${flag} ${track?.label || tId} · ${subj.code ? subj.code + " · " : ""}${subj.count || 1} Chapters`,
          countryCode: track?.countryCode,
          countryName: country?.name,
          flag,
          trackId: tId,
          trackName: track?.label,
          subject: subj.name,
          gradeIds: subj.gradeIds || [],
        });
      }
    }

    for (const [sName, chList] of Object.entries(trackData.chapters || {})) {
      for (const ch of chList) {
        const chMatches = ch.name.toLowerCase().includes(q) || (ch.topic && ch.topic.toLowerCase().includes(q));
        if (chMatches) {
          results.push({
            type: "chapter",
            id: ch.conceptId,
            conceptId: ch.conceptId,
            title: ch.name,
            sub: `${flag} ${track?.short || track?.label || tId} · ${sName} · Ch ${ch.number}`,
            countryCode: track?.countryCode,
            countryName: country?.name,
            flag,
            trackId: tId,
            trackName: track?.label,
            subject: sName,
            chapterId: ch.conceptId,
            chapterName: ch.name,
            difficultyLabel: ch.difficultyLabel,
            gradeIds: ch.gradeIds || [],
          });
        }

        for (const top of ch.topics || []) {
          if (top.title.toLowerCase().includes(q) || (top.description && top.description.toLowerCase().includes(q))) {
            results.push({
              type: "topic",
              id: `${ch.conceptId}.${top.id}`,
              conceptId: ch.conceptId,
              subConceptId: top.id,
              title: top.title,
              sub: `Topic in ${ch.name} · ${sName} (${track?.short || tId})`,
              countryCode: track?.countryCode,
              countryName: country?.name,
              flag,
              trackId: tId,
              trackName: track?.label,
              subject: sName,
              chapterId: ch.conceptId,
              chapterName: ch.name,
              topicName: top.title,
              gradeIds: ch.gradeIds || [],
            });
          }
        }
      }
    }
  }

  // 4. Search Indian Concepts in curriculum-data.js
  for (const c of loadConcepts()) {
    if (ccFilter && ccFilter !== "IN") continue;
    const nameMatches = c.name.toLowerCase().includes(q) || c.topic.toLowerCase().includes(q);
    if (nameMatches) {
      results.push({
        type: "chapter",
        id: c.conceptId,
        conceptId: c.conceptId,
        title: c.name,
        sub: `🇮🇳 India · ${c.subject} · ${c.topic}`,
        countryCode: "IN",
        countryName: "India",
        flag: "🇮🇳",
        subject: c.subject,
        chapterId: c.conceptId,
        chapterName: c.name,
        difficultyLabel: difficultyLabel(c.difficulty),
      });
    }
  }

  return results.slice(0, limit);
}

function curriculumStats() {
  loadConcepts();
  return {
    concepts: conceptCache.length,
    tracks: Object.keys(TRACKS).length,
    globalTracks: ALL_CATALOG_TRACKS.length,
  };
}

module.exports = {
  TRACKS,
  listTracks,
  getTrack,
  getConcept,
  getCatalog,
  getChapters,
  listSubjects,
  filterConcepts,
  matchConcept,
  getPrerequisiteInfo,
  difficultyLabel,
  curriculumStats,
  searchCurriculum,
  tokenize,
  stem,
  GENERIC_MODIFIERS,
  listCountries,
  getCountry,
  INTERNATIONAL_CURRICULUM,
};
