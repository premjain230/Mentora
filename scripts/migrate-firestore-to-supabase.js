/**
 * One-way, non-destructive migration script: Firebase Firestore -> Supabase Postgres.
 * Copies existing data without deleting or modifying anything in Firebase.
 *
 * Usage:
 *   node scripts/migrate-firestore-to-supabase.js
 *   node scripts/migrate-firestore-to-supabase.js --uid=<FIREBASE_UID>
 *
 * Requires env vars (or .env.local):
 *   - Firebase Admin credentials (same as server/_admin.js)
 *   - SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL)
 *   - SUPABASE_SERVICE_ROLE_KEY
 */

const fs = require("fs");
const path = require("path");

// Minimal .env.local loader so script works standalone
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]]) continue;
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    process.env[m[1]] = val;
  }
}

const { firestore } = require("../server/_admin");
const { getSupabaseAdmin } = require("../server/_supabase");

const uidArg = process.argv.find((a) => a.startsWith("--uid="));
const onlyUid = uidArg ? uidArg.split("=")[1]?.trim() : null;

function toIso(val) {
  if (!val) return new Date().toISOString();
  if (typeof val.toDate === "function") return val.toDate().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

async function migratePublishedApps(db, sb) {
  console.log("Migrating publishedApps...");
  let q = db.collection("publishedApps");
  if (onlyUid) q = q.where("ownerUid", "==", onlyUid);
  const snap = await q.get();
  let count = 0;
  for (const doc of snap.docs) {
    const d = doc.data() || {};
    const { error } = await sb.from("published_apps").upsert({
      slug: doc.id,
      app_name: d.appName || doc.id,
      owner_uid: d.ownerUid || "",
      owner_handle: d.ownerHandle || "builder",
      code: d.code || "",
      github_repo: d.githubRepo || "",
      custom_domain: d.customDomain || "",
      views: Number(d.views) || 0,
      searchable: d.searchable !== false,
      is_public: d.isPublic !== false,
      seo_description: d.seoDescription || "",
      created_at: toIso(d.createdAt),
      updated_at: toIso(d.updatedAt),
    });
    if (error) console.warn(`  [skip] published_apps/${doc.id}:`, error.message);
    else count++;
  }
  console.log(`  ✓ Migrated ${count}/${snap.size} published apps.`);
}

async function migrateCreditSnapshots(db, sb) {
  console.log("Migrating usage -> credit_snapshots...");
  const docs = onlyUid
    ? [await db.collection("usage").doc(onlyUid).get()].filter((d) => d.exists)
    : (await db.collection("usage").get()).docs;
  let count = 0;
  for (const doc of docs) {
    const d = doc.data() || {};
    const { error } = await sb.from("credit_snapshots").upsert({
      uid: doc.id,
      plan: d.plan || "free",
      credit_month: d.creditMonth || new Date().toISOString().slice(0, 7),
      monthly_credits_usd: Number(d.monthlyCreditsUsd ?? 3),
      monthly_tokens_used: Number(d.monthlyTokensUsed) || 0,
      prepaid_credits_usd: Number(d.prepaidCreditsUsd) || 0,
      promo_bonus_tokens: Number(d.promoBonusTokens) || 0,
      signup_bonus_granted: d.signupBonusGranted === true,
      signup_bonus_tokens: Number(d.signupBonusTokens) || 0,
      payload: d,
      updated_at: new Date().toISOString(),
    });
    if (error) console.warn(`  [skip] credit_snapshots/${doc.id}:`, error.message);
    else count++;
  }
  console.log(`  ✓ Migrated ${count}/${docs.length} credit snapshots.`);
}

async function migrateWorkspaceChats(db, sb) {
  console.log("Migrating workspaceChats + messages...");
  const userRefs = onlyUid
    ? [db.collection("users").doc(onlyUid)]
    : await db.collection("users").listDocuments();
  let chatCount = 0;
  let msgCount = 0;
  for (const uRef of userRefs) {
    const uid = uRef.id;
    const chatsSnap = await uRef.collection("workspaceChats").get();
    for (const cDoc of chatsSnap.docs) {
      const c = cDoc.data() || {};
      const { error: cErr } = await sb.from("workspace_chats").upsert({
        id: cDoc.id,
        uid,
        title: c.title || "New Chat",
        mode: c.mode || "general",
        pinned: Boolean(c.pinned),
        archived: Boolean(c.archived),
        attached_resource_ids: Array.isArray(c.attachedResourceIds) ? c.attachedResourceIds : [],
        message_count: Number(c.messageCount) || 0,
        linked_plan_id: c.linkedPlanId || null,
        linked_studio_id: c.linkedStudioId || null,
        converted_to_research_id: c.convertedToResearchId || null,
        converted_to_plan_id: c.convertedToPlanId || null,
        project_memory: c.projectMemory || null,
        created_at: toIso(c.createdAt),
        updated_at: toIso(c.updatedAt),
      });
      if (cErr) {
        console.warn(`  [skip] workspace_chats/${cDoc.id}:`, cErr.message);
        continue;
      }
      chatCount++;

      const msgsSnap = await cDoc.ref.collection("messages").get();
      for (const mDoc of msgsSnap.docs) {
        const m = mDoc.data() || {};
        const { error: mErr } = await sb.from("workspace_messages").upsert({
          id: mDoc.id,
          chat_id: cDoc.id,
          uid,
          role: m.role === "user" ? "user" : "assistant",
          content: m.content || "",
          attachments: Array.isArray(m.attachments) ? m.attachments : [],
          web_sources: Array.isArray(m.webSources) ? m.webSources : [],
          optimized_approach: m.optimizedApproach || null,
          artifacts: Array.isArray(m.artifacts) ? m.artifacts : [],
          provider: m.provider || null,
          model: m.model || null,
          created_at: toIso(m.createdAt),
        });
        if (!mErr) msgCount++;
      }
    }
  }
  console.log(`  ✓ Migrated ${chatCount} chats and ${msgCount} messages.`);
}

async function main() {
  const sb = getSupabaseAdmin();
  if (!sb) {
    console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.");
    process.exit(1);
  }
  const db = firestore();
  await migratePublishedApps(db, sb);
  await migrateCreditSnapshots(db, sb);
  await migrateWorkspaceChats(db, sb);
  console.log("Migration complete (Firebase data was NOT modified or deleted).");
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
