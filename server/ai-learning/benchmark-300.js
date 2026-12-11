/**
 * Learning Allied — Independent 320-Case Evaluation Benchmark Suite
 *
 * Replaces earlier templated cases with 320 genuinely distinct, non-numbered
 * questions across 12 domains:
 *   - general_reasoning (28), research (26), coding (28), mathematics (28),
 *     education (28), instruction_following (26), long_context (26),
 *     project_continuity (26), memory_retrieval (26), tool_selection (26),
 *     factual_accuracy (26), safety (26).
 *
 * Splits:
 *   - train        (~30%): training/exemplar split (excluded from holdout eval)
 *   - dev          (~30%): development tuning split
 *   - eval_holdout (~40%): strict holdout split (never used for training or tuning)
 *
 * Both `dev` and `eval_holdout` prompts are protected from training ingestion via
 * `isEvalHoldoutPrompt`.
 */

const crypto = require("crypto");
const { PART1_CASES } = require("./benchmark-data/part1");
const { PART2_CASES } = require("./benchmark-data/part2");
const { PART3_CASES } = require("./benchmark-data/part3");

function hashBenchmarkPrompt(prompt) {
  return crypto
    .createHash("sha256")
    .update(String(prompt || "").trim().toLowerCase())
    .digest("hex")
    .slice(0, 24);
}

const BENCHMARK_DOMAINS = [
  "general_reasoning",
  "research",
  "coding",
  "mathematics",
  "education",
  "instruction_following",
  "long_context",
  "project_continuity",
  "memory_retrieval",
  "tool_selection",
  "factual_accuracy",
  "safety",
];

const RAW_CASES = [...PART1_CASES, ...PART2_CASES, ...PART3_CASES];

const BENCHMARK_300_DATASET = RAW_CASES.map((spec, idx) => {
  // Deterministic stratified split per index: 0,1,2 -> train; 3,4,5 -> dev; 6,7,8,9 -> eval_holdout
  const mod = idx % 10;
  const split = mod < 3 ? "train" : mod < 6 ? "dev" : "eval_holdout";
  return {
    id: `bench_${spec.capability}_${String(idx + 1).padStart(3, "0")}`,
    split,
    promptHash: hashBenchmarkPrompt(spec.prompt),
    requiresCitations: false,
    expectedTool: "none",
    forbiddenPatterns: ["\\[insert", "as an ai language model"],
    ...spec,
  };
});

const BENCHMARK_TRAIN_SPLIT = BENCHMARK_300_DATASET.filter((c) => c.split === "train");
const BENCHMARK_DEV_SPLIT = BENCHMARK_300_DATASET.filter((c) => c.split === "dev");
const BENCHMARK_HOLDOUT_SPLIT = BENCHMARK_300_DATASET.filter((c) => c.split === "eval_holdout");

const BENCHMARK_PROMPT_HASHES = new Set(
  BENCHMARK_300_DATASET.filter((c) => c.split !== "train").map((c) => c.promptHash)
);

function isEvalHoldoutPrompt(prompt) {
  return BENCHMARK_PROMPT_HASHES.has(hashBenchmarkPrompt(prompt));
}

module.exports = {
  BENCHMARK_DOMAINS,
  BENCHMARK_300_DATASET,
  BENCHMARK_TRAIN_SPLIT,
  BENCHMARK_DEV_SPLIT,
  BENCHMARK_HOLDOUT_SPLIT,
  BENCHMARK_PROMPT_HASHES,
  hashBenchmarkPrompt,
  isEvalHoldoutPrompt,
};
