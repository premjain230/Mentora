import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cachedClient: SupabaseClient | null = null;
let cachedKey = "";

export function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";
  return Boolean(url && key);
}

/**
 * Server-side Supabase client (uses service role key; never expose to browser).
 * Returns null safely if env vars are not configured so callers can degrade gracefully.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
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

/**
 * Detects Firebase Firestore quota / rate-limit / unavailable errors
 * where falling back to Supabase prevents a 500 error.
 */
export function isFirestoreQuotaError(err: any): boolean {
  if (!err) return false;
  const code = err?.code;
  const msg = String(err?.message || err?.details || err || "").toLowerCase();
  if (code === 8 || code === "resource-exhausted" || code === "RESOURCE_EXHAUSTED") {
    return true;
  }
  if (code === 14 || code === "unavailable" || code === "UNAVAILABLE") {
    return true;
  }
  return (
    msg.includes("quota exceeded") ||
    msg.includes("resource-exhausted") ||
    msg.includes("resource_exhausted") ||
    msg.includes("deadline exceeded") ||
    msg.includes("unavailable")
  );
}
