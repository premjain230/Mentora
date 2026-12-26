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
  findByIdempotencyKey,
  firestore,
} = require("./common");
const {
  PLANNING_SYSTEM_PROMPT,
  buildFencedProjectInstructions,
  aiComplete,
  generateRequestId,
} = require("./ai-service");

const VALID_STATUSES = new Set(["active", "paused", "completed", "archived"]);
const VALID_TASK_STATUSES = new Set(["todo", "in_progress", "completed", "blocked"]);
const VALID_PRIORITIES = new Set(["low", "medium", "high", "urgent"]);

const PLAN_TYPE_CONFIG = {
  roadmap: {
    label: "Roadmap",
    guidance:
      "Build a phased roadmap with 3-5 sequential phases, clear milestones with criteria and target dates, dependencies between tasks, and realistic sequencing.",
  },
  goal_plan: {
    label: "Goal Plan",
    guidance:
      "Build an outcome-oriented goal plan with measurable key milestones, recurring/progressive tasks, and clear verification criteria.",
  },
  schedule: {
    label: "Schedule",
    guidance:
      "Build a concrete time-blocked schedule with cadence, daily/weekly timeBlocks (in scheduleMetadata), specific scheduledDate (YYYY-MM-DD), timeBlock labels, and estimatedMinutes per task.",
  },
  project_plan: {
    label: "Project Plan",
    guidance:
      "Build a workstream-driven project execution plan with deliverable phases, milestone gates, dependencies, priorities, and estimated effort.",
  },
  strategy: {
    label: "Strategy",
    guidance:
      "Build a comprehensive strategic plan including populated strategyMetadata (coreObjectives, approaches with tradeOffs, considerations, risks with impact and mitigation, recommendedActions), plus supporting milestones and strategic action tasks.",
  },
  task_plan: {
    label: "Task Plan",
    guidance:
      "Build a crisp, prioritized execution task list with concrete subtasks per task, priority levels, estimatedMinutes, and due dates.",
  },
};

function serializePlan(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    schemaVersion: d.schemaVersion || 1,
    name: d.name || "Untitled Plan",
    objective: d.objective || "",
    overview: d.overview || "",
    description: d.description || "",
    planType: clipInline(d.planType || "roadmap", 48),
    category: clipInline(d.category || "personal", 48),
    projectInstructions: d.projectInstructions || "",
    status: VALID_STATUSES.has(d.status) ? d.status : "active",
    progressPct: Math.min(100, Math.max(0, Number(d.progressPct) || 0)),
    timeframe: d.timeframe || null,
    startDate: d.startDate || null,
    targetDate: d.targetDate || null,
    linkedResearchId: d.linkedResearchId || null,
    strategyMetadata: d.strategyMetadata || null,
    scheduleMetadata: d.scheduleMetadata || null,
    phaseCount: Number(d.phaseCount) || 0,
    milestoneCount: Number(d.milestoneCount) || 0,
    taskCount: Number(d.taskCount) || 0,
    completedTaskCount: Number(d.completedTaskCount) || 0,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializePhase(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    title: d.title || "Phase",
    description: d.description || "",
    order: Number(d.order) || 0,
    startDate: d.startDate || null,
    endDate: d.endDate || null,
    status: ["upcoming", "active", "completed"].includes(d.status) ? d.status : "upcoming",
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeMilestone(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    phaseId: d.phaseId || null,
    title: d.title || "Milestone",
    description: d.description || "",
    dueDate: d.dueDate || null,
    status: ["pending", "in_progress", "completed"].includes(d.status) ? d.status : "pending",
    criteria: d.criteria || null,
    order: Number(d.order) || 0,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeTask(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    phaseId: d.phaseId || null,
    milestoneId: d.milestoneId || null,
    title: d.title || "Task",
    description: d.description || "",
    priority: VALID_PRIORITIES.has(d.priority) ? d.priority : "medium",
    status: VALID_TASK_STATUSES.has(d.status) ? d.status : "todo",
    dueDate: d.dueDate || null,
    scheduledDate: d.scheduledDate || null,
    timeBlock: d.timeBlock || null,
    estimatedMinutes: d.estimatedMinutes != null ? Number(d.estimatedMinutes) : null,
    dependsOnTaskIds: Array.isArray(d.dependsOnTaskIds) ? d.dependsOnTaskIds : [],
    subtasks: Array.isArray(d.subtasks) ? d.subtasks : [],
    order: Number(d.order) || 0,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeMessage(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    role: d.role === "user" ? "user" : "assistant",
    content: d.content || "",
    proposedDiff: d.proposedDiff || null,
    provider: d.provider || null,
    model: d.model || null,
    createdAt: toIso(d.createdAt),
  };
}

function serializeHistory(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    action: d.action || "updated",
    summary: d.summary || "",
    actor: d.actor === "ai_user_approved" ? "ai_user_approved" : "user",
    createdAt: toIso(d.createdAt),
  };
}

function cleanSubtasks(subtasks) {
  if (!Array.isArray(subtasks)) return [];
  return subtasks
    .filter((st) => st && typeof st.title === "string" && st.title.trim())
    .slice(0, 20)
    .map((st, idx) => ({
      id: isSafeId(st.id) ? st.id : `sub_${idx}_${Date.now().toString(36)}`,
      title: clipInline(st.title, 200),
      completed: Boolean(st.completed),
    }));
}

async function recalculatePlanProgress(planRef) {
  const [phasesSnap, milestonesSnap, tasksSnap] = await Promise.all([
    planRef.collection("phases").get(),
    planRef.collection("milestones").get(),
    planRef.collection("tasks").get(),
  ]);

  const tasks = tasksSnap.docs.map((d) => d.data());
  const milestones = milestonesSnap.docs.map((d) => d.data());
  const completedTasks = tasks.filter((t) => t.status === "completed").length;
  const completedMilestones = milestones.filter((m) => m.status === "completed").length;

  let progressPct = 0;
  if (tasks.length > 0 && milestones.length > 0) {
    const taskScore = (completedTasks / tasks.length) * 0.7;
    const msScore = (completedMilestones / milestones.length) * 0.3;
    progressPct = Math.round((taskScore + msScore) * 100);
  } else if (tasks.length > 0) {
    progressPct = Math.round((completedTasks / tasks.length) * 100);
  } else if (milestones.length > 0) {
    progressPct = Math.round((completedMilestones / milestones.length) * 100);
  }

  await planRef.update({
    phaseCount: phasesSnap.size,
    milestoneCount: milestonesSnap.size,
    taskCount: tasksSnap.size,
    completedTaskCount: completedTasks,
    progressPct,
    updatedAt: serverTs(),
  });
}

async function addPlanHistory(planRef, uid, { action, summary, actor = "user" }) {
  const histId = newId("phist");
  await planRef.collection("history").doc(histId).set({
    id: histId,
    uid,
    action: clipInline(action, 80),
    summary: clipInline(summary, 320),
    actor,
    createdAt: serverTs(),
  });
}

async function loadFullPlan(planRef) {
  const [planSnap, phasesSnap, milestonesSnap, tasksSnap, msgsSnap, histSnap] = await Promise.all([
    planRef.get(),
    planRef.collection("phases").orderBy("order", "asc").limit(60).get(),
    planRef.collection("milestones").orderBy("order", "asc").limit(80).get(),
    planRef.collection("tasks").orderBy("order", "asc").limit(200).get(),
    planRef.collection("messages").orderBy("createdAt", "asc").limit(80).get(),
    planRef.collection("history").orderBy("createdAt", "desc").limit(40).get(),
  ]);

  if (!planSnap.exists) return null;
  return {
    plan: serializePlan(planSnap),
    phases: phasesSnap.docs.map(serializePhase),
    milestones: milestonesSnap.docs.map(serializeMilestone),
    tasks: tasksSnap.docs.map(serializeTask),
    messages: msgsSnap.docs.map(serializeMessage),
    history: histSnap.docs.map(serializeHistory),
  };
}

async function handlePlanningGet(req, res, decoded) {
  const uid = decoded.uid;
  const col = userRoot(uid).collection("planningProjects");
  const id = req.query?.id ? String(req.query.id).trim() : "";

  if (id) {
    if (!isSafeId(id)) return res.status(400).json({ error: "Invalid plan id." });
    const full = await loadFullPlan(col.doc(id));
    if (!full) return res.status(404).json({ error: "Plan not found." });
    return res.status(200).json(full);
  }

  const limitNum = Math.min(50, Math.max(1, Number(req.query?.limit) || 24));
  const statusFilter = req.query?.status ? String(req.query.status).trim() : "";
  const typeFilter = req.query?.planType ? String(req.query.planType).trim() : "";
  const categoryFilter = req.query?.category ? String(req.query.category).trim() : "";

  const snap = await col.orderBy("updatedAt", "desc").limit(80).get();
  let plans = snap.docs.map(serializePlan);

  if (statusFilter && VALID_STATUSES.has(statusFilter)) {
    plans = plans.filter((p) => p.status === statusFilter);
  } else if (req.query?.includeArchived !== "true") {
    plans = plans.filter((p) => p.status !== "archived");
  }
  if (typeFilter) plans = plans.filter((p) => p.planType === typeFilter);
  if (categoryFilter) plans = plans.filter((p) => p.category === categoryFilter);

  return res.status(200).json({ plans: plans.slice(0, limitNum), total: plans.length });
}

async function handlePlanningPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const action = clipInline(body?.action, 40);
  const col = userRoot(uid).collection("planningProjects");

  if (action === "create_plan") {
    const name = clipInline(body.name, 200);
    if (!name) return res.status(400).json({ error: "Plan name is required." });

    if (body.idempotencyKey) {
      const existing = await findByIdempotencyKey(col, body.idempotencyKey);
      if (existing) {
        return res.status(200).json({ plan: serializePlan(existing), deduplicated: true });
      }
    }

    const id = newId("plan");
    const planType = clipInline(body.planType || "roadmap", 48).toLowerCase() || "roadmap";
    const category = clipInline(body.category || "personal", 48).toLowerCase() || "personal";
    const linkedResearchId = isSafeId(body.linkedResearchId) ? body.linkedResearchId : null;

    const docData = {
      id,
      uid,
      schemaVersion: 1,
      name,
      objective: clip(body.objective || "", 1200),
      overview: clip(body.overview || "", 1200),
      description: clip(body.description || "", 6000),
      planType,
      category,
      projectInstructions: clip(body.projectInstructions || "", 3000),
      status: VALID_STATUSES.has(body.status) ? body.status : "active",
      progressPct: 0,
      timeframe: body.timeframe ? clipInline(body.timeframe, 120) : null,
      startDate: body.startDate ? clipInline(body.startDate, 20) : new Date().toISOString().slice(0, 10),
      targetDate: body.targetDate ? clipInline(body.targetDate, 20) : null,
      linkedResearchId,
      strategyMetadata: null,
      scheduleMetadata: null,
      phaseCount: 0,
      milestoneCount: 0,
      taskCount: 0,
      completedTaskCount: 0,
      ...(body.idempotencyKey ? { idempotencyKey: clipInline(body.idempotencyKey, 120) } : {}),
      createdAt: serverTs(),
      updatedAt: serverTs(),
    };

    const planRef = col.doc(id);
    await planRef.set(docData);
    await addPlanHistory(planRef, uid, {
      action: "created",
      summary: `Created ${planType.replace(/_/g, " ")} "${name}"`,
      actor: "user",
    });

    // If linked to research, update research project back-link
    if (linkedResearchId) {
      const resRef = userRoot(uid).collection("researchProjects").doc(linkedResearchId);
      const resSnap = await resRef.get().catch(() => null);
      if (resSnap?.exists) {
        const existingLinked = Array.isArray(resSnap.data()?.linkedPlanIds)
          ? resSnap.data().linkedPlanIds
          : [];
        if (!existingLinked.includes(id)) {
          await resRef.update({ linkedPlanIds: [...existingLinked, id], updatedAt: serverTs() });
        }
      }
    }

    await recordActivity(uid, {
      workspace: "planning",
      action: "created_plan",
      entityId: id,
      entityTitle: name,
      summary: docData.objective || `New ${planType.replace(/_/g, " ")}`,
      href: `/planning/${id}`,
    });

    const fresh = await planRef.get();
    return res.status(201).json({ plan: serializePlan(fresh) });
  }

  const planId = String(body.planId || "").trim();
  if (!isSafeId(planId)) return res.status(400).json({ error: "Valid planId is required." });
  const planRef = col.doc(planId);
  const planSnap = await planRef.get();
  if (!planSnap.exists) return res.status(404).json({ error: "Plan not found." });
  const plan = serializePlan(planSnap);

  if (action === "update_plan") {
    const updates = { updatedAt: serverTs() };
    if (typeof body.name === "string" && body.name.trim()) updates.name = clipInline(body.name, 200);
    if (typeof body.objective === "string") updates.objective = clip(body.objective, 1200);
    if (typeof body.overview === "string") updates.overview = clip(body.overview, 1200);
    if (typeof body.description === "string") updates.description = clip(body.description, 6000);
    if (typeof body.projectInstructions === "string") updates.projectInstructions = clip(body.projectInstructions, 3000);
    if (typeof body.planType === "string" && body.planType.trim()) updates.planType = clipInline(body.planType, 48).toLowerCase();
    if (typeof body.category === "string" && body.category.trim()) updates.category = clipInline(body.category, 48).toLowerCase();
    if (typeof body.timeframe === "string") updates.timeframe = clipInline(body.timeframe, 120) || null;
    if (typeof body.startDate === "string") updates.startDate = clipInline(body.startDate, 20) || null;
    if (typeof body.targetDate === "string") updates.targetDate = clipInline(body.targetDate, 20) || null;
    if (VALID_STATUSES.has(body.status)) updates.status = body.status;

    await planRef.update(updates);
    const fresh = await planRef.get();
    return res.status(200).json({ plan: serializePlan(fresh) });
  }

  if (action === "delete_plan") {
    await firestore().recursiveDelete(planRef);
    return res.status(200).json({ ok: true, deleted: planId });
  }

  if (action === "generate_ai_plan") {
    const typeConf = PLAN_TYPE_CONFIG[plan.planType] || {
      label: plan.planType,
      guidance: "Build a structured, actionable plan tailored to the user's objective and timeframe.",
    };

    const today = new Date().toISOString().slice(0, 10);
    const prompt = `Generate a complete, realistic, structured ${typeConf.label} plan.

PLAN METADATA:
- Name: ${plan.name}
- Type: ${typeConf.label} (${plan.planType})
- Category: ${plan.category}
- Objective: ${plan.objective || "Not specified"}
- Overview: ${plan.overview || "Not specified"}
- Detailed Description: ${plan.description || "Not specified"}
- Start Date: ${plan.startDate || today}
- Target Date: ${plan.targetDate || "Flexible"}
- Timeframe: ${plan.timeframe || "Not specified"}
${buildFencedProjectInstructions(plan.projectInstructions)}

PLAN-TYPE SPECIFIC INSTRUCTION:
${typeConf.guidance}

Return strict JSON (no markdown fences) matching this exact schema:
{
  "phases": [
    {
      "key": "p1",
      "title": "Phase title",
      "description": "What this phase achieves",
      "startDate": "YYYY-MM-DD or null",
      "endDate": "YYYY-MM-DD or null"
    }
  ],
  "milestones": [
    {
      "key": "m1",
      "phaseKey": "p1 or null",
      "title": "Milestone title",
      "description": "Outcome description",
      "dueDate": "YYYY-MM-DD or null",
      "criteria": "How completion is verified"
    }
  ],
  "tasks": [
    {
      "key": "t1",
      "phaseKey": "p1 or null",
      "milestoneKey": "m1 or null",
      "title": "Actionable task title",
      "description": "Specific guidance for executing this task",
      "priority": "low | medium | high | urgent",
      "dueDate": "YYYY-MM-DD or null",
      "scheduledDate": "YYYY-MM-DD or null",
      "timeBlock": "e.g. Morning Deep Work or null",
      "estimatedMinutes": 45,
      "dependsOnKeys": ["t0"],
      "subtasks": [{ "title": "Concrete subtask" }]
    }
  ],
  "strategyMetadata": ${
    plan.planType === "strategy"
      ? `{
    "coreObjectives": ["Objective 1", "Objective 2"],
    "approaches": [{ "title": "Approach", "rationale": "Why", "tradeOffs": "Trade-off" }],
    "considerations": ["Key constraint or factor"],
    "risks": [{ "risk": "Risk description", "impact": "high", "mitigation": "How to mitigate" }],
    "recommendedActions": ["Immediate strategic move"]
  }`
      : "null"
  },
  "scheduleMetadata": ${
    plan.planType === "schedule"
      ? `{
    "cadence": "Weekly / Daily cadence summary",
    "timeBlocks": [{ "label": "Deep Focus Block", "window": "09:00 - 11:00", "focus": "Core execution" }]
  }`
      : "null"
  }
}`;

    const metaOut = {};
    const generated = await aiComplete({
      messages: [
        { role: "system", content: PLANNING_SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
      json: true,
      temperature: 0.4,
      maxTokens: 3800,
      metaOut,
      requestId: generateRequestId(),
      apiRoute: "/api/workspace/planning:generate",
    });

    if (!generated || typeof generated !== "object") {
      return res.status(502).json({ error: "AI returned an invalid plan format. Please retry." });
    }

    // Clear prior AI-generated items if user requested a fresh generation on an empty or reset plan
    if (body.replaceExisting === true) {
      const [oldPhases, oldMs, oldTasks] = await Promise.all([
        planRef.collection("phases").get(),
        planRef.collection("milestones").get(),
        planRef.collection("tasks").get(),
      ]);
      const delBatch = firestore().batch();
      oldPhases.forEach((d) => delBatch.delete(d.ref));
      oldMs.forEach((d) => delBatch.delete(d.ref));
      oldTasks.forEach((d) => delBatch.delete(d.ref));
      await delBatch.commit();
    }

    const batch = firestore().batch();
    const phaseKeyToId = new Map();
    const msKeyToId = new Map();
    const taskKeyToId = new Map();

    const phasesInput = Array.isArray(generated.phases) ? generated.phases.slice(0, 12) : [];
    phasesInput.forEach((p, idx) => {
      if (!p || !p.title) return;
      const id = newId("phase");
      if (p.key) phaseKeyToId.set(String(p.key), id);
      batch.set(planRef.collection("phases").doc(id), {
        id,
        uid,
        title: clipInline(p.title, 240),
        description: clip(p.description || "", 1200),
        order: idx + 1,
        startDate: p.startDate ? clipInline(p.startDate, 20) : null,
        endDate: p.endDate ? clipInline(p.endDate, 20) : null,
        status: idx === 0 ? "active" : "upcoming",
        createdAt: serverTs(),
        updatedAt: serverTs(),
      });
    });

    const msInput = Array.isArray(generated.milestones) ? generated.milestones.slice(0, 20) : [];
    msInput.forEach((m, idx) => {
      if (!m || !m.title) return;
      const id = newId("ms");
      if (m.key) msKeyToId.set(String(m.key), id);
      batch.set(planRef.collection("milestones").doc(id), {
        id,
        uid,
        phaseId: m.phaseKey ? phaseKeyToId.get(String(m.phaseKey)) || null : null,
        title: clipInline(m.title, 240),
        description: clip(m.description || "", 1200),
        dueDate: m.dueDate ? clipInline(m.dueDate, 20) : null,
        status: "pending",
        criteria: m.criteria ? clipInline(m.criteria, 400) : null,
        order: idx + 1,
        createdAt: serverTs(),
        updatedAt: serverTs(),
      });
    });

    const tasksInput = Array.isArray(generated.tasks) ? generated.tasks.slice(0, 40) : [];
    // Pre-allocate task IDs so dependsOnKeys can map reliably
    tasksInput.forEach((t, idx) => {
      if (!t || !t.title) return;
      const id = newId("task");
      taskKeyToId.set(String(t.key || `t${idx + 1}`), id);
      t._resolvedId = id;
    });

    tasksInput.forEach((t, idx) => {
      if (!t || !t.title || !t._resolvedId) return;
      const dependsOnTaskIds = Array.isArray(t.dependsOnKeys)
        ? t.dependsOnKeys
            .map((k) => taskKeyToId.get(String(k)))
            .filter((resolved) => Boolean(resolved && resolved !== t._resolvedId))
        : [];

      batch.set(planRef.collection("tasks").doc(t._resolvedId), {
        id: t._resolvedId,
        uid,
        phaseId: t.phaseKey ? phaseKeyToId.get(String(t.phaseKey)) || null : null,
        milestoneId: t.milestoneKey ? msKeyToId.get(String(t.milestoneKey)) || null : null,
        title: clipInline(t.title, 300),
        description: clip(t.description || "", 1600),
        priority: VALID_PRIORITIES.has(t.priority) ? t.priority : "medium",
        status: "todo",
        dueDate: t.dueDate ? clipInline(t.dueDate, 20) : null,
        scheduledDate: t.scheduledDate ? clipInline(t.scheduledDate, 20) : null,
        timeBlock: t.timeBlock ? clipInline(t.timeBlock, 120) : null,
        estimatedMinutes:
          t.estimatedMinutes != null && !isNaN(Number(t.estimatedMinutes))
            ? Math.min(600, Math.max(5, Math.round(Number(t.estimatedMinutes))))
            : null,
        dependsOnTaskIds,
        subtasks: cleanSubtasks(t.subtasks),
        order: idx + 1,
        createdAt: serverTs(),
        updatedAt: serverTs(),
      });
    });

    const planMetaUpdates = { updatedAt: serverTs() };
    if (generated.strategyMetadata && typeof generated.strategyMetadata === "object") {
      planMetaUpdates.strategyMetadata = {
        coreObjectives: cleanStringArray(generated.strategyMetadata.coreObjectives, { maxItems: 8, maxLen: 240 }),
        approaches: Array.isArray(generated.strategyMetadata.approaches)
          ? generated.strategyMetadata.approaches.slice(0, 6).map((a) => ({
              title: clipInline(a?.title || "Approach", 180),
              rationale: clip(a?.rationale || "", 500),
              tradeOffs: clip(a?.tradeOffs || "", 400),
            }))
          : [],
        considerations: cleanStringArray(generated.strategyMetadata.considerations, { maxItems: 8, maxLen: 240 }),
        risks: Array.isArray(generated.strategyMetadata.risks)
          ? generated.strategyMetadata.risks.slice(0, 8).map((r) => ({
              risk: clipInline(r?.risk || "Risk", 220),
              impact: ["low", "medium", "high"].includes(r?.impact) ? r.impact : "medium",
              mitigation: clip(r?.mitigation || "", 400),
            }))
          : [],
        recommendedActions: cleanStringArray(generated.strategyMetadata.recommendedActions, { maxItems: 8, maxLen: 240 }),
      };
    }
    if (generated.scheduleMetadata && typeof generated.scheduleMetadata === "object") {
      planMetaUpdates.scheduleMetadata = {
        cadence: clipInline(generated.scheduleMetadata.cadence || "", 200),
        timeBlocks: Array.isArray(generated.scheduleMetadata.timeBlocks)
          ? generated.scheduleMetadata.timeBlocks.slice(0, 10).map((b) => ({
              label: clipInline(b?.label || "Block", 100),
              window: clipInline(b?.window || "", 80),
              focus: clipInline(b?.focus || "", 180),
            }))
          : [],
      };
    }

    batch.update(planRef, planMetaUpdates);
    await batch.commit();
    await recalculatePlanProgress(planRef);
    await addPlanHistory(planRef, uid, {
      action: "ai_generated",
      summary: `Generated structured ${typeConf.label} (${phasesInput.length} phases, ${msInput.length} milestones, ${tasksInput.length} tasks)`,
      actor: "ai_user_approved",
    });

    const full = await loadFullPlan(planRef);
    return res.status(200).json(full);
  }

  if (action === "upsert_phase") {
    const phaseId = isSafeId(body.phaseId) ? body.phaseId : newId("phase");
    const title = clipInline(body.title, 240);
    if (!title) return res.status(400).json({ error: "Phase title is required." });
    const ref = planRef.collection("phases").doc(phaseId);
    const exists = (await ref.get()).exists;
    await ref.set(
      {
        id: phaseId,
        uid,
        title,
        description: clip(body.description || "", 1200),
        order: Number(body.order) || 1,
        startDate: body.startDate ? clipInline(body.startDate, 20) : null,
        endDate: body.endDate ? clipInline(body.endDate, 20) : null,
        status: ["upcoming", "active", "completed"].includes(body.status) ? body.status : "upcoming",
        updatedAt: serverTs(),
        ...(exists ? {} : { createdAt: serverTs() }),
      },
      { merge: true }
    );
    await recalculatePlanProgress(planRef);
    return res.status(exists ? 200 : 201).json({ phase: serializePhase(await ref.get()) });
  }

  if (action === "delete_phase") {
    const phaseId = String(body.phaseId || "").trim();
    if (!isSafeId(phaseId)) return res.status(400).json({ error: "Invalid phaseId." });
    await planRef.collection("phases").doc(phaseId).delete();
    await recalculatePlanProgress(planRef);
    return res.status(200).json({ ok: true, deleted: phaseId });
  }

  if (action === "upsert_milestone") {
    const milestoneId = isSafeId(body.milestoneId) ? body.milestoneId : newId("ms");
    const ref = planRef.collection("milestones").doc(milestoneId);
    const existingSnap = await ref.get();
    const existing = existingSnap.exists ? existingSnap.data() : null;

    const title =
      typeof body.title === "string" && body.title.trim()
        ? clipInline(body.title, 240)
        : existing?.title;
    if (!title) return res.status(400).json({ error: "Milestone title is required." });

    const status = ["pending", "in_progress", "completed"].includes(body.status)
      ? body.status
      : existing?.status || "pending";

    await ref.set(
      {
        id: milestoneId,
        uid,
        phaseId:
          body.phaseId !== undefined
            ? isSafeId(body.phaseId)
              ? body.phaseId
              : null
            : existing?.phaseId || null,
        title,
        description:
          body.description !== undefined
            ? clip(body.description || "", 1200)
            : existing?.description || "",
        dueDate:
          body.dueDate !== undefined
            ? body.dueDate
              ? clipInline(body.dueDate, 20)
              : null
            : existing?.dueDate || null,
        status,
        criteria:
          body.criteria !== undefined
            ? body.criteria
              ? clipInline(body.criteria, 400)
              : null
            : existing?.criteria || null,
        order:
          body.order !== undefined
            ? Number(body.order) || 1
            : Number(existing?.order) || 1,
        updatedAt: serverTs(),
        ...(existing ? {} : { createdAt: serverTs() }),
      },
      { merge: true }
    );
    await recalculatePlanProgress(planRef);
    const [freshMs, freshPlan] = await Promise.all([ref.get(), planRef.get()]);
    return res
      .status(existing ? 200 : 201)
      .json({ milestone: serializeMilestone(freshMs), plan: serializePlan(freshPlan) });
  }

  if (action === "delete_milestone") {
    const milestoneId = String(body.milestoneId || "").trim();
    if (!isSafeId(milestoneId)) return res.status(400).json({ error: "Invalid milestoneId." });
    await planRef.collection("milestones").doc(milestoneId).delete();
    await recalculatePlanProgress(planRef);
    return res.status(200).json({ ok: true, deleted: milestoneId });
  }

  if (action === "upsert_task") {
    const taskId = isSafeId(body.taskId) ? body.taskId : newId("task");
    const ref = planRef.collection("tasks").doc(taskId);
    const existingSnap = await ref.get();
    const existing = existingSnap.exists ? existingSnap.data() : null;

    const title =
      typeof body.title === "string" && body.title.trim()
        ? clipInline(body.title, 300)
        : existing?.title;
    if (!title) return res.status(400).json({ error: "Task title is required." });

    const status = VALID_TASK_STATUSES.has(body.status)
      ? body.status
      : existing?.status || "todo";
    const priority = VALID_PRIORITIES.has(body.priority)
      ? body.priority
      : existing?.priority || "medium";

    await ref.set(
      {
        id: taskId,
        uid,
        phaseId:
          body.phaseId !== undefined
            ? isSafeId(body.phaseId)
              ? body.phaseId
              : null
            : existing?.phaseId || null,
        milestoneId:
          body.milestoneId !== undefined
            ? isSafeId(body.milestoneId)
              ? body.milestoneId
              : null
            : existing?.milestoneId || null,
        title,
        description:
          body.description !== undefined
            ? clip(body.description, 1600)
            : existing?.description || "",
        priority,
        status,
        dueDate:
          body.dueDate !== undefined
            ? body.dueDate
              ? clipInline(body.dueDate, 20)
              : null
            : existing?.dueDate || null,
        scheduledDate:
          body.scheduledDate !== undefined
            ? body.scheduledDate
              ? clipInline(body.scheduledDate, 20)
              : null
            : existing?.scheduledDate || null,
        timeBlock:
          body.timeBlock !== undefined
            ? body.timeBlock
              ? clipInline(body.timeBlock, 120)
              : null
            : existing?.timeBlock || null,
        estimatedMinutes:
          body.estimatedMinutes !== undefined
            ? body.estimatedMinutes != null
              ? Math.min(600, Math.max(5, Number(body.estimatedMinutes)))
              : null
            : existing?.estimatedMinutes ?? null,
        dependsOnTaskIds: Array.isArray(body.dependsOnTaskIds)
          ? cleanStringArray(body.dependsOnTaskIds, { maxItems: 10, maxLen: 120 })
          : existing?.dependsOnTaskIds || [],
        subtasks:
          body.subtasks !== undefined ? cleanSubtasks(body.subtasks) : existing?.subtasks || [],
        order: body.order !== undefined ? Number(body.order) || 1 : existing?.order || 1,
        updatedAt: serverTs(),
        ...(existing ? {} : { createdAt: serverTs() }),
      },
      { merge: true }
    );

    await recalculatePlanProgress(planRef);
    const freshTask = await ref.get();
    const freshPlan = await planRef.get();
    return res.status(existing ? 200 : 201).json({
      task: serializeTask(freshTask),
      plan: serializePlan(freshPlan),
    });
  }

  if (action === "delete_task") {
    const taskId = String(body.taskId || "").trim();
    if (!isSafeId(taskId)) return res.status(400).json({ error: "Invalid taskId." });
    await planRef.collection("tasks").doc(taskId).delete();
    await recalculatePlanProgress(planRef);
    const freshPlan = await planRef.get();
    return res.status(200).json({ ok: true, deleted: taskId, plan: serializePlan(freshPlan) });
  }

  if (action === "ask_assistant") {
    const instruction = clip(body.message, 4000);
    if (!instruction) return res.status(400).json({ error: "Please enter a message or modification request." });

    const [phasesSnap, msSnap, tasksSnap, msgsSnap] = await Promise.all([
      planRef.collection("phases").orderBy("order", "asc").limit(30).get(),
      planRef.collection("milestones").orderBy("order", "asc").limit(40).get(),
      planRef.collection("tasks").orderBy("order", "asc").limit(80).get(),
      planRef.collection("messages").orderBy("createdAt", "asc").limit(16).get(),
    ]);

    const phases = phasesSnap.docs.map(serializePhase);
    const milestones = msSnap.docs.map(serializeMilestone);
    const tasks = tasksSnap.docs.map(serializeTask);
    const recentMsgs = msgsSnap.docs.map(serializeMessage).slice(-8);

    const snapshotContext = JSON.stringify({
      plan: {
        name: plan.name,
        planType: plan.planType,
        category: plan.category,
        objective: plan.objective,
        timeframe: plan.timeframe,
        startDate: plan.startDate,
        targetDate: plan.targetDate,
      },
      phases: phases.map((p) => ({
        id: p.id,
        title: p.title,
        status: p.status,
        startDate: p.startDate,
        endDate: p.endDate,
      })),
      milestones: milestones.map((m) => ({
        id: m.id,
        phaseId: m.phaseId,
        title: m.title,
        dueDate: m.dueDate,
        status: m.status,
      })),
      tasks: tasks.map((t) => ({
        id: t.id,
        phaseId: t.phaseId,
        milestoneId: t.milestoneId,
        title: t.title,
        priority: t.priority,
        status: t.status,
        dueDate: t.dueDate,
        scheduledDate: t.scheduledDate,
      })),
    });

    const prompt = `CURRENT PLAN SNAPSHOT:
${snapshotContext}
${buildFencedProjectInstructions(plan.projectInstructions)}

USER REQUEST:
"${instruction}"

Respond to the user. If the user is asking to modify, compress, extend, reprioritize, or add items to this plan, propose exact, reviewable changes in "proposedDiff" referencing existing IDs where updating or removing, and NEVER deleting completed tasks unless explicitly requested. If this is purely a question or discussion with no plan changes needed, set "proposedDiff" to null.

Return strict JSON (no markdown fences):
{
  "reply": "Clear explanation of your recommendation or answer",
  "proposedDiff": null | {
    "summary": "Short summary of proposed modifications",
    "changes": [
      {
        "entity": "plan_meta | phase | milestone | task",
        "operation": "add | update | remove",
        "targetId": "existing id for update/remove, or null for add",
        "title": "Human-readable change title",
        "reason": "Why this change helps",
        "data": { "title": "...", "dueDate": "YYYY-MM-DD", "priority": "high", "description": "...", "timeframe": "...", "targetDate": "..." }
      }
    ]
  }
}`;

    const metaOut = {};
    const parsed = await aiComplete({
      messages: [
        { role: "system", content: PLANNING_SYSTEM_PROMPT },
        ...recentMsgs.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: prompt },
      ],
      json: true,
      temperature: 0.35,
      maxTokens: 2800,
      metaOut,
      apiRoute: "/api/workspace/planning:assistant",
    });

    const replyText =
      typeof parsed?.reply === "string" && parsed.reply.trim()
        ? parsed.reply.trim()
        : "I reviewed your plan. Let me know which specific adjustments you would like to preview.";

    let proposedDiff = null;
    if (
      parsed?.proposedDiff &&
      Array.isArray(parsed.proposedDiff.changes) &&
      parsed.proposedDiff.changes.length > 0
    ) {
      proposedDiff = {
        proposalId: newId("prop"),
        summary: clipInline(parsed.proposedDiff.summary || "Proposed plan modifications", 240),
        status: "pending",
        changes: parsed.proposedDiff.changes
          .filter(
            (c) =>
              c &&
              ["plan_meta", "phase", "milestone", "task"].includes(c.entity) &&
              ["add", "update", "remove"].includes(c.operation)
          )
          .slice(0, 30)
          .map((c) => ({
            entity: c.entity,
            operation: c.operation,
            targetId: isSafeId(c.targetId) ? c.targetId : null,
            title: clipInline(c.title || "Update", 200),
            reason: clipInline(c.reason || "", 260),
            data: c.data && typeof c.data === "object" ? c.data : {},
          })),
      };
      if (proposedDiff.changes.length === 0) proposedDiff = null;
    }

    const userMsgId = newId("pmsg");
    const aiMsgId = newId("pmsg");
    const batch = firestore().batch();
    batch.set(planRef.collection("messages").doc(userMsgId), {
      id: userMsgId,
      uid,
      role: "user",
      content: instruction,
      proposedDiff: null,
      createdAt: serverTs(),
    });
    batch.set(planRef.collection("messages").doc(aiMsgId), {
      id: aiMsgId,
      uid,
      role: "assistant",
      content: replyText,
      proposedDiff,
      provider: metaOut.provider || null,
      model: metaOut.model || null,
      createdAt: serverTs(),
    });
    await batch.commit();

    const [savedUser, savedAi] = await Promise.all([
      planRef.collection("messages").doc(userMsgId).get(),
      planRef.collection("messages").doc(aiMsgId).get(),
    ]);
    return res.status(200).json({
      userMessage: serializeMessage(savedUser),
      assistantMessage: serializeMessage(savedAi),
    });
  }

  if (action === "apply_proposal" || action === "discard_proposal") {
    const messageId = String(body.messageId || "").trim();
    if (!isSafeId(messageId)) return res.status(400).json({ error: "Invalid messageId." });
    const msgRef = planRef.collection("messages").doc(messageId);
    const msgSnap = await msgRef.get();
    if (!msgSnap.exists) return res.status(404).json({ error: "Proposal message not found." });

    const msgData = msgSnap.data();
    const diff = msgData?.proposedDiff;
    if (!diff || diff.status !== "pending") {
      return res.status(409).json({ error: "This proposal has already been processed." });
    }

    if (action === "discard_proposal") {
      await msgRef.update({ "proposedDiff.status": "discarded" });
      return res.status(200).json({ ok: true, status: "discarded" });
    }

    const batch = firestore().batch();
    for (const ch of diff.changes || []) {
      const data = ch.data || {};
      if (ch.entity === "plan_meta" && ch.operation === "update") {
        const metaUpdates = { updatedAt: serverTs() };
        if (typeof data.timeframe === "string") metaUpdates.timeframe = clipInline(data.timeframe, 120);
        if (typeof data.targetDate === "string") metaUpdates.targetDate = clipInline(data.targetDate, 20);
        if (typeof data.objective === "string") metaUpdates.objective = clip(data.objective, 1200);
        batch.update(planRef, metaUpdates);
      } else if (ch.entity === "phase") {
        if (ch.operation === "remove" && isSafeId(ch.targetId)) {
          batch.delete(planRef.collection("phases").doc(ch.targetId));
        } else if (ch.operation === "update" && isSafeId(ch.targetId)) {
          const u = { updatedAt: serverTs() };
          if (typeof data.title === "string") u.title = clipInline(data.title, 240);
          if (typeof data.description === "string") u.description = clip(data.description, 1200);
          if (typeof data.startDate === "string") u.startDate = clipInline(data.startDate, 20);
          if (typeof data.endDate === "string") u.endDate = clipInline(data.endDate, 20);
          batch.update(planRef.collection("phases").doc(ch.targetId), u);
        } else if (ch.operation === "add") {
          const id = newId("phase");
          batch.set(planRef.collection("phases").doc(id), {
            id,
            uid,
            title: clipInline(data.title || ch.title, 240),
            description: clip(data.description || "", 1200),
            order: Number(data.order) || 99,
            startDate: data.startDate ? clipInline(data.startDate, 20) : null,
            endDate: data.endDate ? clipInline(data.endDate, 20) : null,
            status: "upcoming",
            createdAt: serverTs(),
            updatedAt: serverTs(),
          });
        }
      } else if (ch.entity === "milestone") {
        if (ch.operation === "remove" && isSafeId(ch.targetId)) {
          batch.delete(planRef.collection("milestones").doc(ch.targetId));
        } else if (ch.operation === "update" && isSafeId(ch.targetId)) {
          const u = { updatedAt: serverTs() };
          if (typeof data.title === "string") u.title = clipInline(data.title, 240);
          if (typeof data.dueDate === "string") u.dueDate = clipInline(data.dueDate, 20);
          if (typeof data.description === "string") u.description = clip(data.description, 1200);
          batch.update(planRef.collection("milestones").doc(ch.targetId), u);
        } else if (ch.operation === "add") {
          const id = newId("ms");
          batch.set(planRef.collection("milestones").doc(id), {
            id,
            uid,
            phaseId: isSafeId(data.phaseId) ? data.phaseId : null,
            title: clipInline(data.title || ch.title, 240),
            description: clip(data.description || "", 1200),
            dueDate: data.dueDate ? clipInline(data.dueDate, 20) : null,
            status: "pending",
            criteria: data.criteria ? clipInline(data.criteria, 400) : null,
            order: Number(data.order) || 99,
            createdAt: serverTs(),
            updatedAt: serverTs(),
          });
        }
      } else if (ch.entity === "task") {
        if (ch.operation === "remove" && isSafeId(ch.targetId)) {
          batch.delete(planRef.collection("tasks").doc(ch.targetId));
        } else if (ch.operation === "update" && isSafeId(ch.targetId)) {
          const u = { updatedAt: serverTs() };
          if (typeof data.title === "string") u.title = clipInline(data.title, 300);
          if (typeof data.description === "string") u.description = clip(data.description, 1600);
          if (VALID_PRIORITIES.has(data.priority)) u.priority = data.priority;
          if (VALID_TASK_STATUSES.has(data.status)) u.status = data.status;
          if (typeof data.dueDate === "string") u.dueDate = clipInline(data.dueDate, 20);
          if (typeof data.scheduledDate === "string") u.scheduledDate = clipInline(data.scheduledDate, 20);
          batch.update(planRef.collection("tasks").doc(ch.targetId), u);
        } else if (ch.operation === "add") {
          const id = newId("task");
          batch.set(planRef.collection("tasks").doc(id), {
            id,
            uid,
            phaseId: isSafeId(data.phaseId) ? data.phaseId : null,
            milestoneId: isSafeId(data.milestoneId) ? data.milestoneId : null,
            title: clipInline(data.title || ch.title, 300),
            description: clip(data.description || "", 1600),
            priority: VALID_PRIORITIES.has(data.priority) ? data.priority : "medium",
            status: "todo",
            dueDate: data.dueDate ? clipInline(data.dueDate, 20) : null,
            scheduledDate: data.scheduledDate ? clipInline(data.scheduledDate, 20) : null,
            timeBlock: data.timeBlock ? clipInline(data.timeBlock, 120) : null,
            estimatedMinutes: data.estimatedMinutes ? Number(data.estimatedMinutes) : null,
            dependsOnTaskIds: [],
            subtasks: cleanSubtasks(data.subtasks),
            order: Number(data.order) || 99,
            createdAt: serverTs(),
            updatedAt: serverTs(),
          });
        }
      }
    }

    batch.update(msgRef, { "proposedDiff.status": "applied" });
    await batch.commit();

    await recalculatePlanProgress(planRef);
    await addPlanHistory(planRef, uid, {
      action: "ai_modification_applied",
      summary: diff.summary,
      actor: "ai_user_approved",
    });

    const full = await loadFullPlan(planRef);
    return res.status(200).json(full);
  }

  return res.status(400).json({ error: "Unknown planning action." });
}

/**
 * Summarizes the live state of a persisted plan for the Chat AI so it always knows
 * completed tasks, deadlines, milestones, and current progress across sessions.
 */
async function summarizePlanStateForAI(uid, planId) {
  if (!isSafeId(planId)) return null;
  const planRef = userRoot(uid).collection("planningProjects").doc(planId);
  const full = await loadFullPlan(planRef);
  if (!full) return null;

  const { plan, phases, milestones, tasks } = full;
  const phaseMap = new Map(phases.map((p) => [p.id, p.title]));
  const tasksSummary = tasks.slice(0, 30).map((t) => {
    const phaseLabel = t.phaseId && phaseMap.get(t.phaseId) ? ` [${phaseMap.get(t.phaseId)}]` : "";
    const due = t.dueDate ? ` due ${t.dueDate}` : "";
    return `- (${t.status}, ${t.priority}${due})${phaseLabel} ${t.title} [id:${t.id}]`;
  });
  const msSummary = milestones.slice(0, 12).map((m) => `- (${m.status}) ${m.title}${m.dueDate ? ` due ${m.dueDate}` : ""}`);

  return [
    `Plan: "${plan.name}" (${plan.planType}, ${plan.category}) — ${plan.progressPct}% complete (${plan.completedTaskCount}/${plan.taskCount} tasks)`,
    `Objective: ${plan.objective || "(none)"}`,
    plan.timeframe ? `Timeframe: ${plan.timeframe}` : "",
    msSummary.length ? `Milestones:\n${msSummary.join("\n")}` : "",
    tasksSummary.length ? `Tasks:\n${tasksSummary.join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Creates and AI-populates a real, persistent PlanningProject directly from a chat conversation.
 */
async function createAndGeneratePlanForChat(uid, decoded, brief = {}, conversationContext = "") {
  const col = userRoot(uid).collection("planningProjects");
  const id = newId("plan");
  const planRef = col.doc(id);

  const name = clipInline(brief.name || "Personalized Action Plan", 200) || "Personalized Action Plan";
  const objective = clip(brief.objective || name, 1000);
  const planType = clipInline(brief.planType || "roadmap", 48);
  const category = clipInline(brief.category || "personal", 48);
  const timeframe = brief.timeframe ? clipInline(brief.timeframe, 120) : null;

  await planRef.set({
    id,
    uid,
    schemaVersion: 1,
    name,
    objective,
    overview: clip(brief.overview || objective, 1000),
    description: clip(conversationContext.slice(0, 2500), 4000),
    planType,
    category,
    projectInstructions: clip(brief.projectInstructions || "", 2000),
    status: "active",
    progressPct: 0,
    timeframe,
    startDate: null,
    targetDate: null,
    linkedResearchId: null,
    strategyMetadata: null,
    scheduleMetadata: null,
    phaseCount: 0,
    milestoneCount: 0,
    taskCount: 0,
    completedTaskCount: 0,
    idempotencyKey: null,
    createdAt: serverTs(),
    updatedAt: serverTs(),
  });

  // Reuse handlePlanningPost's generate_plan flow via an internal capture response
  let generatedFull = null;
  const captureRes = {
    status() {
      return this;
    },
    json(data) {
      generatedFull = data;
      return data;
    },
  };

  await handlePlanningPost(
    { headers: {}, method: "POST" },
    captureRes,
    decoded,
    {
      action: "generate_plan",
      planId: id,
      contextNote: clip(conversationContext, 2000),
    }
  );

  if (generatedFull?.plan?.id) {
    return generatedFull;
  }
  return await loadFullPlan(planRef);
}

/**
 * Applies a targeted, natural-language update requested in Chat directly to an existing plan
 * (e.g. changing a milestone deadline, adding a task, marking a task completed).
 * Returns { ok, summary, appliedCount, error }.
 */
async function applyChatPlanMutation(uid, planId, instruction) {
  if (!isSafeId(planId)) return { ok: false, error: "Invalid plan ID.", appliedCount: 0 };
  const planRef = userRoot(uid).collection("planningProjects").doc(planId);
  const full = await loadFullPlan(planRef);
  if (!full) return { ok: false, error: "Plan not found.", appliedCount: 0 };

  const summaryState = await summarizePlanStateForAI(uid, planId);
  const mutationPrompt = `Current Plan State:
${summaryState}

User's requested change:
"${clip(instruction, 1200)}"

Return STRICT JSON describing ONLY the targeted changes to existing IDs or new items to add:
{
  "summary": "1-sentence summary of what changed",
  "changes": [
    {
      "entity": "task | milestone",
      "operation": "update | add | remove",
      "targetId": "existing id if update/remove, else null",
      "data": {
        "title": "optional string",
        "dueDate": "optional YYYY-MM-DD or null",
        "status": "optional todo|in_progress|completed|blocked (for task) or pending|in_progress|completed (for milestone)",
        "priority": "optional low|medium|high|urgent"
      }
    }
  ]
}`;

  let parsed = null;
  try {
    parsed = await aiComplete({
      messages: [
        { role: "system", content: PLANNING_SYSTEM_PROMPT },
        { role: "user", content: mutationPrompt },
      ],
      json: true,
      temperature: 0.2,
      maxTokens: 1200,
      requestId: generateRequestId(),
      apiRoute: "/api/workspace/chat:plan_mutation",
    });
  } catch (err) {
    return { ok: false, error: err?.message || "AI could not compute plan update.", appliedCount: 0 };
  }

  const changes = Array.isArray(parsed?.changes) ? parsed.changes.slice(0, 15) : [];
  if (!changes.length) {
    return { ok: false, error: "No concrete plan changes were identified.", appliedCount: 0 };
  }

  const validTaskIds = new Set(full.tasks.map((t) => t.id));
  const validMsIds = new Set(full.milestones.map((m) => m.id));
  const batch = firestore().batch();
  let appliedCount = 0;

  for (const ch of changes) {
    if (!ch || typeof ch !== "object") continue;
    const data = ch.data && typeof ch.data === "object" ? ch.data : {};

    if (ch.entity === "milestone") {
      if (ch.operation === "update" && isSafeId(ch.targetId) && validMsIds.has(ch.targetId)) {
        const u = { updatedAt: serverTs() };
        if (typeof data.title === "string" && data.title.trim()) u.title = clipInline(data.title, 240);
        if (data.dueDate !== undefined) u.dueDate = data.dueDate ? clipInline(data.dueDate, 20) : null;
        if (["pending", "in_progress", "completed"].includes(data.status)) u.status = data.status;
        batch.update(planRef.collection("milestones").doc(ch.targetId), u);
        appliedCount += 1;
      } else if (ch.operation === "add" && typeof data.title === "string" && data.title.trim()) {
        const id = newId("ms");
        batch.set(planRef.collection("milestones").doc(id), {
          id,
          uid,
          phaseId: null,
          title: clipInline(data.title, 240),
          description: "",
          dueDate: data.dueDate ? clipInline(data.dueDate, 20) : null,
          status: "pending",
          criteria: null,
          order: full.milestones.length + appliedCount + 1,
          createdAt: serverTs(),
          updatedAt: serverTs(),
        });
        appliedCount += 1;
      } else if (ch.operation === "remove" && isSafeId(ch.targetId) && validMsIds.has(ch.targetId)) {
        batch.delete(planRef.collection("milestones").doc(ch.targetId));
        appliedCount += 1;
      }
    } else if (ch.entity === "task") {
      if (ch.operation === "update" && isSafeId(ch.targetId) && validTaskIds.has(ch.targetId)) {
        const u = { updatedAt: serverTs() };
        if (typeof data.title === "string" && data.title.trim()) u.title = clipInline(data.title, 300);
        if (data.dueDate !== undefined) u.dueDate = data.dueDate ? clipInline(data.dueDate, 20) : null;
        if (VALID_TASK_STATUSES.has(data.status)) u.status = data.status;
        if (VALID_PRIORITIES.has(data.priority)) u.priority = data.priority;
        batch.update(planRef.collection("tasks").doc(ch.targetId), u);
        appliedCount += 1;
      } else if (ch.operation === "add" && typeof data.title === "string" && data.title.trim()) {
        const id = newId("task");
        batch.set(planRef.collection("tasks").doc(id), {
          id,
          uid,
          phaseId: null,
          milestoneId: null,
          title: clipInline(data.title, 300),
          description: "",
          priority: VALID_PRIORITIES.has(data.priority) ? data.priority : "medium",
          status: "todo",
          dueDate: data.dueDate ? clipInline(data.dueDate, 20) : null,
          scheduledDate: null,
          timeBlock: null,
          estimatedMinutes: null,
          dependsOnTaskIds: [],
          subtasks: [],
          order: full.tasks.length + appliedCount + 1,
          createdAt: serverTs(),
          updatedAt: serverTs(),
        });
        appliedCount += 1;
      } else if (ch.operation === "remove" && isSafeId(ch.targetId) && validTaskIds.has(ch.targetId)) {
        batch.delete(planRef.collection("tasks").doc(ch.targetId));
        appliedCount += 1;
      }
    }
  }

  if (appliedCount === 0) {
    return { ok: false, error: "Target task or milestone ID was not found in your plan.", appliedCount: 0 };
  }

  await batch.commit();
  await recalculatePlanProgress(planRef);
  const summary = clipInline(parsed?.summary || `Applied ${appliedCount} plan update(s).`, 240);
  await addPlanHistory(planRef, uid, {
    action: "chat_plan_updated",
    summary,
    actor: "ai_user_approved",
  });

  return { ok: true, summary, appliedCount };
}

module.exports = {
  handlePlanningGet,
  handlePlanningPost,
  serializePlan,
  serializeMilestone,
  serializeTask,
  PLAN_TYPE_CONFIG,
  summarizePlanStateForAI,
  createAndGeneratePlanForChat,
  applyChatPlanMutation,
};
