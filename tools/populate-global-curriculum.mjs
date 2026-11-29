/**
 * Populates all 16 modular curriculum catalog files in lib/learning/curriculum/catalog/
 * while preserving every existing conceptId, subject, and chapter from the baseline.
 */
import fs from "fs";
import path from "path";

import { buildIndiaTracks } from "./curriculum-data/in.mjs";
import { buildUSTracks } from "./curriculum-data/us.mjs";
import { buildGBTracks } from "./curriculum-data/gb.mjs";
import { buildCATracks, buildAUTracks, buildNZTracks } from "./curriculum-data/ca_au_nz.mjs";
import { buildSGTracks, buildMYTracks, buildAETracks, buildSATracks } from "./curriculum-data/sg_my_ae_sa.mjs";
import {
  buildPKTracks,
  buildBDTracks,
  buildZATracks,
  buildNGTracks,
  buildIETracks,
  buildIntlTracks,
} from "./curriculum-data/pk_bd_za_ng_ie_intl.mjs";

const CATALOG_DIR = path.resolve("lib/learning/curriculum/catalog");

const BUILDERS = {
  in: buildIndiaTracks,
  us: buildUSTracks,
  gb: buildGBTracks,
  ca: buildCATracks,
  au: buildAUTracks,
  nz: buildNZTracks,
  sg: buildSGTracks,
  my: buildMYTracks,
  ae: buildAETracks,
  sa: buildSATracks,
  pk: buildPKTracks,
  bd: buildBDTracks,
  za: buildZATracks,
  ng: buildNGTracks,
  ie: buildIETracks,
  intl: buildIntlTracks,
};

let totalTracks = 0;
let totalSubjects = 0;
let totalChapters = 0;

for (const [cc, builder] of Object.entries(BUILDERS)) {
  const filePath = path.join(CATALOG_DIR, `${cc}.json`);
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const updatedTracks = builder(raw.tracks || []);
  const out = {
    countryCode: raw.countryCode,
    countryName: raw.countryName,
    tracks: updatedTracks,
  };
  fs.writeFileSync(filePath, JSON.stringify(out, null, 2));

  const subjCount = updatedTracks.reduce((a, t) => a + (t.subjects || []).length, 0);
  const chCount = updatedTracks.reduce(
    (a, t) => a + (t.subjects || []).reduce((b, s) => b + (s.chapters || []).length, 0),
    0
  );
  totalTracks += updatedTracks.length;
  totalSubjects += subjCount;
  totalChapters += chCount;
  console.log(
    `Updated ${cc}.json -> ${updatedTracks.length} tracks, ${subjCount} subjects, ${chCount} chapters`
  );
}

console.log(
  `\nTOTAL across modular catalog: ${totalTracks} tracks, ${totalSubjects} subjects, ${totalChapters} chapters`
);
