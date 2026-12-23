/**
 * CommonJS server-side Supabase Admin helper for server/*.js handlers.
 * Used as an automatic fallback when Firebase Firestore hits quota limits or timeouts.
 * Safely returns null if SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not configured.
 */

const { createClient } = require("@supabase/supabase-js");

let cachedClient = null;
let cachedKey = "";

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";
  if (!url || !key) return null;

  const combo = `${url}::${key.slice(0, 12)}`;
  if (cachedClient && cachedKey === combo) return cachedClient;

  cachedClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  cachedKey = combo;
  return cachedClient;
}

function isSupabaseConfigured() {
  return Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)
  );
}

/**
 * Best-effort list of workspace chats from Supabase fallback table.
 */
async function listWorkspaceChatsFromSupabase(uid, limit = 40) {
  const sb = getSupabaseAdmin();
  if (!sb || !uid) return null;
  try {
    const { data, error } = await sb
      .from("workspace_chats")
      .select("*")
      .eq("uid", uid)
      .eq("archived", false)
      .order("updated_at", { ascending: false })
      .limit(Math.min(60, Math.max(1, Number(limit) || 40)));
    if (error) return null;
    return (data || []).map((r) => ({
      id: r.id,
      uid: r.uid,
      title: r.title || "New Chat",
      mode: r.mode || "general",
      pinned: Boolean(r.pinned),
      archived: Boolean(r.archived),
      attachedResourceIds: Array.isArray(r.attached_resource_ids) ? r.attached_resource_ids : [],
      messageCount: Number(r.message_count) || 0,
      convertedToResearchId: r.converted_to_research_id || null,
      convertedToPlanId: r.converted_to_plan_id || null,
      linkedPlanId: r.linked_plan_id || null,
      linkedStudioId: r.linked_studio_id || null,
      projectMemory: r.project_memory || null,
      createdAt: r.created_at || null,
      updatedAt: r.updated_at || null,
    }));
  } catch {
    return null;
  }
}

async function getWorkspaceChatFromSupabase(uid, chatId, limit = 60) {
  const sb = getSupabaseAdmin();
  if (!sb || !uid || !chatId) return null;
  try {
    const { data: chatRow, error: chatErr } = await sb
      .from("workspace_chats")
      .select("*")
      .eq("id", chatId)
      .eq("uid", uid)
      .maybeSingle();
    if (chatErr || !chatRow) return null;

    const { data: msgRows, error: msgErr } = await sb
      .from("workspace_messages")
      .select("*")
      .eq("chat_id", chatId)
      .eq("uid", uid)
      .order("created_at", { ascending: true })
      .limit(Math.min(100, Math.max(10, Number(limit) || 60)));
    if (msgErr) return null;

    return {
      chat: {
        id: chatRow.id,
        uid: chatRow.uid,
        title: chatRow.title || "New Chat",
        mode: chatRow.mode || "general",
        pinned: Boolean(chatRow.pinned),
        archived: Boolean(chatRow.archived),
        attachedResourceIds: Array.isArray(chatRow.attached_resource_ids) ? chatRow.attached_resource_ids : [],
        messageCount: Number(chatRow.message_count) || 0,
        convertedToResearchId: chatRow.converted_to_research_id || null,
        convertedToPlanId: chatRow.converted_to_plan_id || null,
        linkedPlanId: chatRow.linked_plan_id || null,
        linkedStudioId: chatRow.linked_studio_id || null,
        projectMemory: chatRow.project_memory || null,
        createdAt: chatRow.created_at || null,
        updatedAt: chatRow.updated_at || null,
      },
      messages: (msgRows || []).map((m) => ({
        id: m.id,
        uid: m.uid,
        role: m.role === "user" ? "user" : "assistant",
        content: m.content || "",
        attachments: Array.isArray(m.attachments) ? m.attachments : [],
        webSources: Array.isArray(m.web_sources) ? m.web_sources : [],
        optimizedApproach: m.optimized_approach || null,
        artifacts: Array.isArray(m.artifacts) ? m.artifacts : [],
        provider: m.provider || null,
        model: m.model || null,
        createdAt: m.created_at || null,
      })),
    };
  } catch {
    return null;
  }
}

async function upsertWorkspaceChatToSupabase(chat) {
  const sb = getSupabaseAdmin();
  if (!sb || !chat?.id || !chat?.uid) return false;
  try {
    const { error } = await sb.from("workspace_chats").upsert({
      id: chat.id,
      uid: chat.uid,
      title: chat.title || "New Chat",
      mode: chat.mode || "general",
      pinned: Boolean(chat.pinned),
      archived: Boolean(chat.archived),
      attached_resource_ids: Array.isArray(chat.attachedResourceIds) ? chat.attachedResourceIds : [],
      message_count: Number(chat.messageCount) || 0,
      linked_plan_id: chat.linkedPlanId || null,
      linked_studio_id: chat.linkedStudioId || null,
      converted_to_research_id: chat.convertedToResearchId || null,
      converted_to_plan_id: chat.convertedToPlanId || null,
      project_memory: chat.projectMemory || null,
      updated_at: new Date().toISOString(),
    });
    return !error;
  } catch {
    return false;
  }
}

async function insertWorkspaceMessageToSupabase(chatId, msg) {
  const sb = getSupabaseAdmin();
  if (!sb || !chatId || !msg?.id || !msg?.uid) return false;
  try {
    const { error } = await sb.from("workspace_messages").upsert({
      id: msg.id,
      chat_id: chatId,
      uid: msg.uid,
      role: msg.role === "user" ? "user" : "assistant",
      content: msg.content || "",
      attachments: Array.isArray(msg.attachments) ? msg.attachments : [],
      web_sources: Array.isArray(msg.webSources) ? msg.webSources : [],
      optimized_approach: msg.optimizedApproach || null,
      artifacts: Array.isArray(msg.artifacts) ? msg.artifacts : [],
      provider: msg.provider || null,
      model: msg.model || null,
      created_at: msg.createdAt || new Date().toISOString(),
    });
    return !error;
  } catch {
    return false;
  }
}

module.exports = {
  getSupabaseAdmin,
  isSupabaseConfigured,
  listWorkspaceChatsFromSupabase,
  getWorkspaceChatFromSupabase,
  upsertWorkspaceChatToSupabase,
  insertWorkspaceMessageToSupabase,
};
