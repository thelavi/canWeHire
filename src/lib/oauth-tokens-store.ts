import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { decryptString, encryptString, type EncryptedPayload } from "@/lib/crypto";
import { refreshAccessToken } from "@/lib/google-auth";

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

export type Provider = "google";

export type OAuthTokenRow = {
  user_id: string;
  provider: Provider;
  expires_at: string | null;
  scope: string | null;
  created_at: string;
  updated_at: string;
};

function bufferToBytea(buf: Buffer): string {
  return `\\x${buf.toString("hex")}`;
}

function byteaToBuffer(value: string | Buffer | null | undefined): Buffer | null {
  if (!value) return null;
  if (Buffer.isBuffer(value)) return value;
  if (value.startsWith("\\x")) return Buffer.from(value.slice(2), "hex");
  return Buffer.from(value, "base64");
}

function packEncrypted(p: EncryptedPayload) {
  return {
    enc: bufferToBytea(p.value),
    iv: bufferToBytea(p.iv),
    tag: bufferToBytea(p.authTag),
  };
}

export async function upsertGoogleTokens(input: {
  userId: string;
  refreshToken: string;
  accessToken?: string | null;
  expiresInSeconds?: number | null;
  scope?: string | null;
}): Promise<void> {
  const refresh = packEncrypted(encryptString(input.refreshToken));
  const access = input.accessToken
    ? packEncrypted(encryptString(input.accessToken))
    : null;

  const expiresAt = input.expiresInSeconds
    ? new Date(Date.now() + input.expiresInSeconds * 1000).toISOString()
    : null;

  const { error } = await getClient()
    .from("user_oauth_tokens")
    .upsert(
      {
        user_id: input.userId,
        provider: "google",
        refresh_token_encrypted: refresh.enc,
        refresh_token_iv: refresh.iv,
        refresh_token_auth_tag: refresh.tag,
        access_token_encrypted: access?.enc ?? null,
        access_token_iv: access?.iv ?? null,
        access_token_auth_tag: access?.tag ?? null,
        expires_at: expiresAt,
        scope: input.scope ?? null,
      },
      { onConflict: "user_id,provider" },
    );

  if (error) throw error;
}

export async function getGoogleConnection(userId: string): Promise<{
  connected: boolean;
  expiresAt: string | null;
  scope: string | null;
  needsReauth: boolean;
}> {
  const { data, error } = await getClient()
    .from("user_oauth_tokens")
    .select("expires_at, scope")
    .eq("user_id", userId)
    .eq("provider", "google")
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    return { connected: false, expiresAt: null, scope: null, needsReauth: false };
  }

  return {
    connected: true,
    expiresAt: (data as { expires_at: string | null }).expires_at,
    scope: (data as { scope: string | null }).scope,
    needsReauth: false,
  };
}

export async function getDecryptedRefreshToken(userId: string): Promise<string | null> {
  const { data, error } = await getClient()
    .from("user_oauth_tokens")
    .select("refresh_token_encrypted, refresh_token_iv, refresh_token_auth_tag")
    .eq("user_id", userId)
    .eq("provider", "google")
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const row = data as {
    refresh_token_encrypted: string;
    refresh_token_iv: string;
    refresh_token_auth_tag: string;
  };

  const valueBuf = byteaToBuffer(row.refresh_token_encrypted);
  const ivBuf = byteaToBuffer(row.refresh_token_iv);
  const tagBuf = byteaToBuffer(row.refresh_token_auth_tag);
  if (!valueBuf || !ivBuf || !tagBuf) return null;

  return decryptString({ value: valueBuf, iv: ivBuf, authTag: tagBuf });
}

/**
 * Returns a fresh access token. Refreshes via Google if the cached one is
 * within 60s of expiry (or missing). Persists the new access token.
 */
export async function getFreshAccessToken(userId: string): Promise<string | null> {
  const { data, error } = await getClient()
    .from("user_oauth_tokens")
    .select(
      "access_token_encrypted, access_token_iv, access_token_auth_tag, expires_at, refresh_token_encrypted, refresh_token_iv, refresh_token_auth_tag, scope",
    )
    .eq("user_id", userId)
    .eq("provider", "google")
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const row = data as Record<string, string | null>;
  const now = Date.now();
  const expiresAt = row.expires_at ? new Date(row.expires_at).getTime() : 0;
  const valid =
    row.access_token_encrypted &&
    row.access_token_iv &&
    row.access_token_auth_tag &&
    expiresAt - now > 60_000;

  if (valid) {
    const valueBuf = byteaToBuffer(row.access_token_encrypted);
    const ivBuf = byteaToBuffer(row.access_token_iv);
    const tagBuf = byteaToBuffer(row.access_token_auth_tag);
    if (valueBuf && ivBuf && tagBuf) {
      return decryptString({ value: valueBuf, iv: ivBuf, authTag: tagBuf });
    }
  }

  // Need to refresh.
  const refreshBuf = byteaToBuffer(row.refresh_token_encrypted);
  const refreshIv = byteaToBuffer(row.refresh_token_iv);
  const refreshTag = byteaToBuffer(row.refresh_token_auth_tag);
  if (!refreshBuf || !refreshIv || !refreshTag) return null;

  const refreshToken = decryptString({
    value: refreshBuf,
    iv: refreshIv,
    authTag: refreshTag,
  });

  const fresh = await refreshAccessToken(refreshToken);
  await upsertGoogleTokens({
    userId,
    refreshToken,
    accessToken: fresh.access_token,
    expiresInSeconds: fresh.expires_in,
    scope: fresh.scope ?? row.scope,
  });

  return fresh.access_token;
}

export async function deleteGoogleConnection(userId: string): Promise<void> {
  const { error } = await getClient()
    .from("user_oauth_tokens")
    .delete()
    .eq("user_id", userId)
    .eq("provider", "google");
  if (error) throw error;

  await getClient()
    .from("gmail_sync_state")
    .delete()
    .eq("user_id", userId);
}
