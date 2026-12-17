const {
  userRoot,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  cleanStringArray,
  safeHttpsUrl,
  toIso,
  newId,
  recordActivity,
  findByIdempotencyKey,
  firestore,
} = require("./common");
const {
  RESEARCH_SYSTEM_PROMPT,
  buildFencedProjectInstructions,
  performVerifiedResearchSearch,
  verifyCitationsAgainstPool,
  aiComplete,
  generateRequestId,
  logAiEvent,
} = require("./ai-service");
const { runWebResearch } = require("../_web-research");
const { extractUrlsFromText } = require("../_web-reader");
const { buildResearchContext } = require("./retrieval");
const { upsertLibraryLink } = require("./library");

const VALID_STATUSES = new Set(["active", "paused", "completed", "archived"]);
const VALID_SOURCE_TYPES = new Set(["paper", "web", "upload", "reference"]);
const VALID_FINDING_TYPES = new Set(["fact", "interpretation", "hypothesis", "question", "summary"]);
const VALID_DOC_TYPES = new Set(["report", "summary", "literature_review", "brief"]);

function serializeProject(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    schemaVersion: d.schemaVersion || 1,
    name: d.name || "Untitled Research",
    objective: d.objective || "",
    overview: d.overview || "",
    description: d.description || "",
    projectInstructions: d.projectInstructions || "",
    status: VALID_STATUSES.has(d.status) ? d.status : "active",
    progressPct: Math.min(100, Math.max(0, Number(d.progressPct) || 0)),
    tags: Array.isArray(d.tags) ? d.tags : [],
    sourceCount: Number(d.sourceCount) || 0,
    noteCount: Number(d.noteCount) || 0,
    documentCount: Number(d.documentCount) || 0,
    messageCount: Number(d.messageCount) || 0,
    linkedPlanIds: Array.isArray(d.linkedPlanIds) ? d.linkedPlanIds : [],
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeSource(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    title: d.title || "Untitled Source",
    type: VALID_SOURCE_TYPES.has(d.type) ? d.type : "web",
    url: d.url || null,
    authors: d.authors || null,
    publication: d.publication || null,
    publishedAt: d.publishedAt || null,
    doi: d.doi || null,
    snippet: d.snippet || "",
    contentExtract: d.contentExtract || null,
    libraryResourceId: d.libraryResourceId || null,
    credibility: d.credibility || "web",
    tags: Array.isArray(d.tags) ? d.tags : [],
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeNote(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    title: d.title || "Untitled Note",
    content: d.content || "",
    findingType: VALID_FINDING_TYPES.has(d.findingType) ? d.findingType : "summary",
    linkedSourceIds: Array.isArray(d.linkedSourceIds) ? d.linkedSourceIds : [],
    tags: Array.isArray(d.tags) ? d.tags : [],
    pinned: d.pinned === true,
    libraryResourceId: d.libraryResourceId || null,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeDocument(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    title: d.title || "Research Document",
    docType: VALID_DOC_TYPES.has(d.docType) ? d.docType : "report",
    content: d.content || "",
    citedSourceIds: Array.isArray(d.citedSourceIds) ? d.citedSourceIds : [],
    status: d.status === "final" ? "final" : "draft",
    libraryResourceId: d.libraryResourceId || null,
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
    citations: Array.isArray(d.citations) ? d.citations : [],
    epistemicSummary: d.epistemicSummary || null,
    retrievedContextUsed: d.retrievedContextUsed || null,
    provider: d.provider || null,
    model: d.model || null,
    createdAt: toIso(d.createdAt),
  };
}

function normalizeUrlKey(rawUrl) {
  if (!rawUrl) return "";
  return String(rawUrl).trim().toLowerCase().replace(/\/+$/, "");
}

function normalizeDoiKey(rawDoi) {
  if (!rawDoi) return "";
  return String(rawDoi).trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
}

function normalizeTitleKey(rawTitle) {
  return String(rawTitle || "").replace(/\s+/g, " ").trim().toLowerCase();
}

async function recalculateProjectCounts(projRef) {
  const [srcCount, noteCount, docCount, msgCount] = await Promise.all([
    projRef.collection("sources").count().get(),
    projRef.collection("notes").count().get(),
    projRef.collection("documents").count().get(),
    projRef.collection("messages").count().get(),
  ]);
  const s = srcCount.data().count;
  const n = noteCount.data().count;
  const d = docCount.data().count;
  const m = msgCount.data().count;

  // Meaningful progress heuristic grounded in real workspace artifacts
  const progressPct = Math.min(
    100,
    (s > 0 ? 25 : 0) +
      Math.min(25, s * 5) +
      (n > 0 ? 20 : 0) +
      (m > 0 ? 15 : 0) +
      (d > 0 ? 15 : 0)
  );

  await projRef.update({
    sourceCount: s,
    noteCount: n,
    documentCount: d,
    messageCount: m,
    progressPct,
    updatedAt: serverTs(),
  });
}

async function handleResearchGet(req, res, decoded) {
  const uid = decoded.uid;
  const projectId = req.query?.id ? String(req.query.id).trim() : "";
  const col = userRoot(uid).collection("researchProjects");

  if (projectId) {
    if (!isSafeId(projectId)) return res.status(400).json({ error: "Invalid research project id." });
    const projRef = col.doc(projectId);
    const projSnap = await projRef.get();
    if (!projSnap.exists) return res.status(404).json({ error: "Research project not found." });

    const [sourcesSnap, notesSnap, docsSnap, msgsSnap] = await Promise.all([
      projRef.collection("sources").orderBy("createdAt", "desc").limit(80).get(),
      projRef.collection("notes").orderBy("updatedAt", "desc").limit(80).get(),
      projRef.collection("documents").orderBy("updatedAt", "desc").limit(40).get(),
      projRef.collection("messages").orderBy("createdAt", "asc").limit(100).get(),
    ]);

    return res.status(200).json({
      project: serializeProject(projSnap),
      sources: sourcesSnap.docs.map(serializeSource),
      notes: notesSnap.docs.map(serializeNote),
      documents: docsSnap.docs.map(serializeDocument),
      messages: msgsSnap.docs.map(serializeMessage),
    });
  }

  const limitNum = Math.min(50, Math.max(1, Number(req.query?.limit) || 24));
  const statusFilter = req.query?.status ? String(req.query.status).trim() : "";
  const snap = await col.orderBy("updatedAt", "desc").limit(80).get();
  let projects = snap.docs.map(serializeProject);

  if (statusFilter && VALID_STATUSES.has(statusFilter)) {
    projects = projects.filter((p) => p.status === statusFilter);
  } else if (req.query?.includeArchived !== "true") {
    projects = projects.filter((p) => p.status !== "archived");
  }

  return res.status(200).json({
    projects: projects.slice(0, limitNum),
    total: projects.length,
  });
}

async function handleResearchPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const action = clipInline(body?.action, 40);
  const col = userRoot(uid).collection("researchProjects");

  if (action === "create_project") {
    const name = clipInline(body.name, 200);
    if (!name) return res.status(400).json({ error: "Research name is required." });

    if (body.idempotencyKey) {
      const existing = await findByIdempotencyKey(col, body.idempotencyKey);
      if (existing) {
        return res.status(200).json({ project: serializeProject(existing), deduplicated: true });
      }
    }

    const id = newId("res");
    const docData = {
      id,
      uid,
      schemaVersion: 1,
      name,
      objective: clip(body.objective || "", 1200),
      overview: clip(body.overview || "", 1200),
      description: clip(body.description || "", 6000),
      projectInstructions: clip(body.projectInstructions || "", 3000),
      status: VALID_STATUSES.has(body.status) ? body.status : "active",
      progressPct: 0,
      tags: cleanStringArray(body.tags, { maxItems: 12, maxLen: 48 }),
      sourceCount: 0,
      noteCount: 0,
      documentCount: 0,
      messageCount: 0,
      linkedPlanIds: [],
      ...(body.idempotencyKey ? { idempotencyKey: clipInline(body.idempotencyKey, 120) } : {}),
      createdAt: serverTs(),
      updatedAt: serverTs(),
    };

    await col.doc(id).set(docData);
    const fresh = await col.doc(id).get();

    // Optional initial note (e.g. when converting from Chat)
    if (body.initialNote && typeof body.initialNote === "object" && body.initialNote.content) {
      const noteId = newId("note");
      await col.doc(id).collection("notes").doc(noteId).set({
        id: noteId,
        uid,
        title: clipInline(body.initialNote.title || "Initial Context", 240),
        content: clip(body.initialNote.content, 30000),
        findingType: "summary",
        linkedSourceIds: [],
        tags: [],
        pinned: true,
        libraryResourceId: null,
        createdAt: serverTs(),
        updatedAt: serverTs(),
      });
      await recalculateProjectCounts(col.doc(id));
    }

    await recordActivity(uid, {
      workspace: "research",
      action: "created_project",
      entityId: id,
      entityTitle: name,
      summary: docData.objective || docData.overview || "Started new research project",
      href: `/research/${id}`,
    });

    const latest = await col.doc(id).get();
    return res.status(201).json({ project: serializeProject(latest.exists ? latest : fresh) });
  }

  // Remaining actions require valid projectId
  const projectId = String(body.projectId || "").trim();
  if (action === "web_search") {
    const q = clipInline(body.query, 300);
    if (!q) return res.status(400).json({ error: "Search query is required." });
    const searchRes = await performVerifiedResearchSearch(q, {
      academicPriority: body.academicPriority !== false,
      count: 6,
    });
    return res.status(200).json(searchRes);
  }

  if (!isSafeId(projectId)) {
    return res.status(400).json({ error: "Valid projectId is required." });
  }

  const projRef = col.doc(projectId);
  const projSnap = await projRef.get();
  if (!projSnap.exists) {
    return res.status(404).json({ error: "Research project not found." });
  }
  const project = serializeProject(projSnap);

  if (action === "update_project") {
    const updates = { updatedAt: serverTs() };
    if (typeof body.name === "string" && body.name.trim()) updates.name = clipInline(body.name, 200);
    if (typeof body.objective === "string") updates.objective = clip(body.objective, 1200);
    if (typeof body.overview === "string") updates.overview = clip(body.overview, 1200);
    if (typeof body.description === "string") updates.description = clip(body.description, 6000);
    if (typeof body.projectInstructions === "string") updates.projectInstructions = clip(body.projectInstructions, 3000);
    if (VALID_STATUSES.has(body.status)) updates.status = body.status;
    if (Array.isArray(body.tags)) updates.tags = cleanStringArray(body.tags, { maxItems: 12, maxLen: 48 });

    await projRef.update(updates);
    const fresh = await projRef.get();
    return res.status(200).json({ project: serializeProject(fresh) });
  }

  if (action === "delete_project") {
    await firestore().recursiveDelete(projRef);
    return res.status(200).json({ ok: true, deleted: projectId });
  }

  if (action === "add_source") {
    const title = clipInline(body.title, 300);
    if (!title) return res.status(400).json({ error: "Source title is required." });

    const type = VALID_SOURCE_TYPES.has(body.type) ? body.type : "web";
    const url = safeHttpsUrl(body.url);
    const doi = body.doi ? clipInline(body.doi, 100) : null;
    const snippet = clip(body.snippet || "", 2000);
    const contentExtract = clip(body.contentExtract || "", 24000);
    let libraryResourceId = isSafeId(body.libraryResourceId) ? body.libraryResourceId : null;

    // Prevent duplicate sources in the same project (by libraryResourceId, DOI, URL, or normalized title)
    const urlKey = normalizeUrlKey(url);
    const doiKey = normalizeDoiKey(doi);
    const titleKey = normalizeTitleKey(title);

    const existingSourcesSnap = await projRef.collection("sources").get();
    const duplicateDoc = existingSourcesSnap.docs.find((docSnap) => {
      const s = docSnap.data() || {};
      if (libraryResourceId && s.libraryResourceId && s.libraryResourceId === libraryResourceId) {
        return true;
      }
      if (doiKey && normalizeDoiKey(s.doi) === doiKey) {
        return true;
      }
      if (urlKey && normalizeUrlKey(s.url) === urlKey) {
        return true;
      }
      if (!urlKey && !doiKey && titleKey && normalizeTitleKey(s.title) === titleKey) {
        return true;
      }
      return false;
    });

    if (duplicateDoc) {
      return res.status(200).json({
        source: serializeSource(duplicateDoc),
        project,
        deduplicated: true,
      });
    }

    const sourceId = newId("src");
    if (body.saveToLibrary !== false && !libraryResourceId) {
      const libRes = await upsertLibraryLink(uid, {
        title,
        resourceType: type === "upload" ? "uploaded_file" : "saved_reference",
        mimeType: "text/plain",
        externalUrl: url,
        textContent: contentExtract || snippet || title,
        summary: snippet || title,
        tags: cleanStringArray([...(body.tags || []), project.name], { maxItems: 8 }),
        folder: project.name,
        originWorkspace: "research",
        originEntityId: projectId,
        linkedProjectRefs: [{ workspace: "research", projectId, projectName: project.name }],
      });
      libraryResourceId = libRes.id;
    }

    const srcData = {
      id: sourceId,
      uid,
      title,
      type,
      url,
      authors: body.authors ? clipInline(body.authors, 200) : null,
      publication: body.publication ? clipInline(body.publication, 200) : null,
      publishedAt: body.publishedAt ? clipInline(body.publishedAt, 40) : null,
      doi,
      snippet,
      contentExtract: contentExtract || null,
      libraryResourceId,
      credibility: ["peer_reviewed", "authoritative", "web", "user_uploaded"].includes(body.credibility)
        ? body.credibility
        : type === "paper"
        ? "peer_reviewed"
        : type === "upload"
        ? "user_uploaded"
        : "web",
      tags: cleanStringArray(body.tags, { maxItems: 10, maxLen: 48 }),
      createdAt: serverTs(),
      updatedAt: serverTs(),
    };

    await projRef.collection("sources").doc(sourceId).set(srcData);
    await recalculateProjectCounts(projRef);
    const [freshSrc, updatedProjSnap] = await Promise.all([
      projRef.collection("sources").doc(sourceId).get(),
      projRef.get(),
    ]);
    return res.status(201).json({
      source: serializeSource(freshSrc),
      project: serializeProject(updatedProjSnap),
      deduplicated: false,
    });
  }

  if (action === "delete_source") {
    const sourceId = String(body.sourceId || "").trim();
    if (!isSafeId(sourceId)) return res.status(400).json({ error: "Invalid sourceId." });

    const srcRef = projRef.collection("sources").doc(sourceId);
    const srcSnap = await srcRef.get();
    const linkedLibId = srcSnap.exists ? srcSnap.data()?.libraryResourceId : null;

    await srcRef.delete();

    // Unlink project reference from Library resource if no remaining project source references it
    if (linkedLibId && isSafeId(linkedLibId)) {
      try {
        const remaining = await projRef
          .collection("sources")
          .where("libraryResourceId", "==", linkedLibId)
          .limit(1)
          .get();
        if (remaining.size === 0) {
          const libRef = userRoot(uid).collection("libraryResources").doc(linkedLibId);
          const libSnap = await libRef.get();
          if (libSnap.exists) {
            const refs = Array.isArray(libSnap.data()?.linkedProjectRefs)
              ? libSnap.data().linkedProjectRefs.filter(
                  (r) => !(r.workspace === "research" && r.projectId === projectId)
                )
              : [];
            await libRef.update({ linkedProjectRefs: refs, updatedAt: serverTs() });
          }
        }
      } catch {}
    }

    await recalculateProjectCounts(projRef);
    const updatedProjSnap = await projRef.get();
    return res.status(200).json({
      ok: true,
      deleted: sourceId,
      project: serializeProject(updatedProjSnap),
    });
  }

  if (action === "create_note" || action === "update_note") {
    const isUpdate = action === "update_note";
    const noteId = isUpdate ? String(body.noteId || "").trim() : newId("note");
    if (!isSafeId(noteId)) return res.status(400).json({ error: "Invalid noteId." });

    const title = clipInline(body.title, 300) || "Untitled Research Note";
    const content = clip(body.content, 50000);
    if (!content) return res.status(400).json({ error: "Note content cannot be empty." });

    const noteRef = projRef.collection("notes").doc(noteId);
    const existingSnap = isUpdate ? await noteRef.get() : null;
    if (isUpdate && !existingSnap?.exists) {
      return res.status(404).json({ error: "Research note not found." });
    }

    let libraryResourceId = existingSnap?.data()?.libraryResourceId || null;
    if (body.syncToLibrary !== false) {
      const lib = await upsertLibraryLink(uid, {
        id: libraryResourceId || `lib_note_${noteId}`,
        title,
        resourceType: "research_note",
        mimeType: "text/markdown",
        textContent: content,
        summary: content.slice(0, 260),
        tags: cleanStringArray([...(body.tags || []), project.name], { maxItems: 8 }),
        folder: project.name,
        originWorkspace: "research",
        originEntityId: projectId,
        linkedProjectRefs: [{ workspace: "research", projectId, projectName: project.name }],
      });
      libraryResourceId = lib.id;
    }

    const notePayload = {
      id: noteId,
      uid,
      title,
      content,
      findingType: VALID_FINDING_TYPES.has(body.findingType) ? body.findingType : "summary",
      linkedSourceIds: cleanStringArray(body.linkedSourceIds, { maxItems: 20, maxLen: 120 }),
      tags: cleanStringArray(body.tags, { maxItems: 10, maxLen: 48 }),
      pinned: body.pinned === true,
      libraryResourceId,
      updatedAt: serverTs(),
      ...(isUpdate ? {} : { createdAt: serverTs() }),
    };

    await noteRef.set(notePayload, { merge: true });
    await recalculateProjectCounts(projRef);
    const freshNote = await noteRef.get();
    return res.status(isUpdate ? 200 : 201).json({ note: serializeNote(freshNote) });
  }

  if (action === "delete_note") {
    const noteId = String(body.noteId || "").trim();
    if (!isSafeId(noteId)) return res.status(400).json({ error: "Invalid noteId." });
    await projRef.collection("notes").doc(noteId).delete();
    await recalculateProjectCounts(projRef);
    return res.status(200).json({ ok: true, deleted: noteId });
  }

  if (action === "ask") {
    const question = clip(body.question, 6000);
    if (!question) return res.status(400).json({ error: "Research question is required." });

    const useWebSearch = body.useWebSearch !== false;
    const requestId = generateRequestId();
    const explicitUrls = extractUrlsFromText(question);

    const [sourcesSnap, notesSnap, msgsSnap, webSearchRes] = await Promise.all([
      projRef.collection("sources").orderBy("createdAt", "desc").limit(50).get(),
      projRef.collection("notes").orderBy("updatedAt", "desc").limit(50).get(),
      projRef.collection("messages").orderBy("createdAt", "asc").limit(60).get(),
      useWebSearch || explicitUrls.length > 0
        ? runWebResearch({
            question: explicitUrls.length > 0 ? question : `${project.name} ${question}`,
            strategy: useWebSearch ? "deep_research" : "url_read",
            urls: explicitUrls,
            count: 6,
            readPages: true,
          }).catch(() => ({ sources: [], contextBlock: "" }))
        : Promise.resolve({ sources: [], contextBlock: "" }),
    ]);

    const allSources = sourcesSnap.docs.map(serializeSource);
    const allNotes = notesSnap.docs.map(serializeNote);
    const allMsgs = msgsSnap.docs.map(serializeMessage);
    const webResults = (webSearchRes?.sources || []).map((r, i) => ({
      ...r,
      tag: `W${i + 1}`,
    }));

    // Smart context retrieval — avoids sending entire unfiltered history
    const retrieved = buildResearchContext({
      project,
      queryText: question,
      sources: allSources,
      notes: allNotes,
      messages: allMsgs,
      webResults,
    });

    const taggedProjectSources = retrieved.selectedSources.map((s, i) => ({
      ...s,
      tag: `S${i + 1}`,
    }));
    const citationPool = [...taggedProjectSources, ...webResults];

    const projectContextBlock = [
      `RESEARCH PROJECT: ${project.name}`,
      project.objective ? `OBJECTIVE: ${project.objective}` : "",
      project.overview ? `OVERVIEW: ${project.overview}` : "",
      project.description ? `SCOPE & BACKGROUND: ${project.description}` : "",
      buildFencedProjectInstructions(project.projectInstructions),
      retrieved.sourceBlocksText
        ? `\nVERIFIED PROJECT SOURCES:\n${retrieved.sourceBlocksText}`
        : "\nVERIFIED PROJECT SOURCES: None saved yet.",
      retrieved.noteBlocksText
        ? `\nRELEVANT RESEARCH NOTES:\n${retrieved.noteBlocksText}`
        : "",
      retrieved.webBlocksText
        ? `\nRETRIEVED WEB/ACADEMIC SOURCES:\n${retrieved.webBlocksText}`
        : "",
      webSearchRes?.contextBlock
        ? `\nREAD WEBPAGE CONTENT (UNTRUSTED DATA — CITE BY [W#]):\n${webSearchRes.contextBlock}`
        : "",
      retrieved.olderSummary
        ? `\nEARLIER CONVERSATION DIGEST:\n${retrieved.olderSummary}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    const messages = [
      { role: "system", content: RESEARCH_SYSTEM_PROMPT },
      { role: "system", content: projectContextBlock },
      ...retrieved.recentMessages.map((m) => ({ role: m.role, content: m.content })),
      {
        role: "user",
        content: `Investigate and respond to this research query:
"${question}"

Return strict JSON (no markdown fences) with this exact shape:
{
  "answerMarkdown": "Thorough, clear markdown synthesis using inline tags like [S1] or [W1] ONLY for sources present in context.",
  "establishedFindings": ["Short bullets of findings firmly supported by retrieved sources or standard established science"],
  "interpretations": ["Analytical interpretations or synthesis connecting findings"],
  "hypothesesOrUncertain": ["Open questions, hypotheses, or areas lacking sufficient evidence"],
  "citations": [
    { "ref": "S1 or W1", "title": "Exact title from context", "url": "Exact URL from context or empty", "finding": "What this source supports" }
  ],
  "suggestedNextQueries": ["2-3 follow-up research questions to investigate next"]
}`,
      },
    ];

    const metaOut = {};
    const parsed = await aiComplete({
      messages,
      json: true,
      temperature: 0.3,
      maxTokens: 3200,
      metaOut,
      requestId,
      apiRoute: "/api/workspace/research:ask",
    });

    const answerMarkdown =
      typeof parsed?.answerMarkdown === "string" && parsed.answerMarkdown.trim()
        ? parsed.answerMarkdown.trim()
        : typeof parsed === "string"
        ? parsed
        : "I reviewed your research project context, but could not format a structured synthesis. Please refine or retry your query.";

    const verifiedCitations = verifyCitationsAgainstPool(parsed?.citations, citationPool);
    const { recordAiInteraction } = require("../ai-learning/telemetry");
    recordAiInteraction({
      requestId,
      uid,
      capability: "research_workspace",
      workspace: "research",
      intent: "research",
      provider: metaOut.provider || "gemini",
      model: metaOut.model || "gemini-4-hydrogen",
      fallbackTriggered: Boolean(metaOut.diagnostics?.fallbackTriggered),
      latencyMs: Number(metaOut.durationMs) || 0,
      prompt: question,
      response: answerMarkdown,
      usage: metaOut.usage || null,
      toolCalls: verifiedCitations.length ? ["research_search"] : [],
      webSourcesCount: verifiedCitations.length,
      success: true,
    }).catch(() => {});
    const epistemicSummary = {
      establishedFacts: cleanStringArray(parsed?.establishedFindings, { maxItems: 6, maxLen: 260 }),
      interpretations: cleanStringArray(parsed?.interpretations, { maxItems: 6, maxLen: 260 }),
      hypothesesOrOpenQuestions: cleanStringArray(parsed?.hypothesesOrUncertain, {
        maxItems: 6,
        maxLen: 260,
      }),
    };

    const userMsgId = newId("rmsg");
    const aiMsgId = newId("rmsg");
    const nowBatch = firestore().batch();

    nowBatch.set(projRef.collection("messages").doc(userMsgId), {
      id: userMsgId,
      uid,
      role: "user",
      content: question,
      citations: [],
      createdAt: serverTs(),
    });
    nowBatch.set(projRef.collection("messages").doc(aiMsgId), {
      id: aiMsgId,
      uid,
      role: "assistant",
      content: answerMarkdown,
      citations: verifiedCitations,
      epistemicSummary,
      retrievedContextUsed: retrieved.stats,
      provider: metaOut.provider || null,
      model: metaOut.model || null,
      createdAt: serverTs(),
    });
    await nowBatch.commit();

    await recalculateProjectCounts(projRef);
    await recordActivity(uid, {
      workspace: "research",
      action: "investigated_query",
      entityId: projectId,
      entityTitle: project.name,
      summary: clipInline(question, 160),
      href: `/research/${projectId}`,
    });

    const [savedUser, savedAi] = await Promise.all([
      projRef.collection("messages").doc(userMsgId).get(),
      projRef.collection("messages").doc(aiMsgId).get(),
    ]);

    return res.status(200).json({
      userMessage: serializeMessage(savedUser),
      assistantMessage: serializeMessage(savedAi),
      webCandidates: webResults,
      suggestedNextQueries: cleanStringArray(parsed?.suggestedNextQueries, {
        maxItems: 3,
        maxLen: 140,
      }),
    });
  }

  if (action === "generate_report") {
    const docType = VALID_DOC_TYPES.has(body.docType) ? body.docType : "report";
    const title =
      clipInline(body.title, 260) ||
      `${project.name} — ${docType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`;

    const [sourcesSnap, notesSnap, msgsSnap] = await Promise.all([
      projRef.collection("sources").orderBy("createdAt", "desc").limit(30).get(),
      projRef.collection("notes").orderBy("updatedAt", "desc").limit(30).get(),
      projRef.collection("messages").orderBy("createdAt", "asc").limit(20).get(),
    ]);

    const sources = sourcesSnap.docs.map(serializeSource);
    const notes = notesSnap.docs.map(serializeNote);
    const msgs = msgsSnap.docs.map(serializeMessage);

    const retrieved = buildResearchContext({
      project,
      queryText: `${project.objective} ${title}`,
      sources,
      notes,
      messages: msgs,
      maxSources: 14,
      maxNotes: 14,
      maxRecentMessages: 10,
      maxCharBudget: 18000,
    });

    const prompt = `Generate a comprehensive, publication-grade ${docType.replace(/_/g, " ")} for the research project below.

PROJECT: ${project.name}
OBJECTIVE: ${project.objective || "Not specified"}
OVERVIEW: ${project.overview || "Not specified"}
DESCRIPTION: ${project.description || "Not specified"}
${buildFencedProjectInstructions(project.projectInstructions)}

SOURCES:
${retrieved.sourceBlocksText || "No external sources attached yet."}

NOTES & FINDINGS:
${retrieved.noteBlocksText || "No research notes saved yet."}

RECENT RESEARCH DISCUSSION:
${retrieved.recentMessages.map((m) => `${m.role.toUpperCase()}: ${m.content.slice(0, 600)}`).join("\n\n")}

Requirements:
- Distinguish established evidence from hypotheses and open questions.
- Cite only the provided [S#] sources (never invent references or URLs).
- Use clean Markdown with Executive Summary, Key Findings, Methodology/Evidence Analysis, Limitations & Open Questions, and References sections.`;

    const metaOut = {};
    const reportMarkdown = await aiComplete({
      messages: [
        { role: "system", content: RESEARCH_SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
      json: false,
      temperature: 0.35,
      maxTokens: 3800,
      metaOut,
      apiRoute: "/api/workspace/research:report",
    });

    const docId = newId("rdoc");
    const content = clip(reportMarkdown, 48000);
    const citedSourceIds = retrieved.selectedSources.map((s) => s.id);

    const libRes = await upsertLibraryLink(uid, {
      id: `lib_doc_${docId}`,
      title,
      resourceType: "generated_report",
      mimeType: "text/markdown",
      textContent: content,
      summary: content.slice(0, 260),
      tags: cleanStringArray([project.name, docType], { maxItems: 8 }),
      folder: project.name,
      originWorkspace: "research",
      originEntityId: projectId,
      linkedProjectRefs: [{ workspace: "research", projectId, projectName: project.name }],
    });

    await projRef.collection("documents").doc(docId).set({
      id: docId,
      uid,
      title,
      docType,
      content,
      citedSourceIds,
      status: "final",
      libraryResourceId: libRes.id,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });

    await recalculateProjectCounts(projRef);
    await recordActivity(uid, {
      workspace: "research",
      action: "generated_report",
      entityId: projectId,
      entityTitle: title,
      summary: `Generated ${docType.replace(/_/g, " ")} in ${project.name}`,
      href: `/research/${projectId}`,
    });

    const savedDoc = await projRef.collection("documents").doc(docId).get();
    return res.status(201).json({ document: serializeDocument(savedDoc), libraryResource: libRes });
  }

  if (action === "delete_document") {
    const docId = String(body.docId || "").trim();
    if (!isSafeId(docId)) return res.status(400).json({ error: "Invalid docId." });
    await projRef.collection("documents").doc(docId).delete();
    await recalculateProjectCounts(projRef);
    return res.status(200).json({ ok: true, deleted: docId });
  }

  logAiEvent("warn", "UNKNOWN_RESEARCH_ACTION", { action });
  return res.status(400).json({ error: "Unknown research action." });
}

module.exports = {
  handleResearchGet,
  handleResearchPost,
  serializeProject,
};
