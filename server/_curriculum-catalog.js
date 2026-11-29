/**
 * server/_curriculum-catalog.js
 * Centralized loader and normalizer for the modular global curriculum catalog
 * located in lib/learning/curriculum/catalog/<country>.json.
 *
 * Uses static require() calls so Next.js / Vercel serverless tracing bundles
 * every country module automatically.
 */

const COUNTRIES_DATA = {
  in: require("../lib/learning/curriculum/catalog/in.json"),
  us: require("../lib/learning/curriculum/catalog/us.json"),
  gb: require("../lib/learning/curriculum/catalog/gb.json"),
  ca: require("../lib/learning/curriculum/catalog/ca.json"),
  au: require("../lib/learning/curriculum/catalog/au.json"),
  nz: require("../lib/learning/curriculum/catalog/nz.json"),
  sg: require("../lib/learning/curriculum/catalog/sg.json"),
  ae: require("../lib/learning/curriculum/catalog/ae.json"),
  sa: require("../lib/learning/curriculum/catalog/sa.json"),
  my: require("../lib/learning/curriculum/catalog/my.json"),
  pk: require("../lib/learning/curriculum/catalog/pk.json"),
  bd: require("../lib/learning/curriculum/catalog/bd.json"),
  za: require("../lib/learning/curriculum/catalog/za.json"),
  ng: require("../lib/learning/curriculum/catalog/ng.json"),
  ie: require("../lib/learning/curriculum/catalog/ie.json"),
  intl: require("../lib/learning/curriculum/catalog/intl.json"),
};

function slugifyId(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

function inferVisualType(category, name) {
  const hay = `${category || ""} ${name || ""}`.toLowerCase();
  if (/phys|motion|force|wave|optic|electric|circuit|magnet/.test(hay)) return "simulation";
  if (/chem|atom|bond|molecul|acid|reaction/.test(hay)) return "molecule";
  if (/bio|cell|genetic|ecolog|plant|human|anatomy|life/.test(hay)) return "cell";
  if (/math|calc|alg|geom|trig|stat|prob|function|number/.test(hay)) return "graph";
  if (/hist|pol|gov|civic|law|social|world/.test(hay)) return "timeline";
  if (/geog|earth|climate|env|map/.test(hay)) return "map";
  return "diagram";
}

function normalizeTopics(ch, subject) {
  const rawList = Array.isArray(ch.topics) ? ch.topics : [];
  const total = rawList.length;
  if (total === 0) {
    const objs = Array.isArray(ch.learningObjectives) ? ch.learningObjectives : [];
    const fallbackTitles = objs.length
      ? objs.slice(0, 4).map((o) => String(o).replace(/\.$/, ""))
      : [
          `Foundations of ${ch.name}`,
          `Core Principles & Analysis`,
          `Applied Practice & Review`,
        ];
    return fallbackTitles.map((title, idx) => ({
      id: `${ch.conceptId}_t${idx + 1}`,
      title,
      description: `Curriculum study of ${title} within ${ch.name} (${subject.name}).`,
      learningObjectives: title,
      estimatedMinutes: 12,
      visualType: inferVisualType(subject.category, ch.name),
      practiceType: idx === 0 ? "conceptual" : idx === fallbackTitles.length - 1 ? "application" : "problem_solving",
    }));
  }

  return rawList.map((item, idx) => {
    if (typeof item === "string") {
      const title = item.trim();
      return {
        id: `${ch.conceptId}_${slugifyId(title) || `t${idx + 1}`}`,
        title,
        description: `${title} — key concepts, explanations, and curriculum practice for ${ch.name}.`,
        learningObjectives: `Master ${title} in the context of ${ch.name}.`,
        estimatedMinutes: 12,
        visualType: inferVisualType(subject.category, `${ch.name} ${title}`),
        practiceType: idx === 0 ? "conceptual" : idx === total - 1 ? "application" : "problem_solving",
      };
    }
    return {
      id: item.id || `${ch.conceptId}_t${idx + 1}`,
      title: item.title || item.name || `Topic ${idx + 1}`,
      description:
        item.description ||
        `${item.title || ch.name} — curriculum topic in ${subject.name}.`,
      learningObjectives:
        item.learningObjectives ||
        `Understand and apply ${item.title || ch.name}.`,
      estimatedMinutes: Number(item.estimatedMinutes) || 12,
      visualType: item.visualType || inferVisualType(subject.category, ch.name),
      practiceType: item.practiceType || (idx === 0 ? "conceptual" : "problem_solving"),
    };
  });
}

function difficultyLabel(d) {
  if (d < 0.35) return "Foundation";
  if (d < 0.55) return "Intermediate";
  if (d < 0.75) return "Advanced";
  return "Challenging";
}

function normalizeGrade(g, idx) {
  if (typeof g === "string" || typeof g === "number") {
    const num = Number.parseInt(String(g), 10);
    return {
      id: String(g),
      label: typeof g === "number" ? `Class ${g}` : String(g),
      shortLabel: typeof g === "number" ? `Class ${g}` : String(g),
      stageName: "",
      numericGrade: Number.isFinite(num) && String(g).trim() === String(num) ? num : null,
      sortOrder: idx + 1,
    };
  }
  const num = g.numericGrade != null ? Number(g.numericGrade) : null;
  return {
    id: String(g.id),
    label: g.label || String(g.id),
    shortLabel: g.shortLabel || g.label || String(g.id),
    stageName: g.stageName || "",
    numericGrade: Number.isFinite(num) ? num : null,
    sortOrder: g.sortOrder || idx + 1,
  };
}

let cachedCatalog = null;

function buildNormalizedCatalog() {
  if (cachedCatalog) return cachedCatalog;

  const tracks = [];
  const trackById = new Map();
  const tracksByCountry = new Map();
  const internationalMap = {};

  for (const bucket of Object.values(COUNTRIES_DATA)) {
    for (const rawTrack of bucket.tracks || []) {
      const normalizedGrades = Array.isArray(rawTrack.grades)
        ? rawTrack.grades.map(normalizeGrade)
        : [];
      const hasGrades = normalizedGrades.length > 0;

      const chaptersBySubject = {};
      const normalizedSubjects = (rawTrack.subjects || []).map((subj) => {
        const chList = (subj.chapters || []).map((ch, idx) => {
          const diff = typeof ch.difficulty === "number" ? ch.difficulty : 0.45;
          return {
            conceptId: ch.conceptId,
            name: ch.name,
            subject: subj.name,
            topic: ch.topic || subj.name,
            gradeIds: Array.isArray(ch.gradeIds) && ch.gradeIds.length
              ? ch.gradeIds.map(String)
              : Array.isArray(subj.gradeIds)
              ? subj.gradeIds.map(String)
              : [],
            difficulty: diff,
            difficultyLabel: ch.difficultyLabel || difficultyLabel(diff),
            prerequisites: Array.isArray(ch.prerequisites) ? ch.prerequisites : [],
            number: ch.number || idx + 1,
            verificationStatus: ch.verificationStatus || subj.verificationStatus || rawTrack.verificationStatus || "partially_verified",
            academicYear: ch.academicYear || "2026-2027",
            officialSource: ch.officialSource || subj.sourceUrl || rawTrack.officialUrl || "",
            estimatedMinutes: ch.estimatedMinutes || 40,
            summary: ch.summary || `${ch.name} — ${subj.name} curriculum unit.`,
            learningObjectives: Array.isArray(ch.learningObjectives) ? ch.learningObjectives : [],
            topics: normalizeTopics(ch, subj),
          };
        });

        chaptersBySubject[subj.name] = chList;

        return {
          id: subj.id,
          name: subj.name,
          code: subj.code || "",
          category: subj.category || "stem",
          requirement: subj.requirement || "core",
          stream: subj.stream || null,
          gradeIds: Array.isArray(subj.gradeIds) ? subj.gradeIds.map(String) : [],
          count: chList.length || subj.count || 0,
          verificationStatus: subj.verificationStatus || rawTrack.verificationStatus || "partially_verified",
          academicYear: subj.academicYear || "2026-2027",
          sourceUrl: subj.sourceUrl || rawTrack.officialUrl || "",
          description: subj.description || "",
        };
      });

      const trackObj = {
        ...rawTrack,
        grades: hasGrades,
        gradeOptions: normalizedGrades,
        classes: hasGrades
          ? normalizedGrades.map((g) => (g.numericGrade != null ? g.numericGrade : g.id))
          : [],
        subjects: normalizedSubjects,
        chapters: chaptersBySubject,
      };

      tracks.push(trackObj);
      trackById.set(trackObj.id, trackObj);

      const cc = String(trackObj.countryCode || "INTL").toUpperCase();
      if (!tracksByCountry.has(cc)) tracksByCountry.set(cc, []);
      tracksByCountry.get(cc).push(trackObj);

      internationalMap[trackObj.id] = {
        officialUrl: trackObj.officialUrl,
        subjects: normalizedSubjects,
        chapters: chaptersBySubject,
      };
    }
  }

  cachedCatalog = {
    countriesData: COUNTRIES_DATA,
    tracks,
    trackById,
    tracksByCountry,
    internationalMap,
  };
  return cachedCatalog;
}

function resolveGradeMatch(trackObj, gradeInput) {
  if (!trackObj || !trackObj.gradeOptions || !trackObj.gradeOptions.length) return null;
  if (gradeInput === null || gradeInput === undefined || gradeInput === "") return null;
  const raw = String(gradeInput).trim();
  const lower = raw.toLowerCase();
  return (
    trackObj.gradeOptions.find(
      (g) =>
        g.id.toLowerCase() === lower ||
        g.label.toLowerCase() === lower ||
        (g.shortLabel && g.shortLabel.toLowerCase() === lower) ||
        (g.numericGrade != null && String(g.numericGrade) === raw)
    ) || null
  );
}

function subjectMatchesGrade(subj, resolvedGrade) {
  if (!resolvedGrade) return true;
  if (!Array.isArray(subj.gradeIds) || subj.gradeIds.length === 0) return true;
  const ids = subj.gradeIds.map((x) => String(x).toLowerCase());
  if (ids.includes(resolvedGrade.id.toLowerCase())) return true;
  if (resolvedGrade.numericGrade != null && ids.includes(String(resolvedGrade.numericGrade))) return true;
  return false;
}

function chapterMatchesGrade(ch, resolvedGrade) {
  if (!resolvedGrade) return true;
  if (!Array.isArray(ch.gradeIds) || ch.gradeIds.length === 0) return true;
  const ids = ch.gradeIds.map((x) => String(x).toLowerCase());
  if (ids.includes(resolvedGrade.id.toLowerCase())) return true;
  if (resolvedGrade.numericGrade != null && ids.includes(String(resolvedGrade.numericGrade))) return true;
  return false;
}

module.exports = {
  buildNormalizedCatalog,
  resolveGradeMatch,
  subjectMatchesGrade,
  chapterMatchesGrade,
  difficultyLabel,
};
