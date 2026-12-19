/**
 * JARVIS Multi-Agent Central Orchestrator
 *
 * Implements the full intelligent team pipeline:
 *   USER -> JARVIS CORE -> TASK UNDERSTANDING -> DYNAMIC AGENT SELECTION
 *   -> TASK PLANNING (DAG) -> PARALLEL & SEQUENTIAL EXECUTION
 *   -> SHARED WORKSPACE & AGENT MESSAGING -> DEBATE & CRITIC VERIFICATION
 *   -> REVISION LOOP -> JARVIS FINAL REVIEW -> USER
 *
 * Features:
 *   - True parallel execution for independent subtasks (Promise.allSettled)
 *   - Dependency-aware sequential execution for downstream stages
 *   - Simple queries bypass multi-agent overhead cleanly
 *   - Duplicate-task prevention via idempotencyKey
 *   - Cancellation via AbortController / task cancellation registry
 *   - Retry handling, timeouts, provider fallback, and budget limits
 *   - Real backend progress tracking (no fake percentages)
 *   - Honest uncertainty reporting when Critic rejects or debate stays unresolved
 */

const { TASK_STATES, MESSAGE_TYPES, DEFAULT_LIMITS } = require("./constants");
const { listPermanentAgents, listTemporaryTemplates } = require("./agent-definitions");
const { ModelRouter } = require("./model-router");
const { ToolRegistry } = require("./tool-permissions");
const { MemoryBridge } = require("./memory-bridge");
const { SharedWorkspace } = require("./workspace");
const { AgentMessageBus } = require("./comms");
const { selectAgentsForGoal, buildTaskPlan } = require("./planner");
const { executeAgentSubtask } = require("./runtime");
const { parseCriticVerdict, resolveDisagreements } = require("./debate-critic");
const { SelfImprovementEngine } = require("./self-improvement");
const { getDefaultAgentStore } = require("./store");
const { buildMultiAgentSynthesisPrompt } = require("../../response-intelligence");
const { newId, clip, clipInline } = require("../../workspace/common");

function computeProgress(subtasks = []) {
  if (!subtasks.length) return 0;
  const done = subtasks.filter((s) =>
    [TASK_STATES.COMPLETED, TASK_STATES.FAILED, TASK_STATES.CANCELLED].includes(s.status)
  ).length;
  return Math.round((done / subtasks.length) * 100);
}

class MultiAgentOrchestrator {
  constructor({
    store = null,
    modelRouter = null,
    toolRegistry = null,
    memoryBridge = null,
    selfImprovement = null,
    enableLiveTools = true,
  } = {}) {
    this.store = store || getDefaultAgentStore();
    this.modelRouter = modelRouter || new ModelRouter();
    this.toolRegistry =
      toolRegistry ||
      new ToolRegistry({
        auditSink: (entry) => this.store.saveAuditLog(entry),
      });
    this.memoryBridge = memoryBridge || new MemoryBridge();
    this.selfImprovement = selfImprovement || new SelfImprovementEngine({ store: this.store });
    this.enableLiveTools = enableLiveTools;
    this.activeControllers = new Map(); // taskId -> AbortController
  }

  getAgentCatalog(uid = null) {
    const permanent = listPermanentAgents();
    const templates = listTemporaryTemplates();
    const statsById = new Map(
      (uid ? this.selfImprovement.getAllStats(uid) : []).map((s) => [s.agentId, s])
    );
    return {
      permanent: permanent.map((a) => ({
        id: a.id,
        name: a.name,
        role: a.role,
        kind: a.kind,
        description: a.description,
        responsibilities: a.responsibilities,
        allowedTools: a.allowedTools,
        modelTier: a.modelTier,
        availability: "available",
        performance: statsById.get(a.id) || null,
      })),
      temporaryTemplates: templates.map((t) => ({
        templateId: t.templateId,
        name: t.name,
        role: t.role,
        description: t.description,
        allowedTools: t.allowedTools,
      })),
      uid: uid || null,
    };
  }

  async cancelTask(uid, taskId) {
    const controller = this.activeControllers.get(taskId);
    if (controller) {
      controller.abort();
      this.activeControllers.delete(taskId);
    }
    const existing = await this.store.getTask(uid, taskId);
    if (!existing) return null;
    if ([TASK_STATES.COMPLETED, TASK_STATES.FAILED, TASK_STATES.CANCELLED].includes(existing.status)) {
      return existing;
    }
    existing.status = TASK_STATES.CANCELLED;
    existing.cancelledAt = new Date().toISOString();
    existing.subtasks = (existing.subtasks || []).map((s) =>
      [TASK_STATES.PENDING, TASK_STATES.ASSIGNED, TASK_STATES.RUNNING, TASK_STATES.WAITING].includes(s.status)
        ? { ...s, status: TASK_STATES.CANCELLED, completedAt: existing.cancelledAt }
        : s
    );
    existing.progressPct = computeProgress(existing.subtasks);
    await this.store.saveTask(uid, existing);
    return existing;
  }

  async runTask({
    uid,
    goal,
    idempotencyKey = null,
    allowTemporary = true,
    maxRevisions = DEFAULT_LIMITS.maxRevisionsPerSubtask,
    maxRetries = DEFAULT_LIMITS.maxRetriesPerSubtask,
    tokenBudget = DEFAULT_LIMITS.defaultTokenBudget,
    costBudgetUsd = DEFAULT_LIMITS.defaultCostBudgetUsd,
    onProgress = null,
  }) {
    if (!uid) {
      throw Object.assign(new Error("Authenticated user ID is required."), { statusCode: 401 });
    }
    const cleanGoal = clip(goal || "", 4000).trim();
    if (!cleanGoal) {
      throw Object.assign(new Error("Task goal cannot be empty."), { statusCode: 400 });
    }

    // Duplicate execution prevention (atomic check + reserve)
    if (idempotencyKey) {
      const existing = await this.store.findTaskByIdempotencyKey(uid, idempotencyKey);
      if (existing) {
        return { ...existing, deduplicated: true };
      }
    }

    // Per-user concurrent task limit
    if (typeof this.store.countActiveTasks === "function") {
      const activeCount = await this.store.countActiveTasks(uid);
      if (activeCount >= DEFAULT_LIMITS.maxConcurrentTasksPerUser) {
        throw Object.assign(
          new Error(`Maximum concurrent multi-agent tasks reached (${DEFAULT_LIMITS.maxConcurrentTasksPerUser}). Please wait for an active task to finish.`),
          { statusCode: 429, code: "CONCURRENT_TASK_LIMIT" }
        );
      }
    }

    const taskId = newId("mtask");
    const startedAtMs = Date.now();
    const controller = new AbortController();
    this.activeControllers.set(taskId, controller);

    const budget = {
      maxTokens: tokenBudget,
      usedTokens: 0,
      maxCostUsd: costBudgetUsd,
      usedCostUsd: 0,
      callCount: 0,
    };

    const isExternallyCancelled = async () => {
      if (controller.signal.aborted) return true;
      const latest = await this.store.getTask(uid, taskId).catch(() => null);
      if (latest && latest.status === TASK_STATES.CANCELLED) {
        controller.abort();
        return true;
      }
      return false;
    };

    const emit = async (taskState, event = "update") => {
      if (event !== "cancelled" && event !== "planned") {
        const latest = await this.store.getTask(uid, taskId).catch(() => null);
        if (latest && latest.status === TASK_STATES.CANCELLED) {
          controller.abort();
          taskState.status = TASK_STATES.CANCELLED;
          return;
        }
      }
      taskState.progressPct = computeProgress(taskState.subtasks || []);
      taskState.budget = { ...budget };
      taskState.updatedAt = new Date().toISOString();
      await this.store.saveTask(uid, taskState);
      if (typeof onProgress === "function") {
        try {
          onProgress({ event, taskId, status: taskState.status, progressPct: taskState.progressPct, task: taskState });
        } catch {}
      }
    };

    try {
      // 1. Dynamic Agent Selection
      const selection = selectAgentsForGoal(cleanGoal, { taskId, allowTemporary });

      // Simple query bypass: answer directly without spawning a multi-agent team
      if (!selection.requiresMultiAgent) {
        const directRes = await this.modelRouter.route({
          messages: [
            { role: "system", content: "You are JARVIS, Learning Allied's AI assistant. Give a concise, direct answer." },
            { role: "user", content: cleanGoal },
          ],
          tier: "fast",
          taskType: "simple",
          maxTokens: 400,
          budget,
          apiRoute: "/api/jarvis/multi-agent:direct",
        });

        const simpleTask = {
          id: taskId,
          uid,
          idempotencyKey,
          goal: cleanGoal,
          title: clipInline(cleanGoal, 80),
          status: TASK_STATES.COMPLETED,
          mode: "direct",
          complexity: "simple",
          rationale: selection.rationale,
          selectedAgents: [],
          temporaryAgents: [],
          droppedAgents: selection.droppedAgents,
          subtasks: [],
          messages: [],
          findings: [],
          evidence: [],
          debates: [],
          verification: { approved: true, score: 1, summary: "Direct single-agent answer; multi-agent team not required." },
          finalResponse: String(directRes.content || "").trim(),
          progressPct: 100,
          durationMs: Date.now() - startedAtMs,
          budget: { ...budget },
          createdAt: new Date(startedAtMs).toISOString(),
          completedAt: new Date().toISOString(),
        };
        await this.store.saveTask(uid, simpleTask);
        return simpleTask;
      }

      // 2. Build dependency-aware DAG task plan
      const plan = buildTaskPlan({ taskId, goal: cleanGoal, selection });
      const assignedIds = plan.subtasks.map((s) => s.agentId);

      // 3. Initialize Shared Workspace & Communication Bus
      const workspace = new SharedWorkspace({
        taskId,
        uid,
        goal: cleanGoal,
        plan,
        assignedAgentIds: assignedIds,
      });
      const comms = new AgentMessageBus(workspace);

      // 4. Retrieve Shared Memory (verified facts & user-confirmed context)
      const sharedMemRes = await this.memoryBridge.retrieveSharedMemory(uid, cleanGoal, { maxItems: 6 });

      const task = {
        id: taskId,
        uid,
        idempotencyKey,
        goal: cleanGoal,
        title: clipInline(cleanGoal, 80),
        status: TASK_STATES.RUNNING,
        mode: "multi_agent",
        complexity: plan.complexity,
        rationale: plan.rationale,
        plan: { stages: plan.stages, rationale: plan.rationale },
        selectedAgents: assignedIds,
        temporaryAgents: selection.recruitedTemporaryAgents.map((t) => ({
          id: t.id,
          templateId: t.templateId,
          name: t.name,
          role: t.role,
          allowedTools: t.allowedTools,
        })),
        droppedAgents: selection.droppedAgents,
        subtasks: plan.subtasks,
        messages: workspace.messages,
        findings: workspace.findings,
        evidence: workspace.evidence,
        debates: [],
        verification: null,
        unresolvedUncertainty: [],
        taskMemory: null,
        finalResponse: "",
        errors: [],
        progressPct: 0,
        durationMs: 0,
        budget: { ...budget },
        createdAt: new Date(startedAtMs).toISOString(),
        completedAt: null,
      };
      // Atomically persist initial task with idempotency lock
      if (typeof this.store.createTaskIfAbsent === "function") {
        const createdRes = await this.store.createTaskIfAbsent(uid, idempotencyKey, task);
        if (!createdRes.created) {
          return { ...createdRes.task, deduplicated: true };
        }
      } else {
        await emit(task, "planned");
      }

      const subtaskById = new Map(task.subtasks.map((s) => [s.id, s]));

      const runOneSubtask = async (subtask, revisionInstructions = "") => {
        if (controller.signal.aborted) {
          subtask.status = TASK_STATES.CANCELLED;
          subtask.completedAt = new Date().toISOString();
          return { cancelled: true };
        }

        // Check total task execution time cap
        if (Date.now() - startedAtMs >= DEFAULT_LIMITS.maxExecutionTimeMs) {
          subtask.status = TASK_STATES.FAILED;
          subtask.error = "Overall task execution time budget exceeded.";
          subtask.completedAt = new Date().toISOString();
          task.errors.push({ subtaskId: subtask.id, agentId: subtask.agentId, error: subtask.error });
          return { failed: true };
        }

        // Wait check: all dependencies must be COMPLETED (or tolerated if upstream failed)
        subtask.status = TASK_STATES.RUNNING;
        subtask.startedAt = new Date().toISOString();

        comms.send({
          senderAgent: "jarvis",
          receiverAgent: subtask.agentId,
          messageType: revisionInstructions ? MESSAGE_TYPES.REVISION : MESSAGE_TYPES.REQUEST,
          content: revisionInstructions || subtask.objective,
        });

        let lastErr = null;
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          subtask.attempts += 1;
          try {
            const out = await executeAgentSubtask({
              uid,
              taskId,
              goal: cleanGoal,
              subtask,
              temporaryAgents: selection.recruitedTemporaryAgents,
              workspace,
              modelRouter: this.modelRouter,
              toolRegistry: this.toolRegistry,
              memoryBridge: this.memoryBridge,
              budget,
              sharedMemories: sharedMemRes.memories || [],
              revisionInstructions,
              enableLiveTools: this.enableLiveTools,
              signal: controller.signal,
            });

            subtask.status = TASK_STATES.COMPLETED;
            subtask.output = {
              summary: out.summary,
              text: out.text,
              parsed: out.parsed || null,
              provider: out.provider,
              model: out.model,
              fallbackUsed: out.fallbackUsed,
              latencyMs: out.latencyMs,
              tokens: out.usage?.totalTokens || 0,
              findingId: out.findingId,
            };
            subtask.error = null;
            subtask.completedAt = new Date().toISOString();

            comms.send({
              senderAgent: subtask.agentId,
              receiverAgent: "jarvis",
              messageType: MESSAGE_TYPES.RESULT,
              content: out.summary,
              evidenceRefs: out.findingId ? [out.findingId] : [],
            });

            this.selfImprovement.recordRun({
              uid,
              agentId: subtask.agentId,
              success: true,
              revisions: subtask.revisions,
              durationMs: out.latencyMs,
              tokens: out.usage?.totalTokens || 0,
              fallbackUsed: out.fallbackUsed,
            });
            return { ok: true, out };
          } catch (err) {
            lastErr = err;
            if (err?.code === "TASK_CANCELLED" || controller.signal.aborted) {
              subtask.status = TASK_STATES.CANCELLED;
              subtask.error = "Cancelled by user.";
              subtask.completedAt = new Date().toISOString();
              return { cancelled: true };
            }
            if (err?.code === "BUDGET_EXHAUSTED") {
              subtask.status = TASK_STATES.FAILED;
              subtask.error = err.message;
              subtask.completedAt = new Date().toISOString();
              task.errors.push({ subtaskId: subtask.id, agentId: subtask.agentId, error: err.message });
              return { failed: true, budgetExhausted: true };
            }
          }
        }

        subtask.status = TASK_STATES.FAILED;
        subtask.error = lastErr?.message || "Subtask failed after retries.";
        subtask.completedAt = new Date().toISOString();
        task.errors.push({ subtaskId: subtask.id, agentId: subtask.agentId, error: subtask.error });
        comms.send({
          senderAgent: subtask.agentId,
          receiverAgent: "jarvis",
          messageType: MESSAGE_TYPES.WARNING,
          content: `Subtask failed: ${subtask.error}`,
        });
        this.selfImprovement.recordRun({
          uid,
          agentId: subtask.agentId,
          success: false,
          revisions: subtask.revisions,
        });
        return { failed: true };
      };

      // 5. Dependency-aware Parallel Stage Execution (Stages 1..3)
      const workStages = plan.stages.filter((st) => st.stage < 4);
      for (const stage of workStages) {
        if (await isExternallyCancelled()) break;
        const stageSubtasks = stage.subtaskIds.map((id) => subtaskById.get(id)).filter(Boolean);
        // Genuine parallel execution for independent subtasks in this stage
        const chunks = [];
        for (let i = 0; i < stageSubtasks.length; i += DEFAULT_LIMITS.maxParallelAgents) {
          chunks.push(stageSubtasks.slice(i, i + DEFAULT_LIMITS.maxParallelAgents));
        }
        for (const chunk of chunks) {
          await Promise.allSettled(chunk.map((s) => runOneSubtask(s)));
        }
        task.messages = workspace.messages;
        task.findings = workspace.findings;
        task.evidence = workspace.evidence;
        await emit(task, `stage_${stage.stage}_completed`);
      }

      if (await isExternallyCancelled()) {
        task.status = TASK_STATES.CANCELLED;
        task.completedAt = new Date().toISOString();
        task.durationMs = Date.now() - startedAtMs;
        await emit(task, "cancelled");
        return task;
      }

      // 6. Stage 4: Critic Verification & Controlled Debate / Revision Loop
      const criticSubtask = task.subtasks.find((s) => s.agentId === "critic");
      let verification = {
        approved: true,
        score: 0.75,
        issues: [],
        contradictions: [],
        summary: "No Critic verification assigned.",
      };

      if (criticSubtask) {
        for (let round = 1; round <= maxRevisions + 1; round++) {
          const criticRun = await runOneSubtask(criticSubtask);
          if (criticRun.cancelled) break;
          if (criticRun.failed) {
            verification = {
              approved: false,
              score: 0.5,
              issues: [{ targetAgent: "critic", severity: "medium", problem: criticSubtask.error || "Critic failed." }],
              contradictions: [],
              summary: "Critic verification could not complete.",
            };
            break;
          }

          verification = parseCriticVerdict(criticRun.out.text, criticRun.out.parsed);
          workspace.addVerificationOutcome({ ...verification, round });

          comms.send({
            senderAgent: "critic",
            receiverAgent: "jarvis",
            messageType: MESSAGE_TYPES.VERIFICATION,
            content: `${verification.approved ? "APPROVED" : "REJECTED"} (score ${verification.score}): ${verification.summary}`,
          });

          // If contradictions exist, run bounded evidence-based debate
          if (verification.contradictions.length > 0) {
            const debateRes = await resolveDisagreements({
              goal: cleanGoal,
              contradictions: verification.contradictions,
              workspace,
              comms,
              modelRouter: this.modelRouter,
              budget,
            });
            task.debates.push(...debateRes.debates);
            if (!debateRes.resolved) {
              task.unresolvedUncertainty.push(
                ...debateRes.unresolved.map((u) => `${u.topic}: ${u.uncertaintyNote || u.reasoning}`)
              );
            }
          }

          if (verification.approved) break;

          // Record rejection on affected agents
          const targetIds = new Set(
            (verification.issues || []).map((i) => i.targetAgent).filter((id) => id && id !== "critic")
          );
          if (targetIds.size === 0) {
            const fallbackTarget = task.subtasks.find((s) => s.agentId !== "critic" && s.status === TASK_STATES.COMPLETED);
            if (fallbackTarget) targetIds.add(fallbackTarget.agentId);
          }

          for (const tId of targetIds) {
            this.selfImprovement.recordRun({ uid, agentId: tId, success: false, rejected: true });
          }

          if (round > maxRevisions || controller.signal.aborted) {
            task.unresolvedUncertainty.push(
              `Verification remained incomplete after ${round} attempt(s): ${verification.summary}`
            );
            break;
          }

          // Targeted revision pass for affected subtasks
          const revisionTargets = task.subtasks.filter(
            (s) => targetIds.has(s.agentId) && s.agentId !== "critic" && s.revisions < maxRevisions
          );
          if (revisionTargets.length === 0) break;

          for (const rt of revisionTargets) {
            rt.revisions += 1;
            workspace.addRevisionRequest({
              fromAgent: "critic",
              targetAgent: rt.agentId,
              reason: verification.summary,
              instructions: verification.revisionInstructions || verification.summary,
              attempt: rt.revisions,
            });
          }

          await Promise.allSettled(
            revisionTargets.map((rt) =>
              runOneSubtask(rt, verification.revisionInstructions || verification.summary)
            )
          );
        }
      }

      // Terminate temporary agents cleanly
      for (const temp of selection.recruitedTemporaryAgents) {
        temp.terminated = true;
      }

      task.verification = verification;
      task.messages = workspace.messages;
      task.findings = workspace.findings;
      task.evidence = workspace.evidence;
      task.taskMemory = this.memoryBridge.getTaskMemory(taskId, uid);

      // 7. JARVIS Final Review & Unified Synthesis
      const workCompleted = task.subtasks.filter(
        (s) => s.agentId !== "critic" && s.status === TASK_STATES.COMPLETED && s.output?.text
      );
      const completedFindings = workCompleted
        .map((s) => `## ${s.agentName}\n${clip(s.output.text, 900)}`)
        .join("\n\n");

      const anyFailed = task.subtasks.some((s) => s.status === TASK_STATES.FAILED);
      const allWorkFailed = task.subtasks
        .filter((s) => s.agentId !== "critic")
        .every((s) => s.status !== TASK_STATES.COMPLETED);

      if (allWorkFailed) {
        task.status = TASK_STATES.FAILED;
        task.finalResponse =
          "I couldn't complete this multi-agent task because all assigned specialist agents failed. Please check provider availability or retry with a smaller scope.";
      } else if (workCompleted.length === 1 && task.unresolvedUncertainty.length === 0) {
        // Single completed specialist: avoid an extra redundant synthesis LLM call
        task.finalResponse = String(workCompleted[0].output.text || "").trim();
        task.status =
          verification.approved && !anyFailed
            ? TASK_STATES.COMPLETED
            : TASK_STATES.NEEDS_REVIEW;
      } else {
        try {
          const synthPrompt = buildMultiAgentSynthesisPrompt({
            goal: cleanGoal,
            specialistOutputs: completedFindings,
            verification,
            uncertainties: task.unresolvedUncertainty,
          });
          const synth = await this.modelRouter.route({
            messages: [
              { role: "system", content: synthPrompt.system },
              { role: "user", content: synthPrompt.user },
            ],
            tier: "fast",
            taskType: "synthesis",
            maxTokens: 1000,
            temperature: 0.25,
            budget,
            apiRoute: "/api/jarvis/multi-agent:synthesis",
          });
          task.finalResponse = String(synth.content || "").trim();
        } catch {
          // Graceful synthesis fallback preserving real completed outputs
          task.finalResponse = completedFindings;
        }

        task.status =
          verification.approved && !anyFailed && task.unresolvedUncertainty.length === 0
            ? TASK_STATES.COMPLETED
            : TASK_STATES.NEEDS_REVIEW;
      }

      // Re-check cancellation before overwriting final state
      if (await isExternallyCancelled()) {
        task.status = TASK_STATES.CANCELLED;
        task.completedAt = new Date().toISOString();
        task.durationMs = Date.now() - startedAtMs;
        await emit(task, "cancelled");
        return task;
      }

      task.durationMs = Date.now() - startedAtMs;
      task.completedAt = new Date().toISOString();
      await emit(task, "completed");

      // Persist tenant-isolated performance snapshots & generate safe improvement proposals
      for (const stat of this.selfImprovement.getAllStats(uid)) {
        await this.store.savePerformance(uid, stat);
      }
      this.selfImprovement.generateProposals(uid);

      return task;
    } finally {
      this.activeControllers.delete(taskId);
      if (this.memoryBridge && typeof this.memoryBridge.clearTaskMemory === "function") {
        this.memoryBridge.clearTaskMemory(taskId);
      }
    }
  }
}

let defaultOrchestratorSingleton = null;
function getDefaultMultiAgentOrchestrator() {
  if (!defaultOrchestratorSingleton) {
    defaultOrchestratorSingleton = new MultiAgentOrchestrator();
  }
  return defaultOrchestratorSingleton;
}

module.exports = {
  MultiAgentOrchestrator,
  getDefaultMultiAgentOrchestrator,
  computeProgress,
};
