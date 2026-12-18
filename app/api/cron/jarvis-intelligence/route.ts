import { NextRequest, NextResponse } from "next/server";

const { firestore, userRoot, serverTs } = require("../../../../server/workspace/common");
const intelligence = require("../../../../server/jarvis/intelligence");
const { generateBriefing, getBriefingPreferences } = require("../../../../server/jarvis/briefing");
const { listWatches, runWatchCheck } = require("../../../../server/jarvis/watchtower");
const { listRadarTopics, refreshRadarTopic } = require("../../../../server/jarvis/research-radar");

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const cronSecret = String(process.env.CRON_SECRET || "").trim();
  const auth = req.headers.get("authorization") || "";
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = firestore();
    const usersSnap = await db.collection("users").limit(25).get();
    let scanned = 0;
    let watchesChecked = 0;
    let radarRefreshed = 0;
    let briefingsGenerated = 0;
    const nowMs = Date.now();

    for (const userDoc of usersSnap.docs) {
      const uid = userDoc.id;
      try {
        const [predictions, watcher, briefingPrefs, watchesRes, radarRes] = await Promise.all([
          intelligence.generatePredictiveInsights(uid),
          intelligence.getProjectWatcherReport(uid),
          getBriefingPreferences(uid),
          listWatches(uid, { activeOnly: true, limit: 5 }),
          listRadarTopics(uid, { limit: 5 }),
        ]);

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

        await userRoot(uid)
          .collection("jarvisIntelligenceState")
          .doc("latest")
          .set(
            {
              uid,
              suggestionsCount: predictions.suggestions.length,
              delayedCount: watcher.delayedCount,
              stalledCount: watcher.stalledCount,
              scannedAt: serverTs(),
            },
            { merge: true }
          );
        scanned += 1;
      } catch {}
    }

    return NextResponse.json({
      ok: true,
      scanned,
      briefingsGenerated,
      watchesChecked,
      radarRefreshed,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Cron scan failed" }, { status: 500 });
  }
}
