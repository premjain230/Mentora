// server/_international-curriculum.js
// Unified Global Curriculum Adapter powered by the modular catalog in
// lib/learning/curriculum/catalog/*.json via server/_curriculum-catalog.js.

const { buildNormalizedCatalog } = require("./_curriculum-catalog");

const { internationalMap } = buildNormalizedCatalog();

module.exports = {
  INTERNATIONAL_CURRICULUM: internationalMap,
};
