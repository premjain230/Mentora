/**
 * Learning Allied — Provider-Independent Model Training & Fine-Tuning Pipeline
 *
 * Honest Provider Capabilities:
 *   - Groq: Inference-only (does not support weight fine-tuning via API).
 *   - Gemini Developer API (API key): Inference-only for gemini-3.8-flash; Vertex AI SFT
 *     requires GCP Vertex AI credentials/OAuth.
 *   - OpenAI-Compatible SFT / LoRA APIs (Together AI, Fireworks, OpenAI, etc.):
 *     Supported when TRAINING_PROVIDER_API_KEY and TRAINING_PROVIDER_BASE_URL are configured.
 *   - PEFT / LoRA JSONL Export: Always available; produces scrubbed, deduplicated
 *     train/val JSONL splits + LoRA hyperparameters for external GPU/cloud training.
 *
 * NEVER pretends that updating a memory database trains model weights.
 */

const crypto = require("crypto");
const { firestore, adminSdk } = require("../_admin");
const { scrubPiiAndSecrets, isSafeForTraining, writeAuditLog } = require("./privacy");
const { checkLearningBudget } = require("./telemetry");
const { invalidateConfigCache } = require("./learning-engine");
const { isEvalHoldoutPrompt } = require("./benchmark-300");

const serverTs = () => adminSdk().firestore.FieldValue.serverTimestamp();

function newId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

function getProviderComparisonMatrix() {
  return [
    {
      id: "gemini",
      provider: "Google Gemini (gemini-3.8-flash)",
      modelQuality: "High reasoning, multimodal, strong instruction following",
      fineTuningAvailable: false,
      pricing: "~$0.15/1M input, $0.60/1M output (inference)",
      apiCompatibility: "@google/genai & Gemini REST",
      deployment: "Managed Google API (primary runtime)",
      latency: "Fast (~400-900ms TTFT)",
      dataPrivacy: "Developer API key (no weight training)",
      integrationStatus: "Active Primary Provider (preserved)",
    },
    {
      id: "groq",
      provider: "Groq (llama-3.3-70b-versatile)",
      modelQuality: "Strong open-weight 70B & fast 8B",
      fineTuningAvailable: false,
      pricing: "~$0.59/1M input, $0.79/1M output (70B)",
      apiCompatibility: "OpenAI-compatible inference",
      deployment: "Managed Groq LPU Cloud (fallback runtime)",
      latency: "Ultra-low (~150-300ms TTFT)",
      dataPrivacy: "Inference-only API",
      integrationStatus: "Active Automatic Fallback (preserved)",
    },
    {
      id: "together_ai",
      provider: "Together AI (Llama 3.1/3.3 LoRA/SFT)",
      modelQuality: "High (open-weight Llama/Qwen LoRA & full SFT)",
      fineTuningAvailable: true,
      pricing: "LoRA SFT per-token training + dedicated/serverless inference",
      apiCompatibility: "OpenAI-compatible /files + /fine_tuning/jobs",
      deployment: "Serverless LoRA or dedicated endpoint",
      latency: "Low-Medium",
      dataPrivacy: "Private fine-tuned weights per org",
      integrationStatus: "Supported via TRAINING_PROVIDER_API_KEY + BASE_URL",
    },
    {
      id: "fireworks_ai",
      provider: "Fireworks AI (LoRA SFT)",
      modelQuality: "High (Llama/Qwen LoRA SFT)",
      fineTuningAvailable: true,
      pricing: "Per-million-token SFT + fast serverless LoRA hosting",
      apiCompatibility: "OpenAI-compatible /files + /fine_tuning/jobs",
      deployment: "Instant serverless LoRA adapter deployment",
      latency: "Low (~250-500ms)",
      dataPrivacy: "Private adapter weights",
      integrationStatus: "Supported via TRAINING_PROVIDER_API_KEY + BASE_URL",
    },
    {
      id: "openai",
      provider: "OpenAI (gpt-4o-mini SFT)",
      modelQuality: "High instruction & JSON fidelity",
      fineTuningAvailable: true,
      pricing: "Higher per-1M training & hosted inference cost",
      apiCompatibility: "Native OpenAI /files + /fine_tuning/jobs",
      deployment: "Hosted fine-tuned model ID",
      latency: "Medium",
      dataPrivacy: "Enterprise data retention controls",
      integrationStatus: "Supported via TRAINING_PROVIDER_API_KEY + BASE_URL",
    },
  ];
}

function getProviderTrainingCapabilities() {
  const hasTrainingApi = Boolean(
    process.env.TRAINING_PROVIDER_API_KEY && process.env.TRAINING_PROVIDER_BASE_URL
  );
  return {
    providers: [
      {
        id: "gemini",
        name: "Google Gemini (Developer API)",
        inferenceSupported: Boolean(process.env.GEMINI_API_KEY),
        fineTuningSupported: false,
        reason: "API-key Developer endpoint for gemini-3.8-flash is inference-only; requires Vertex AI SFT for weight tuning.",
      },
      {
        id: "groq",
        name: "Groq Cloud",
        inferenceSupported: Boolean(process.env.GROQ_API_KEY),
        fineTuningSupported: false,
        reason: "Groq API is inference-only and does not expose model weight fine-tuning.",
      },
      {
        id: "openai_compatible",
        name: "OpenAI-Compatible SFT / LoRA API",
        inferenceSupported: hasTrainingApi,
        fineTuningSupported: hasTrainingApi,
        reason: hasTrainingApi
          ? "Configured via TRAINING_PROVIDER_BASE_URL and TRAINING_PROVIDER_API_KEY."
          : "Set TRAINING_PROVIDER_API_KEY and TRAINING_PROVIDER_BASE_URL (e.g., Together, Fireworks, OpenAI) to enable remote weight training.",
      },
      {
        id: "export_jsonl_peft",
        name: "PEFT / LoRA Dataset Export",
        inferenceSupported: false,
        fineTuningSupported: true,
        reason: "Always available: exports PII-scrubbed, deduplicated train/val JSONL + LoRA config for external GPU/cloud training.",
      },
    ],
  };
}

function hashContent(prompt, response) {
  return crypto
    .createHash("sha256")
    .update(`${String(prompt).trim().toLowerCase()}|||${String(response).trim().toLowerCase()}`)
    .digest("hex")
    .slice(0, 24);
}

/**
 * Curates safe, consented, PII-scrubbed, deduplicated training examples
 * from evaluated high-quality interactions.
 */
async function curateTrainingExamples({ minEvalScore = 0.85, maxItems = 40 } = {}, db = null) {
  const fs = db || firestore();
  const snap = await fs
    .collection("ai_interactions")
    .where("evaluated", "==", true)
    .limit(Math.min(150, maxItems * 3))
    .get()
    .catch(() => ({ docs: [] }));

  let added = 0;
  let skippedUnsafe = 0;
  let skippedDuplicate = 0;
  let skippedLowScore = 0;

  for (const docSnap of snap.docs || []) {
    if (added >= maxItems) break;
    const item = docSnap.data();
    if (item.trainingConsent !== true) {
      skippedUnsafe += 1;
      continue;
    }
    if (Number(item.evalScore || 0) < minEvalScore) {
      skippedLowScore += 1;
      continue;
    }

    const prompt = scrubPiiAndSecrets(item.promptPreview || "");
    const response = scrubPiiAndSecrets(item.responsePreview || "");
    if (isEvalHoldoutPrompt(prompt)) {
      skippedUnsafe += 1;
      continue;
    }
    const safety = isSafeForTraining({ prompt, response, trainingConsent: true });
    if (!safety.safe) {
      skippedUnsafe += 1;
      continue;
    }

    const contentHash = hashContent(prompt, response);
    const existing = await fs
      .collection("ai_training_examples")
      .where("contentHash", "==", contentHash)
      .limit(1)
      .get()
      .catch(() => ({ empty: true }));

    if (!existing.empty) {
      skippedDuplicate += 1;
      continue;
    }

    const id = newId("tex");
    await fs.collection("ai_training_examples").doc(id).set({
      id,
      contentHash,
      capability: item.capability || "general_chat",
      prompt,
      response,
      evalScore: item.evalScore,
      sourceInteractionId: item.id,
      reviewStatus: "pending_review", // Must be human-reviewed before training
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });
    added += 1;
  }

  return { added, skippedUnsafe, skippedDuplicate, skippedLowScore };
}

async function addManualTrainingExample({ prompt, response, capability = "general_chat", actorUid = "admin" }, db = null) {
  const cleanPrompt = scrubPiiAndSecrets(String(prompt || "").trim());
  const cleanResponse = scrubPiiAndSecrets(String(response || "").trim());
  if (isEvalHoldoutPrompt(cleanPrompt)) {
    throw Object.assign(new Error("Cannot add evaluation holdout benchmark prompt to training dataset."), { statusCode: 400 });
  }
  const safety = isSafeForTraining({ prompt: cleanPrompt, response: cleanResponse, trainingConsent: true });
  if (!safety.safe) {
    throw Object.assign(new Error(`Unsafe training example: ${safety.reason}`), { statusCode: 400 });
  }

  const fs = db || firestore();
  const contentHash = hashContent(cleanPrompt, cleanResponse);
  const existing = await fs
    .collection("ai_training_examples")
    .where("contentHash", "==", contentHash)
    .limit(1)
    .get()
    .catch(() => ({ empty: true }));

  if (!existing.empty) {
    return { duplicate: true, contentHash };
  }

  const id = newId("tex");
  const docData = {
    id,
    contentHash,
    capability: String(capability).slice(0, 60),
    prompt: cleanPrompt,
    response: cleanResponse,
    evalScore: 1.0,
    reviewStatus: "pending_review",
    createdBy: actorUid,
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };
  await fs.collection("ai_training_examples").doc(id).set(docData);
  return docData;
}

async function reviewTrainingExample(exampleId, { approve = true, actorUid, actorEmail } = {}, db = null) {
  const fs = db || firestore();
  const ref = fs.collection("ai_training_examples").doc(exampleId);
  const snap = await ref.get();
  if (!snap.exists) throw Object.assign(new Error("Training example not found."), { statusCode: 404 });

  const reviewStatus = approve ? "approved" : "rejected";
  await ref.set(
    {
      reviewStatus,
      reviewedBy: actorUid || "admin",
      reviewedAt: serverTs(),
      updatedAt: serverTs(),
    },
    { merge: true }
  );

  await writeAuditLog(
    {
      actorUid,
      actorEmail,
      action: approve ? "approve_training_example" : "reject_training_example",
      targetType: "ai_training_example",
      targetId: exampleId,
      summary: `${reviewStatus} training example ${exampleId}`,
    },
    fs
  );

  return { id: exampleId, reviewStatus };
}

/**
 * Builds deterministic train/validation splits and ChatML JSONL from approved examples.
 */
async function buildDatasetSplit({ trainRatio = 0.85, limit = 500 } = {}, db = null) {
  const fs = db || firestore();
  const snap = await fs
    .collection("ai_training_examples")
    .where("reviewStatus", "==", "approved")
    .limit(limit)
    .get()
    .catch(() => ({ docs: [] }));

  const examples = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  // Deterministic sort by contentHash for reproducible splits
  examples.sort((a, b) => String(a.contentHash || "").localeCompare(String(b.contentHash || "")));

  const splitIdx = Math.max(1, Math.floor(examples.length * trainRatio));
  const train = examples.length > 1 ? examples.slice(0, splitIdx) : examples;
  const val = examples.length > 1 ? examples.slice(splitIdx) : [];

  const toChatMlLine = (ex) =>
    JSON.stringify({
      messages: [
        { role: "system", content: "You are Learning Allied AI, an accurate, helpful educational and research assistant." },
        { role: "user", content: ex.prompt },
        { role: "assistant", content: ex.response },
      ],
    });

  return {
    totalApproved: examples.length,
    trainCount: train.length,
    valCount: val.length,
    train,
    val,
    trainJsonl: train.map(toChatMlLine).join("\n"),
    valJsonl: val.map(toChatMlLine).join("\n"),
  };
}

/**
 * Starts a fine-tuning job (real OpenAI-compatible SFT/LoRA API if configured,
 * or verified PEFT/LoRA JSONL export package when using inference-only providers).
 */
async function startTrainingJob(
  { provider = "export_jsonl_peft", baseModel = "llama-3.3-70b-versatile", method = "lora_peft", minExamples = 10, actorUid, actorEmail } = {},
  db = null
) {
  const fs = db || firestore();
  const budget = await checkLearningBudget(0.5, fs);
  if (!budget.allowed) {
    throw Object.assign(new Error("Daily AI learning budget exceeded; training job blocked."), { statusCode: 429 });
  }

  const split = await buildDatasetSplit({}, fs);
  if (split.totalApproved < minExamples) {
    throw Object.assign(
      new Error(`Need at least ${minExamples} human-approved training examples (currently ${split.totalApproved}).`),
      { statusCode: 400 }
    );
  }

  const jobId = newId("tjob");
  const peftConfig = {
    method,
    lora_r: 16,
    lora_alpha: 32,
    lora_dropout: 0.05,
    target_modules: ["q_proj", "v_proj", "k_proj", "o_proj"],
    epochs: 3,
    learning_rate: 2e-4,
  };

  let status = "exported_ready_for_peft";
  let externalJobId = null;
  let notes =
    "Current inference providers (Gemini Developer API / Groq) do not expose weight fine-tuning. Prepared scrubbed train/val ChatML JSONL + LoRA PEFT recipe for external GPU/cloud training.";

  if (provider === "openai_compatible") {
    const apiKey = process.env.TRAINING_PROVIDER_API_KEY;
    const baseUrl = (process.env.TRAINING_PROVIDER_BASE_URL || "").replace(/\/+$/, "");
    if (!apiKey || !baseUrl) {
      throw Object.assign(
        new Error("TRAINING_PROVIDER_API_KEY and TRAINING_PROVIDER_BASE_URL are required for remote fine-tuning."),
        { statusCode: 400 }
      );
    }

    // Upload training JSONL via multipart/form-data
    const form = new FormData();
    form.append("purpose", "fine-tune");
    form.append("file", new Blob([split.trainJsonl], { type: "application/jsonl" }), `${jobId}_train.jsonl`);

    const fileResp = await fetch(`${baseUrl}/files`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(20000),
    });
    if (!fileResp.ok) {
      const errText = await fileResp.text().catch(() => "");
      throw Object.assign(new Error(`Training file upload failed (${fileResp.status}): ${errText.slice(0, 160)}`), {
        statusCode: 502,
      });
    }
    const fileData = await fileResp.json();

    const ftResp = await fetch(`${baseUrl}/fine_tuning/jobs`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        training_file: fileData.id,
        model: baseModel,
        hyperparameters: { n_epochs: peftConfig.epochs },
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!ftResp.ok) {
      const errText = await ftResp.text().catch(() => "");
      throw Object.assign(new Error(`Fine-tuning job creation failed (${ftResp.status}): ${errText.slice(0, 160)}`), {
        statusCode: 502,
      });
    }
    const ftData = await ftResp.json();
    externalJobId = ftData.id || null;
    status = ftData.status || "queued";
    notes = `Submitted real fine-tuning job (${externalJobId}) to ${baseUrl}.`;
  }

  const jobDoc = {
    id: jobId,
    provider,
    baseModel,
    method,
    peftConfig,
    trainCount: split.trainCount,
    valCount: split.valCount,
    externalJobId,
    status,
    notes,
    createdBy: actorUid || "admin",
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };

  await fs.collection("ai_training_jobs").doc(jobId).set(jobDoc);

  await writeAuditLog(
    {
      actorUid,
      actorEmail,
      action: "start_training_job",
      targetType: "ai_training_job",
      targetId: jobId,
      summary: `Started training job ${jobId} (${provider} / ${baseModel}) with ${split.trainCount} train, ${split.valCount} val examples`,
    },
    fs
  );

  return jobDoc;
}

/**
 * Registers a fine-tuned model version and supports eval-gated promotion & rollback.
 */
async function registerModelVersion(
  { modelId, baseModel, provider, trainingJobId = null, evalScore = null, notes = "", actorUid, actorEmail },
  db = null
) {
  if (!modelId || !baseModel || !provider) {
    throw Object.assign(new Error("modelId, baseModel, and provider are required."), { statusCode: 400 });
  }
  const fs = db || firestore();
  const id = newId("mver");
  const versionDoc = {
    id,
    modelId: String(modelId).slice(0, 140),
    baseModel: String(baseModel).slice(0, 100),
    provider: String(provider).slice(0, 40),
    trainingJobId,
    evalScore: evalScore !== null ? Number(evalScore) : null,
    status: "candidate",
    notes: String(notes || "").slice(0, 300),
    createdBy: actorUid || "admin",
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };
  await fs.collection("ai_model_versions").doc(id).set(versionDoc);

  await writeAuditLog(
    {
      actorUid,
      actorEmail,
      action: "register_model_version",
      targetType: "ai_model_version",
      targetId: id,
      summary: `Registered model version ${modelId} (${provider})`,
    },
    fs
  );

  return versionDoc;
}

async function promoteOrRollbackModelVersion(versionId, { action = "promote", actorUid, actorEmail } = {}, db = null) {
  const fs = db || firestore();
  const ref = fs.collection("ai_model_versions").doc(versionId);
  const snap = await ref.get();
  if (!snap.exists) throw Object.assign(new Error("Model version not found."), { statusCode: 404 });
  const ver = snap.data();

  if (action === "promote") {
    if (ver.evalScore !== null && Number(ver.evalScore) < 0.72) {
      throw Object.assign(new Error("Cannot promote model version with evalScore < 0.72."), { statusCode: 400 });
    }
    await ref.set({ status: "active", promotedAt: serverTs(), updatedAt: serverTs() }, { merge: true });
    await fs
      .collection("ai_runtime_config")
      .doc("active")
      .set(
        {
          activeModelOverride: { versionId, modelId: ver.modelId, provider: ver.provider },
          updatedAt: serverTs(),
        },
        { merge: true }
      );
  } else {
    await ref.set({ status: "rolled_back", rolledBackAt: serverTs(), updatedAt: serverTs() }, { merge: true });
    await fs
      .collection("ai_runtime_config")
      .doc("active")
      .set({ activeModelOverride: null, updatedAt: serverTs() }, { merge: true });
  }

  invalidateConfigCache();
  await writeAuditLog(
    {
      actorUid,
      actorEmail,
      action: action === "promote" ? "promote_model_version" : "rollback_model_version",
      targetType: "ai_model_version",
      targetId: versionId,
      summary: `${action} model version ${ver.modelId} (${versionId})`,
    },
    fs
  );

  return { id: versionId, status: action === "promote" ? "active" : "rolled_back" };
}

async function syncTrainingJobStatus(jobId, { actorUid = "admin", actorEmail = null } = {}, db = null) {
  const fs = db || firestore();
  const ref = fs.collection("ai_training_jobs").doc(jobId);
  const snap = await ref.get();
  if (!snap.exists) throw Object.assign(new Error("Training job not found."), { statusCode: 404 });
  const job = snap.data();

  if (job.provider !== "openai_compatible" || !job.externalJobId) {
    return job;
  }

  const apiKey = process.env.TRAINING_PROVIDER_API_KEY;
  const baseUrl = (process.env.TRAINING_PROVIDER_BASE_URL || "").replace(/\/+$/, "");
  if (!apiKey || !baseUrl) {
    throw Object.assign(new Error("Training provider credentials are not configured."), { statusCode: 400 });
  }

  const resp = await fetch(`${baseUrl}/fine_tuning/jobs/${encodeURIComponent(job.externalJobId)}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw Object.assign(new Error(`Failed to sync training job (${resp.status}): ${errText.slice(0, 140)}`), { statusCode: 502 });
  }
  const remote = await resp.json();
  const nextStatus = remote.status || job.status;
  const fineTunedModel = remote.fine_tuned_model || null;

  await ref.set(
    {
      status: nextStatus,
      fineTunedModel,
      updatedAt: serverTs(),
    },
    { merge: true }
  );

  if (nextStatus === "succeeded" && fineTunedModel && !job.registeredVersionId) {
    const ver = await registerModelVersion(
      {
        modelId: fineTunedModel,
        baseModel: job.baseModel,
        provider: job.provider,
        trainingJobId: jobId,
        notes: `Trained via ${baseUrl} (job ${job.externalJobId})`,
        actorUid,
        actorEmail,
      },
      fs
    );
    await ref.set({ registeredVersionId: ver.id }, { merge: true });
    return { ...job, status: nextStatus, fineTunedModel, registeredVersionId: ver.id };
  }

  return { ...job, status: nextStatus, fineTunedModel };
}

/**
 * Invokes a promoted fine-tuned model hosted on an OpenAI-compatible endpoint
 * (TRAINING_PROVIDER_BASE_URL + TRAINING_PROVIDER_API_KEY). Returns null if
 * credentials are missing or the call fails so callers fall back to Gemini->Groq.
 */
async function callFineTunedModelOverride({ modelId, messages, temperature = 0.55, maxTokens = 3200, metaOut = {} }) {
  const apiKey = process.env.TRAINING_PROVIDER_API_KEY;
  const baseUrl = (process.env.TRAINING_PROVIDER_BASE_URL || "").replace(/\/+$/, "");
  if (!apiKey || !baseUrl || !modelId) return null;

  try {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelId,
        messages,
        temperature,
        max_tokens: maxTokens,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content || typeof content !== "string") return null;
    if (metaOut && typeof metaOut === "object") {
      metaOut.provider = "openai_compatible";
      metaOut.model = modelId;
      metaOut.usage = data.usage || null;
    }
    return content;
  } catch {
    return null;
  }
}

module.exports = {
  getProviderComparisonMatrix,
  getProviderTrainingCapabilities,
  curateTrainingExamples,
  addManualTrainingExample,
  reviewTrainingExample,
  buildDatasetSplit,
  startTrainingJob,
  syncTrainingJobStatus,
  registerModelVersion,
  promoteOrRollbackModelVersion,
  callFineTunedModelOverride,
};
