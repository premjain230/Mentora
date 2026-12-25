/**
 * Learning Allied — Creative Thinking Notebook Domain
 *
 * Firestore schema (owner-scoped under users/{uid}/notebooks/{notebookId}):
 * {
 *   id: string,
 *   uid: string,
 *   schemaVersion: 1,
 *   title: string,
 *   content: string,              // Rich-text / Markdown document body
 *   summary: string,
 *   tags: string[],
 *   nodes: Array<{ id, type, label, detail, x, y, color? }>,
 *   edges: Array<{ id, from, to, label? }>,
 *   viewport: { x: number, y: number, zoom: number },
 *   planSuggestion: { detected: boolean, reason: string, suggestedType: string, items: string[] } | null,
 *   linkedPlanId: string | null,
 *   linkedPlanTitle: string | null,
 *   archived: boolean,
 *   createdAt: Timestamp,
 *   updatedAt: Timestamp
 * }
 */

const {
  userRoot,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  cleanStringArray,
  toIso,
  newId,
  recordActivity,
  firestore,
} = require("./common");
const { aiComplete, extractJson, generateRequestId } = require("./ai-service");
const {
  reserveCredits,
  settleCredits,
  releaseCreditReservation,
  estimateTokensFromText,
} = require("../_credits");

const VALID_NODE_TYPES = new Set([
  "concept",
  "process",
  "decision",
  "idea",
  "milestone",
  "note",
]);

const VALID_NODE_SHAPES = new Set([
  "card",
  "rounded",
  "diamond",
  "rectangle",
  "note",
  "code",
]);

const VALID_EDGE_STYLES = new Set(["solid", "dashed", "stepped"]);

const VALID_PAPER_STYLES = new Set([
  "clean",
  "ruled",
  "dotted",
  "grid",
  "dark",
  "minimal",
]);

const PLAN_SIGNAL_REGEX =
  /\b(roadmap|timetable|schedule|study plan|week\s+\d|day\s+\d|phase\s+\d|milestone|deadline|goal|launch plan|business plan|project outline|sprint|action items?|todo|to-do|step\s+\d|deliverable|mvp)\b/i;

function detectPlanLikeContent(title, content, nodes = []) {
  const combined = `${title || ""}\n${content || ""}\n${(nodes || []).map((n) => `${n.label} ${n.detail || ""}`).join("\n")}`;
  const checklistMatches = combined.match(/(?:^|\n)\s*(?:[-*]\s*\[[ xX]\]|\d+\.)\s+.+/g) || [];
  const hasMilestoneNodes = (nodes || []).some((n) => n.type === "milestone" || n.type === "process");
  const hasPlanKeywords = PLAN_SIGNAL_REGEX.test(combined);

  if (!hasPlanKeywords && checklistMatches.length < 3 && !hasMilestoneNodes) {
    return null;
  }

  let suggestedType = "project_plan";
  if (/timetable|schedule|week\s+\d|day\s+\d/i.test(combined)) suggestedType = "schedule";
  else if (/roadmap|learning|study/i.test(combined)) suggestedType = "roadmap";
  else if (/goal|habit|target/i.test(combined)) suggestedType = "goal_plan";
  else if (/strategy|business/i.test(combined)) suggestedType = "strategy";

  const candidateItems = checklistMatches
    .map((line) => line.replace(/^\s*(?:[-*]\s*\[[ xX]\]|\d+\.)\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 8);

  return {
    detected: true,
    reason:
      suggestedType === "schedule"
        ? "This looks like a study or time-blocked schedule."
        : suggestedType === "roadmap"
        ? "This looks like a structured roadmap or learning path."
        : suggestedType === "goal_plan"
        ? "This looks like a goal plan with concrete milestones."
        : "This looks like an actionable project outline.",
    suggestedType,
    items: candidateItems,
  };
}

function sanitizeNodes(rawNodes) {
  if (!Array.isArray(rawNodes)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of rawNodes.slice(0, 80)) {
    const id = isSafeId(raw?.id) ? String(raw.id) : newId("nd");
    if (seen.has(id)) continue;
    seen.add(id);
    const type = VALID_NODE_TYPES.has(raw?.type) ? raw.type : "concept";
    const x = Number.isFinite(Number(raw?.x)) ? Math.max(-2400, Math.min(2400, Math.round(Number(raw.x)))) : 80;
    const y = Number.isFinite(Number(raw?.y)) ? Math.max(-2400, Math.min(2400, Math.round(Number(raw.y)))) : 80;
    const width = Number.isFinite(Number(raw?.width)) ? Math.max(120, Math.min(460, Math.round(Number(raw.width)))) : null;
    const height = Number.isFinite(Number(raw?.height)) ? Math.max(60, Math.min(320, Math.round(Number(raw.height)))) : null;
    const node = {
      id,
      type,
      shape: VALID_NODE_SHAPES.has(raw?.shape) ? raw.shape : undefined,
      label: clipInline(raw?.label || "Concept", 120) || "Concept",
      detail: clip(raw?.detail || "", 800),
      x,
      y,
      color: raw?.color && /^#[0-9a-fA-F]{6}$/.test(String(raw.color)) ? String(raw.color) : null,
    };
    if (!node.shape) delete node.shape;
    if (width !== null) node.width = width;
    if (height !== null) node.height = height;
    out.push(node);
  }
  return out;
}

function sanitizeEdges(rawEdges, nodeIds) {
  if (!Array.isArray(rawEdges)) return [];
  const validSet = new Set(nodeIds);
  const seen = new Set();
  const out = [];
  for (const raw of rawEdges.slice(0, 140)) {
    const from = String(raw?.from || "");
    const to = String(raw?.to || "");
    if (!from || !to || from === to || !validSet.has(from) || !validSet.has(to)) continue;
    const pairKey = `${from}->${to}`;
    if (seen.has(pairKey)) continue;
    seen.add(pairKey);
    const edge = {
      id: isSafeId(raw?.id) ? String(raw.id) : newId("ed"),
      from,
      to,
      label: clipInline(raw?.label || "", 60),
    };
    if (VALID_EDGE_STYLES.has(raw?.style)) edge.style = raw.style;
    out.push(edge);
  }
  return out;
}

function sanitizeConcepts(rawConcepts) {
  if (!Array.isArray(rawConcepts)) return [];
  const out = [];
  for (const raw of rawConcepts.slice(0, 40)) {
    if (!raw || typeof raw !== "object") continue;
    out.push({
      id: isSafeId(raw.id) ? String(raw.id) : newId("cpt"),
      title: clipInline(raw.title || "Untitled Concept", 140),
      color: raw.color && /^#[0-9a-fA-F]{6}$/.test(String(raw.color)) ? String(raw.color) : "#93C5FD",
      definition: clip(raw.definition || "", 800),
      explanation: clip(raw.explanation || "", 1500),
      examples: clip(raw.examples || "", 1000),
      related: cleanStringArray(raw.related, { maxItems: 12, maxLen: 80 }),
      questions: clip(raw.questions || "", 800),
      references: clip(raw.references || "", 800),
      notes: clip(raw.notes || "", 1000),
    });
  }
  return out;
}

function sanitizeLinkedItems(rawLinks) {
  if (!Array.isArray(rawLinks)) return [];
  const validKinds = new Set(["notebook", "concept", "flowchart", "plan", "course", "project"]);
  const out = [];
  for (const raw of rawLinks.slice(0, 40)) {
    if (!raw || typeof raw !== "object") continue;
    const kind = validKinds.has(raw.kind) ? raw.kind : "notebook";
    const title = clipInline(raw.title || "", 140);
    if (!title) continue;
    out.push({
      id: isSafeId(raw.id) ? String(raw.id) : newId("lnk"),
      kind,
      title,
      href: raw.href && /^\/[a-zA-Z0-9_\-/?=&.%#]+$/.test(String(raw.href)) ? String(raw.href) : null,
    });
  }
  return out;
}

function sanitizeViewport(raw) {
  const x = Number.isFinite(Number(raw?.x)) ? Math.max(-4000, Math.min(4000, Number(raw.x))) : 0;
  const y = Number.isFinite(Number(raw?.y)) ? Math.max(-4000, Math.min(4000, Number(raw.y))) : 0;
  const zoom = Number.isFinite(Number(raw?.zoom)) ? Math.max(0.45, Math.min(2.0, Number(raw.zoom))) : 1;
  return { x: Math.round(x), y: Math.round(y), zoom: Number(zoom.toFixed(2)) };
}

function serializeNotebook(docSnap, includeFull = false) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  const content = typeof d.content === "string" ? d.content : "";
  const nodes = Array.isArray(d.nodes) ? d.nodes : [];
  const edges = Array.isArray(d.edges) ? d.edges : [];
  const concepts = Array.isArray(d.concepts) ? d.concepts : [];
  const linkedItems = Array.isArray(d.linkedItems) ? d.linkedItems : [];
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    schemaVersion: d.schemaVersion || 1,
    title: d.title || "Untitled Notebook",
    content: includeFull ? content : content.slice(0, 320),
    summary: d.summary || content.replace(/[#*_`>-]+/g, " ").trim().slice(0, 220),
    tags: Array.isArray(d.tags) ? d.tags : [],
    folder: typeof d.folder === "string" && d.folder.trim() ? d.folder.trim() : "General",
    favorite: d.favorite === true,
    paperStyle: VALID_PAPER_STYLES.has(d.paperStyle) ? d.paperStyle : "clean",
    serifFont: d.serifFont === true,
    nodeCount: nodes.length,
    edgeCount: edges.length,
    conceptCount: concepts.length,
    nodes: includeFull ? nodes : undefined,
    edges: includeFull ? edges : undefined,
    concepts: includeFull ? concepts : undefined,
    linkedItems: includeFull ? linkedItems : undefined,
    viewport: includeFull ? d.viewport || { x: 0, y: 0, zoom: 1 } : undefined,
    planSuggestion: d.planSuggestion || null,
    linkedPlanId: d.linkedPlanId || null,
    linkedPlanTitle: d.linkedPlanTitle || null,
    archived: d.archived === true,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

async function handleNotebookGet(req, res, decoded) {
  const uid = decoded.uid;
  const id = req.query?.id ? String(req.query.id).trim() : "";

  if (id) {
    if (!isSafeId(id)) return res.status(400).json({ error: "Invalid notebook id." });
    const snap = await userRoot(uid).collection("notebooks").doc(id).get();
    if (!snap.exists) return res.status(404).json({ error: "Notebook not found." });
    return res.status(200).json({ notebook: serializeNotebook(snap, true) });
  }

  const limitNum = Math.min(60, Math.max(1, Number(req.query?.limit) || 30));
  const includeArchived = req.query?.archived === "true";

  const snap = await userRoot(uid)
    .collection("notebooks")
    .orderBy("updatedAt", "desc")
    .limit(limitNum)
    .get();

  let notebooks = snap.docs.map((d) => serializeNotebook(d, false));
  if (!includeArchived) notebooks = notebooks.filter((n) => !n.archived);

  return res.status(200).json({ notebooks });
}

const NOTEBOOK_AI_SYSTEM = `You are Learning Allied Notebook AI, a calm, sharp thinking partner embedded inside a creative visual workspace.
You have the full context of the user's current notebook document, diagram nodes, and connectors.
Always stay grounded in the user's actual notebook content. Avoid fluff and filler.
When asked to produce a diagram or JSON structure, return ONLY valid JSON matching the requested schema.`;

async function handleNotebookPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const action = clipInline(body?.action, 40);
  const col = userRoot(uid).collection("notebooks");

  if (action === "create_notebook") {
    const id = newId("nb");
    const title = clipInline(body?.title || "Untitled Notebook", 180) || "Untitled Notebook";
    const content = clip(body?.content || "", 120000);
    const nodes = sanitizeNodes(body?.nodes);
    const edges = sanitizeEdges(body?.edges, nodes.map((n) => n.id));
    const planSuggestion = detectPlanLikeContent(title, content, nodes);

    const doc = {
      id,
      uid,
      schemaVersion: 2,
      title,
      content,
      summary: clipInline(content.replace(/[#*_`>-]+/g, " ").trim().slice(0, 220), 260),
      tags: cleanStringArray(body?.tags, { maxItems: 10, maxLen: 40 }),
      folder: clipInline(body?.folder || "General", 60) || "General",
      favorite: body?.favorite === true,
      paperStyle: VALID_PAPER_STYLES.has(body?.paperStyle) ? body.paperStyle : "clean",
      serifFont: body?.serifFont === true,
      nodes,
      edges,
      concepts: sanitizeConcepts(body?.concepts),
      linkedItems: sanitizeLinkedItems(body?.linkedItems),
      viewport: sanitizeViewport(body?.viewport),
      planSuggestion,
      linkedPlanId: null,
      linkedPlanTitle: null,
      archived: false,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    };

    await col.doc(id).set(doc);
    await recordActivity(uid, {
      workspace: "notebook",
      action: "created_notebook",
      entityId: id,
      entityTitle: title,
      summary: "Created a new Notebook workspace",
      href: `/notebook?id=${id}`,
    });

    const fresh = await col.doc(id).get();
    return res.status(201).json({ notebook: serializeNotebook(fresh, true) });
  }

  if (action === "save_notebook") {
    const id = String(body?.id || "").trim();
    if (!isSafeId(id)) return res.status(400).json({ error: "Invalid notebook id." });
    const ref = col.doc(id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: "Notebook not found." });

    const existing = snap.data() || {};
    const title =
      typeof body?.title === "string"
        ? clipInline(body.title, 180) || "Untitled Notebook"
        : existing.title || "Untitled Notebook";
    const content =
      typeof body?.content === "string" ? clip(body.content, 120000) : existing.content || "";
    const nodes = body?.nodes !== undefined ? sanitizeNodes(body.nodes) : existing.nodes || [];
    const edges =
      body?.edges !== undefined
        ? sanitizeEdges(body.edges, nodes.map((n) => n.id))
        : sanitizeEdges(existing.edges || [], nodes.map((n) => n.id));
    const planSuggestion = existing.linkedPlanId ? null : detectPlanLikeContent(title, content, nodes);

    const updates = {
      title,
      content,
      summary: clipInline(content.replace(/[#*_`>-]+/g, " ").trim().slice(0, 220), 260),
      nodes,
      edges,
      viewport: body?.viewport ? sanitizeViewport(body.viewport) : existing.viewport || { x: 0, y: 0, zoom: 1 },
      planSuggestion,
      updatedAt: serverTs(),
    };
    if (Array.isArray(body?.tags)) {
      updates.tags = cleanStringArray(body.tags, { maxItems: 10, maxLen: 40 });
    }
    if (typeof body?.folder === "string") {
      updates.folder = clipInline(body.folder, 60) || "General";
    }
    if (typeof body?.favorite === "boolean") {
      updates.favorite = body.favorite;
    }
    if (VALID_PAPER_STYLES.has(body?.paperStyle)) {
      updates.paperStyle = body.paperStyle;
    }
    if (typeof body?.serifFont === "boolean") {
      updates.serifFont = body.serifFont;
    }
    if (body?.concepts !== undefined) {
      updates.concepts = sanitizeConcepts(body.concepts);
    }
    if (body?.linkedItems !== undefined) {
      updates.linkedItems = sanitizeLinkedItems(body.linkedItems);
    }
    if (typeof body?.archived === "boolean") {
      updates.archived = body.archived;
    }

    await ref.update(updates);
    const fresh = await ref.get();
    return res.status(200).json({ notebook: serializeNotebook(fresh, true) });
  }

  if (action === "duplicate_notebook") {
    const id = String(body?.id || "").trim();
    if (!isSafeId(id)) return res.status(400).json({ error: "Invalid notebook id." });
    const snap = await col.doc(id).get();
    if (!snap.exists) return res.status(404).json({ error: "Notebook not found." });
    const src = snap.data() || {};
    const newDocId = newId("nb");
    const copyTitle = clipInline(`${src.title || "Untitled Notebook"} (Copy)`, 180);
    await col.doc(newDocId).set({
      ...src,
      id: newDocId,
      uid,
      title: copyTitle,
      linkedPlanId: null,
      linkedPlanTitle: null,
      archived: false,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });
    const fresh = await col.doc(newDocId).get();
    return res.status(201).json({ notebook: serializeNotebook(fresh, true) });
  }

  if (action === "delete_notebook") {
    const id = String(body?.id || "").trim();
    if (!isSafeId(id)) return res.status(400).json({ error: "Invalid notebook id." });
    const ref = col.doc(id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: "Notebook not found." });
    await ref.delete();
    return res.status(200).json({ ok: true, deleted: id });
  }

  if (action === "ai_assist") {
    const id = String(body?.id || "").trim();
    const mode = clipInline(body?.mode || "explain", 32);
    const selectedText = clip(body?.selectedText || "", 4000);
    const userPrompt = clip(body?.prompt || "", 1500);
    const selectedNode = body?.selectedNode && typeof body.selectedNode === "object" ? body.selectedNode : null;

    if (!isSafeId(id)) return res.status(400).json({ error: "Invalid notebook id." });
    const snap = await col.doc(id).get();
    if (!snap.exists) return res.status(404).json({ error: "Notebook not found." });
    const nb = snap.data() || {};

    const docContext = clip(nb.content || "", 12000);
    const diagramContext = (Array.isArray(nb.nodes) ? nb.nodes : [])
      .slice(0, 40)
      .map((n) => `- [${n.type}] ${n.label}${n.detail ? `: ${String(n.detail).slice(0, 140)}` : ""}`)
      .join("\n");
    const edgeContext = (Array.isArray(nb.edges) ? nb.edges : [])
      .slice(0, 50)
      .map((e) => {
        const from = (nb.nodes || []).find((n) => n.id === e.from)?.label || e.from;
        const to = (nb.nodes || []).find((n) => n.id === e.to)?.label || e.to;
        return `- ${from} -> ${to}${e.label ? ` (${e.label})` : ""}`;
      })
      .join("\n");

    const focusBlock = selectedNode
      ? `SELECTED NODE:\nType: ${selectedNode.type}\nLabel: ${selectedNode.label}\nDetail: ${selectedNode.detail || "(empty)"}`
      : selectedText
      ? `SELECTED TEXT:\n${selectedText}`
      : "No specific selection — reason over the entire notebook.";

    const instructionsByMode = {
      explain: "Explain the selected concept/text clearly with strong intuition and one concrete example.",
      simplify: "Rewrite this in crystal-clear, simple plain language that a smart beginner grasps immediately.",
      improve: "Improve the clarity, structure, flow, and precision of the selected text (or notebook overview). Return crisp markdown ready to insert.",
      expand: "Expand on the selected idea with deeper reasoning, edge cases, trade-offs, and practical next steps.",
      mistakes: "Review the content carefully for factual errors, logical gaps, vague assumptions, or missing edge cases. List specific fixes.",
      examples: "Provide 2-3 vivid, concrete real-world examples illustrating these ideas.",
      questions: "Generate 5 thoughtful self-test / active-recall questions (from recall to deep application) based on this notebook.",
      summarize: "Summarize the key ideas, open questions, and decisions from this notebook in concise bullet points.",
      reorganize: "Propose a cleaner logical structure with sections and relationships tailored to this notebook's content.",
      diagram_to_text: "Convert the diagram nodes and connections into a clear, structured narrative outline explaining the entire flow.",
      relationships: "Analyze the concepts in the notebook and diagram. Highlight non-obvious connections, dependencies, and prerequisite chains (e.g. A → B → C).",
      generate_diagram: `Generate a structured concept map / flowchart based on this notebook as strict JSON:
{"nodes":[{"id":"n1","type":"concept|process|decision|idea|milestone|note","shape":"card|rounded|diamond|rectangle|note|code","label":"Short title","detail":"1 concise sentence","x":80,"y":80}],"edges":[{"from":"n1","to":"n2","label":"optional short verb","style":"solid|dashed"}]}
Use 5-10 meaningful nodes positioned neatly in a clear top-down hierarchy or flow (x between 40 and 880, y between 40 and 520).`,
    };

    const taskInstruction = instructionsByMode[mode] || instructionsByMode.explain;
    const prompt = `NOTEBOOK TITLE: ${nb.title || "Untitled"}

DOCUMENT CONTENT:
${docContext || "(empty document)"}

DIAGRAM NODES:
${diagramContext || "(none)"}

DIAGRAM CONNECTIONS:
${edgeContext || "(none)"}

${focusBlock}

TASK: ${taskInstruction}
${userPrompt ? `USER NOTE: ${userPrompt}` : ""}`;

    const requestId = generateRequestId("nbai");
    const estimatedInput = estimateTokensFromText(`${NOTEBOOK_AI_SYSTEM}\n${prompt}`);
    const reservation = await reserveCredits(uid, decoded, {
      estimatedTokens: Math.max(800, estimatedInput + 600),
      requestId,
      source: "notebook_ai",
    });
    if (!reservation.allowed) {
      return res.status(reservation.status || 429).json({ error: reservation.error || "Insufficient AI credits." });
    }

    try {
      const result = await aiComplete({
        messages: [
          { role: "system", content: NOTEBOOK_AI_SYSTEM },
          { role: "user", content: prompt },
        ],
        temperature: mode === "generate_diagram" ? 0.3 : 0.45,
        maxTokens: 1100,
        jsonMode: mode === "generate_diagram",
        requestId,
      });

      const rawText = String(result?.content || "").trim();
      const usage = result?.usage || null;
      const hasActualUsage =
        usage &&
        (Number.isFinite(Number(usage.prompt_tokens)) ||
          Number.isFinite(Number(usage.input_tokens)) ||
          Number.isFinite(Number(usage.total_tokens)));

      const inputTokens = hasActualUsage
        ? Number(usage.prompt_tokens ?? usage.input_tokens ?? estimatedInput)
        : estimatedInput;
      const outputTokens = hasActualUsage
        ? Number(usage.completion_tokens ?? usage.output_tokens ?? estimateTokensFromText(rawText))
        : estimateTokensFromText(rawText);
      const totalTokens = hasActualUsage && Number.isFinite(Number(usage.total_tokens))
        ? Number(usage.total_tokens)
        : inputTokens + outputTokens;

      await settleCredits(uid, decoded, {
        requestId,
        actualTokens: totalTokens,
        inputTokens,
        outputTokens,
        model: result?.model || null,
        provider: result?.provider || null,
        usageSource: hasActualUsage ? "actual" : "estimated",
        requestStatus: "succeeded",
        source: "notebook_ai",
      });

      if (mode === "generate_diagram") {
        const parsed = extractJson(rawText);
        const generatedNodes = sanitizeNodes(parsed?.nodes || []);
        const generatedEdges = sanitizeEdges(parsed?.edges || [], generatedNodes.map((n) => n.id));
        return res.status(200).json({
          mode,
          text: "",
          diagram: { nodes: generatedNodes, edges: generatedEdges },
          model: result?.model || null,
          provider: result?.provider || null,
          usageSource: hasActualUsage ? "actual" : "estimated",
        });
      }

      return res.status(200).json({
        mode,
        text: rawText,
        model: result?.model || null,
        provider: result?.provider || null,
        usageSource: hasActualUsage ? "actual" : "estimated",
      });
    } catch (err) {
      await releaseCreditReservation(uid, requestId, err?.message || "notebook_ai_failed").catch(() => {});
      throw err;
    }
  }

  if (action === "convert_to_plan") {
    const id = String(body?.id || "").trim();
    if (!isSafeId(id)) return res.status(400).json({ error: "Invalid notebook id." });
    const nbRef = col.doc(id);
    const nbSnap = await nbRef.get();
    if (!nbSnap.exists) return res.status(404).json({ error: "Notebook not found." });
    const nb = nbSnap.data() || {};

    // Prevent silent duplicate plans unless user explicitly forces a new copy
    if (nb.linkedPlanId && !body?.forceNew) {
      const existingPlan = await userRoot(uid).collection("plans").doc(nb.linkedPlanId).get();
      if (existingPlan.exists) {
        return res.status(200).json({
          planId: nb.linkedPlanId,
          planTitle: existingPlan.data()?.name || nb.linkedPlanTitle || nb.title,
          alreadyLinked: true,
        });
      }
    }

    const planType = ["roadmap", "goal_plan", "schedule", "project_plan", "strategy", "task_plan"].includes(body?.planType)
      ? body.planType
      : nb.planSuggestion?.suggestedType || "project_plan";

    const db = firestore();
    const planId = newId("plan");
    const planRef = userRoot(uid).collection("plans").doc(planId);
    const planTitle = clipInline(body?.planTitle || nb.title || "Notebook Plan", 180);

    // Accept user-reviewed tasks from editable preview modal if provided
    const extractedTasks = [];
    if (Array.isArray(body?.tasks) && body.tasks.length > 0) {
      for (const t of body.tasks.slice(0, 30)) {
        const titleStr = clipInline(t?.title || "", 160);
        if (!titleStr) continue;
        extractedTasks.push({
          title: titleStr,
          detail: clipInline(t?.detail || "", 260),
          completed: Boolean(t?.completed),
        });
      }
    }
    if (extractedTasks.length === 0) {
      const rawLines = String(nb.content || "").split(/\r?\n/);
      for (const line of rawLines) {
        const m = line.match(/^\s*(?:[-*]\s*\[([ xX])\]|\d+\.)\s+(.+)$/);
        if (m && m[2]?.trim()) {
          extractedTasks.push({
            title: clipInline(m[2].trim(), 160),
            completed: Boolean(m[1] && m[1].toLowerCase() === "x"),
          });
        }
      }
    }
    const diagramNodes = Array.isArray(nb.nodes) ? nb.nodes : [];
    if (!Array.isArray(body?.tasks) || body.tasks.length === 0) {
      for (const node of diagramNodes) {
        if (["milestone", "process", "idea"].includes(node.type) && extractedTasks.length < 18) {
          if (!extractedTasks.some((t) => t.title.toLowerCase() === String(node.label || "").toLowerCase())) {
            extractedTasks.push({
              title: clipInline(node.label, 160),
              detail: clipInline(node.detail || "", 260),
              completed: false,
            });
          }
        }
      }
    }
    if (extractedTasks.length === 0) {
      extractedTasks.push({
        title: `Review and refine "${planTitle}"`,
        completed: false,
      });
    }

    const objectiveText = clipInline(
      body?.objective || nb.summary || `Structured plan converted from Notebook "${planTitle}"`,
      300
    );

    const completedCount = extractedTasks.filter((t) => t.completed).length;
    const progressPct = Math.round((completedCount / extractedTasks.length) * 100);
    const batch = db.batch();

    batch.set(planRef, {
      id: planId,
      uid,
      schemaVersion: 1,
      name: planTitle,
      objective: objectiveText,
      overview: clip(nb.content || "", 4000),
      description: clipInline(nb.summary || "", 500),
      planType,
      category: "personal",
      projectInstructions: "",
      status: "active",
      progressPct,
      timeframe: null,
      startDate: new Date().toISOString().slice(0, 10),
      targetDate: null,
      sourceNotebookId: id,
      phaseCount: 1,
      milestoneCount: diagramNodes.filter((n) => n.type === "milestone").length,
      taskCount: extractedTasks.length,
      completedTaskCount: completedCount,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });

    const phaseId = newId("ph");
    batch.set(planRef.collection("phases").doc(phaseId), {
      id: phaseId,
      uid,
      title: "Phase 1 — Execution",
      description: `Converted from Notebook: ${planTitle}`,
      order: 0,
      status: "active",
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });

    extractedTasks.forEach((task, idx) => {
      const taskId = newId("tsk");
      batch.set(planRef.collection("tasks").doc(taskId), {
        id: taskId,
        uid,
        phaseId,
        title: task.title,
        description: task.detail || "",
        status: task.completed ? "completed" : "todo",
        priority: idx < 3 ? "high" : "medium",
        order: idx,
        createdAt: serverTs(),
        updatedAt: serverTs(),
      });
    });

    batch.update(nbRef, {
      linkedPlanId: planId,
      linkedPlanTitle: planTitle,
      planSuggestion: null,
      updatedAt: serverTs(),
    });

    await batch.commit();
    await recordActivity(uid, {
      workspace: "planning",
      action: "converted_from_notebook",
      entityId: planId,
      entityTitle: planTitle,
      summary: `Converted Notebook into ${planType.replace(/_/g, " ")} (${extractedTasks.length} tasks)`,
      href: `/plan/${planId}`,
    });

    return res.status(201).json({
      planId,
      planTitle,
      taskCount: extractedTasks.length,
      alreadyLinked: false,
    });
  }

  return res.status(400).json({ error: "Unknown notebook action." });
}

module.exports = {
  handleNotebookGet,
  handleNotebookPost,
  detectPlanLikeContent,
};
