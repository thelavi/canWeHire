import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let supabase: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (supabase) return supabase;
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  }
  supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return supabase;
}

export type SyncState = {
  user_id: string;
  last_history_id: string | null;
  last_synced_at: string | null;
  needs_reauth: boolean;
  last_error: string | null;
};

export async function getSyncState(userId: string): Promise<SyncState | null> {
  const { data, error } = await getClient()
    .from("gmail_sync_state")
    .select("user_id, last_history_id, last_synced_at, needs_reauth, last_error")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return (data as SyncState | null) ?? null;
}

export async function upsertSyncState(state: Partial<SyncState> & { user_id: string }): Promise<void> {
  const { error } = await getClient()
    .from("gmail_sync_state")
    .upsert(state, { onConflict: "user_id" });
  if (error) throw error;
}
