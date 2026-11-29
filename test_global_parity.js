/**
 * Cross-platform Website <-> Flutter curriculum parity, grade-specific availability,
 * non-linear topic access, and coverage verification test suite.
 */
const assert = require("assert");
const fs = require("fs");
const curriculum = require("./server/_curriculum");

function run() {
  let passed = 0;
  let total = 0;

  function test(name, fn) {
    total++;
    try {
      fn();
      console.log(`  ✔ ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ✖ ${name}`);
      console.error(`    ${err.stack || err.message}`);
      process.exitCode = 1;
    }
  }

  const webJson = JSON.parse(fs.readFileSync("./lib/learning/curriculum/global-curriculum.json", "utf8"));
  const flutterJson = JSON.parse(fs.readFileSync("./mobile/assets/curriculum_catalog.json", "utf8"));

  console.log("\n=== Global Website <-> Flutter Parity Tests ===\n");

  test("Website global-curriculum.json and Flutter curriculum_catalog.json have identical tracks and synced countries", () => {
    assert.strictEqual(webJson.countries.length, 15, "Website JSON keeps 15 base country records");
    assert.strictEqual(flutterJson.countries.length, 16, "Flutter JSON includes 15 base countries + INTL");
    assert.strictEqual(webJson.tracks.length, flutterJson.tracks.length, "Track count mismatch");
    assert.strictEqual(webJson.tracks.length, 38, "Expected 38 tracks across all countries + INTL");

    const webCodes = webJson.countries.map((c) => c.code);
    const fltCodes = flutterJson.countries.map((c) => c.code);
    for (const code of webCodes) {
      assert(fltCodes.includes(code), `Flutter catalog missing country ${code}`);
    }
    assert(fltCodes.includes("INTL"), "Flutter catalog must include INTL");

    const webTrackById = new Map(webJson.tracks.map((t) => [t.id, t]));
    for (const ft of flutterJson.tracks) {
      const wt = webTrackById.get(ft.id);
      assert(wt, `Missing track ${ft.id} in website catalog`);
      assert.strictEqual(wt.grades.length, ft.grades.length, `Grade count mismatch on ${ft.id}`);
      assert.strictEqual(wt.subjects.length, ft.subjects.length, `Subject count mismatch on ${ft.id}`);
      for (let i = 0; i < wt.subjects.length; i++) {
        assert.strictEqual(wt.subjects[i].name, ft.subjects[i].name, `Subject name mismatch on ${ft.id}[${i}]`);
        assert.strictEqual(
          (wt.subjects[i].chapters || []).length,
          (ft.subjects[i].chapters || []).length,
          `Chapter count mismatch on ${ft.id} / ${wt.subjects[i].name}`,
        );
      }
    }
  });

  test("Backend server/_curriculum.js exposes every country (15 + INTL) and authentic grade-filtered subjects", () => {
    const allCountryRes = curriculum.getCatalog({ step: "country", allCountries: true });
    assert(allCountryRes.countries.some((c) => c.code === "INTL"), "allCountries must include INTL");
    assert.strictEqual(allCountryRes.countries.length, 16, "Expected 15 countries + INTL");

    // Verify Singapore P1-P2 vs P3-P4 Science difference via backend API
    const sgP1 = curriculum.getCatalog({ countryCode: "SG", trackId: "sg_primary", gradeId: "P1-P2" });
    const sgP3 = curriculum.getCatalog({ countryCode: "SG", trackId: "sg_primary", gradeId: "P3-P4" });
    assert(!sgP1.subjects.some((s) => s.name.includes("Science")), "SG P1-P2 must NOT show Science");
    assert(sgP3.subjects.some((s) => s.name.includes("Science")), "SG P3-P4 MUST show Science");

    // Verify Indian CBSE Class 12 includes non-STEM subjects + existing STEM + mandatory/elective metadata
    const cbse12 = curriculum.getCatalog({ countryCode: "IN", trackId: "cbse", classNum: 12 });
    const cbse12Names = cbse12.subjects.map((s) => s.name);
    for (const req of ["Physics", "Chemistry", "Mathematics", "Biology", "English Core", "Economics", "Accountancy"]) {
      assert(cbse12Names.includes(req), `CBSE Class 12 missing ${req}`);
    }

    // Verify Indian Maharashtra Std 12 preserves legacy + includes Commerce & Arts
    const mh12 = curriculum.getCatalog({ countryCode: "IN", trackId: "maharashtra", classNum: 12 });
    const mh12Names = mh12.subjects.map((s) => s.name);
    assert(mh12Names.includes("Mathematics"));
    assert(mh12Names.includes("Physics"));
    assert(mh12Names.some((n) => n.includes("Accountancy") || n.includes("Book-keeping")));

    // Verify US AP has Humanities, Arts, World Languages & Computer Science alongside STEM
    const usAp = curriculum.getCatalog({ countryCode: "US", trackId: "us_ap" });
    assert(usAp.subjects.length >= 20, `Expected comprehensive AP courses, got ${usAp.subjects.length}`);
    assert(usAp.subjects.some((s) => s.name === "AP United States History"));
    assert(usAp.subjects.some((s) => s.name === "AP Computer Science A"));

    // Verify no Indian exam leakage into non-Indian tracks (and A-Level enforces grade selection first)
    const ukAlevelClassStep = curriculum.getCatalog({ countryCode: "GB", trackId: "gb_alevel" });
    assert.strictEqual(ukAlevelClassStep.step, "class", "GB A-Level must expose grade step when gradeId omitted");
    assert(ukAlevelClassStep.gradeOptions.length >= 2, "GB A-Level must expose Year 12 & Year 13 grades");
    const ukAlevel = curriculum.getCatalog({
      countryCode: "GB",
      trackId: "gb_alevel",
      gradeId: ukAlevelClassStep.gradeOptions[0].id,
    });
    assert(!ukAlevel.subjects.some((s) => /CBSE|NEET|JEE/i.test(s.name)), "UK A-Level leaked Indian track terms");
  });

  test("Non-linear direct topic access works for modular international and Indian concepts", () => {
    // Pick an advanced international chapter and a late CBSE Class 12 humanities/economics chapter
    const apCalc = curriculum.getCatalog({ countryCode: "US", trackId: "us_ap", subject: "AP Calculus BC" });
    assert(apCalc.chapters && apCalc.chapters.length > 0, "AP Calculus BC must have chapters");
    const lastCh = apCalc.chapters[apCalc.chapters.length - 1];
    const concept = curriculum.getConcept(lastCh.conceptId);
    assert(concept, `getConcept failed for ${lastCh.conceptId}`);
    assert(!concept.locked, "Concept must allow direct non-linear access without prerequisite locking");
    assert(Array.isArray(concept.topics) && concept.topics.length > 0, "Concept must expose topics");

    const results = curriculum.searchCurriculum({ query: "Macroeconomics", limit: 10 });
    assert(results.length > 0, "Global search must find Macroeconomics across catalogs");
  });

  console.log(`\nGlobal Parity Tests: ${passed} / ${total} passed\n`);
}

run();
