import { NextRequest, NextResponse } from "next/server";

const { firestore, userRoot, serverTs } = require("../../../../server/workspace/common");
const intelligence = require("../../../../server/jarvis/intelligence");
const { generateBriefing, getBriefingPreferences } = require("../../../../server/jarvis/briefing");
const { listWatches, runWatchCheck } = require("../../../../server/jarvis/watchtower");
const { listRadarTopics, refreshRadarTopic } = require("../../../../server/jarvis/research-radar");
const { emitDomainEvent, drainPendingEvents } = require("../../../../server/jarvis/events");
const { getDueContextualReminders } = require("../../../../server/jarvis/reminders");
const { getTurboConfig, runTurboPlanningCycle } = require("../../../../server/jarvis/turbo");

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const BATCH_SIZE = 25;
const TIME_BUDGET_MS = 45_000;

export async function GET(req: NextRequest) {
  const cronSecret = String(process.env.CRON_SECRET || "").trim();
  const auth = req.headers.get("authorization") || "";
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  try {
    const db = firestore();
    const cursorRef = db.collection("system_state").doc("jarvis_cron_cursor");
    const cursorSnap = await cursorRef.get().catch(() => null);
    const lastUserId = cursorSnap?.exists ? String(cursorSnap.data()?.lastUserId || "") : "";

    let usersQuery = db.collection("users").orderBy("__name__").limit(BATCH_SIZE);
    if (lastUserId) {
      usersQuery = usersQuery.startAfter(lastUserId);
    }
    let usersSnap = await usersQuery.get();
    let wrappedAround = false;
    if (usersSnap.empty && lastUserId) {
      usersSnap = await db.collection("users").orderBy("__name__").limit(BATCH_SIZE).get();
      wrappedAround = true;
    }

    let scanned = 0;
    let watchesChecked = 0;
    let radarRefreshed = 0;
    let briefingsGenerated = 0;
    let eventsProcessed = 0;
    let dueRemindersCount = 0;
    let turboCyclesRun = 0;
    let errorsCount = 0;
    let nextCursor = "";
    const nowMs = Date.now();

    for (const userDoc of usersSnap.docs) {
      if (Date.now() - startedAt >= TIME_BUDGET_MS) break;
      const uid = userDoc.id;
      nextCursor = uid;
      try {
        const [predictions, watcher, briefingPrefs, watchesRes, radarRes] = await Promise.all([
          intelligence.generatePredictiveInsights(uid),
          intelligence.getProjectWatcherReport(uid),
          getBriefingPreferences(uid),
          listWatches(uid, { activeOnly: true, limit: 5 }),
          listRadarTopics(uid, { limit: 5 }),
        ]);

        // Emit idempotent inactivity events for stalled projects (deterministic, zero LLM cost)
        for (const stalled of (watcher.stalled || []).slice(0, 3)) {
          await emitDomainEvent(uid, {
            eventType: "project_inactive",
            entityType: stalled.type || "plan",
            entityId: stalled.id,
            discriminator: new Date(nowMs).toISOString().slice(0, 10),
            payload: { title: stalled.title, daysSinceUpdate: stalled.daysSinceUpdate },
          }).catch(() => {});
        }

        // Drain pending events with retry/backoff
        const drainStats = await drainPendingEvents(uid, { limit: 10, timeBudgetMs: 4000, nowMs });
        eventsProcessed += drainStats.processed || 0;

        // Evaluate contextual due reminders (quiet-hours aware)
        const dueRes = await getDueContextualReminders(uid, { nowMs, maxItems: 3 });
        dueRemindersCount += (dueRes.reminders || []).length;

        if (briefingPrefs.enabled && briefingPrefs.frequency !== "off") {
          await generateBriefing(uid, { period: briefingPrefs.frequency === "weekly" ? "weekly" : "daily" }).catch(
            () => {}
          );
          briefingsGenerated += 1;
        }

        for (const w of watchesRes.watches || []) {
          const lastMs = w.lastCheckedAt ? Date.parse(w.lastCheckedAt) : 0;
          const freqMs = (Number(w.frequencyHours) || 24) * 3600_000;
          if (!lastMs || nowMs - lastMs >= freqMs) {
            await runWatchCheck(uid, w.id).catch(() => {});
            watchesChecked += 1;
          }
        }

        for (const t of radarRes.topics || []) {
          if (t.isStale) {
            await refreshRadarTopic(uid, t.id).catch(() => {});
            radarRefreshed += 1;
          }
        }

        // Autonomous Jarvis Turbo Mode: ONLY runs for users who explicitly enabled it
        const turboConfig = await getTurboConfig(uid).catch(() => ({ status: "inactive" }));
        if (turboConfig.status === "active") {
          const turboRes = await runTurboPlanningCycle(uid, {
            trigger: "daily_cron",
            timeZone: turboConfig.timeZone,
          }).catch(() => ({ skipped: true }));
          if (turboRes && !turboRes.skipped && turboRes.ok !== false) {
            turboCyclesRun += 1;
          }
        }

        await userRoot(uid)
          .collection("jarvisIntelligenceState")
          .doc("latest")
          .set(
            {
              uid,
              suggestionsCount: predictions.suggestions.length,
              delayedCount: watcher.delayedCount,
              stalledCount: watcher.stalledCount,
              dueRemindersCount: (dueRes.reminders || []).length,
              scannedAt: serverTs(),
            },
            { merge: true }
          );
        scanned += 1;
      } catch (userErr: any) {
        errorsCount += 1;
        console.error(`[cron/jarvis-intelligence] failed for user=${uid}:`, userErr?.message || userErr);
      }
    }

    await cursorRef.set(
      {
        lastUserId: usersSnap.docs.length < BATCH_SIZE ? "" : nextCursor,
        wrappedAround,
        lastRunAt: serverTs(),
        lastScanned: scanned,
        lastErrors: errorsCount,
      },
      { merge: true }
    );

    return NextResponse.json({
      ok: true,
      scanned,
      eventsProcessed,
      dueRemindersCount,
      briefingsGenerated,
      watchesChecked,
      radarRefreshed,
      turboCyclesRun,
      errorsCount,
      elapsedMs: Date.now() - startedAt,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Cron scan failed" }, { status: 500 });
  }
}
