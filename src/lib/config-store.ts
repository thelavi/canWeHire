import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { decryptString, encryptString } from "@/lib/crypto";

const CACHE_TTL_MS = 5 * 60_000;

type CacheEntry = { value: string; expiresAt: number };
const cache = new Map<string, CacheEntry>();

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

type ConfigRow = {
  key: string;
  value_encrypted: string;
  iv: string;
  auth_tag: string;
  description: string | null;
  is_secret: boolean;
  updated_at: string;
};

// We write bytea columns as base64 strings to dodge PostgREST's JSON-of-Buffer
// quirks; on read PostgREST returns the same column as `\x<hex>`. Handle both.
function bufferToBytea(buf: Buffer): string {
  return `\\x${buf.toString("hex")}`;
}

function byteaToBuffer(value: string | Buffer): Buffer {
  if (Buffer.isBuffer(value)) return value;
  if (typeof value !== "string") {
    throw new Error("Unexpected bytea payload");
  }
  if (value.startsWith("\\x")) {
    return Buffer.from(value.slice(2), "hex");
  }
  // Fallback: assume base64 (some PostgREST configs return base64).
  return Buffer.from(value, "base64");
}

export type ConfigKey = string;

export async function getConfig(key: ConfigKey): Promise<string | null> {
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const { data, error } = await getClient()
    .from("app_config")
    .select("value_encrypted, iv, auth_tag")
    .eq("key", key)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const plain = decryptString({
    value: byteaToBuffer(data.value_encrypted),
    iv: byteaToBuffer(data.iv),
    authTag: byteaToBuffer(data.auth_tag),
  });

  cache.set(key, { value: plain, expiresAt: Date.now() + CACHE_TTL_MS });
  return plain;
}

export async function requireConfig(key: ConfigKey): Promise<string> {
  const v = await getConfig(key);
  if (!v) throw new Error(`Missing app_config entry: ${key}`);
  return v;
}

export async function setConfig(
  key: ConfigKey,
  value: string,
  opts: { description?: string; isSecret?: boolean } = {},
): Promise<void> {
  const { value: enc, iv, authTag } = encryptString(value);

  const { error } = await getClient()
    .from("app_config")
    .upsert(
      {
        key,
        value_encrypted: bufferToBytea(enc),
        iv: bufferToBytea(iv),
        auth_tag: bufferToBytea(authTag),
        description: opts.description ?? null,
        is_secret: opts.isSecret ?? true,
      },
      { onConflict: "key" },
    );

  if (error) throw error;
  cache.delete(key);
}

export async function deleteConfig(key: ConfigKey): Promise<void> {
  const { error } = await getClient().from("app_config").delete().eq("key", key);
  if (error) throw error;
  cache.delete(key);
}

export async function listConfigKeys(): Promise<
  { key: string; description: string | null; updated_at: string; isSecret: boolean }[]
> {
  const { data, error } = await getClient()
    .from("app_config")
    .select("key, description, updated_at, is_secret")
    .order("key");

  if (error) throw error;
  return (data ?? []).map((r: Pick<ConfigRow, "key" | "description" | "updated_at" | "is_secret">) => ({
    key: r.key,
    description: r.description,
    updated_at: r.updated_at,
    isSecret: r.is_secret,
  }));
}

export function clearConfigCache(): void {
  cache.clear();
}
