/**
 * Server-side embeddings via Supabase's built-in gte-small model.
 * No Hugging Face or OpenAI inference API keys are needed.
 */
import { createHash } from "node:crypto";
import {
  EMBEDDING_MODEL,
  MAX_EMBEDDING_BATCH,
  combineEmbeddings,
  isEmbedding,
  splitEmbeddingText,
} from "./embedding-math";

const CACHE_TTL_MS = 10 * 60_000;
const MAX_CACHE_ENTRIES = 256;
const cache = new Map<string, { vector: number[]; expiresAt: number }>();

function cacheKey(text: string) {
  return createHash("sha256").update(EMBEDDING_MODEL).update("\0").update(text).digest("hex");
}

function getCached(key: string) {
  const entry = cache.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return entry.vector;
}

function putCached(key: string, vector: number[]) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { vector, expiresAt: Date.now() + CACHE_TTL_MS });
}

async function embedBatch(inputs: string[], deadline: AbortSignal): Promise<number[][]> {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secret = process.env.EMBEDDING_FUNCTION_SECRET;
  if (!url || !serviceKey || !secret) {
    throw new Error("Supabase embedding service not configured");
  }
  const response = await fetch(`${url.replace(/\/$/, "")}/functions/v1/embed`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": serviceKey,
      "x-embedding-secret": secret,
    },
    body: JSON.stringify({ inputs }),
    cache: "no-store",
    signal: AbortSignal.any([deadline, AbortSignal.timeout(15_000)]),
  });
  if (!response.ok) throw new Error(`Embedding service failed (${response.status})`);
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || !("embeddings" in data) ||
      !("model" in data) || data.model !== "gte-small" ||
      !Array.isArray(data.embeddings) || data.embeddings.length !== inputs.length ||
      !data.embeddings.every(isEmbedding)) {
    throw new Error("Embedding service returned an invalid response");
  }
  return data.embeddings;
}

export async function createLocalEmbeddings(
  texts: string[],
  options: { cache?: boolean } = {},
): Promise<number[][]> {
  if (!texts.length) return [];
  // Only callers working with public demo content opt in to the cache. Uploaded
  // resumes and recruiters' job descriptions are never retained in the cache.
  const useCache = options.cache === true;
  const results = new Map<string, number[]>();
  const missing = new Map<string, string[]>();
  for (const input of texts) {
    const text = input.trim();
    const key = cacheKey(text);
    if (results.has(key) || missing.has(key)) continue;
    const existing = useCache ? getCached(key) : undefined;
    if (existing) results.set(key, existing);
    else missing.set(key, splitEmbeddingText(text));
  }

  const segments = Array.from(missing.values()).flat();
  const vectors: number[][] = [];
  const deadline = AbortSignal.timeout(35_000);
  // Bound batch size and run sequentially to avoid overwhelming free-tier CPU.
  for (let index = 0; index < segments.length; index += MAX_EMBEDDING_BATCH) {
    vectors.push(...await embedBatch(segments.slice(index, index + MAX_EMBEDDING_BATCH), deadline));
  }

  let offset = 0;
  for (const [key, parts] of missing) {
    const vector = combineEmbeddings(
      vectors.slice(offset, offset + parts.length),
      parts.map((part) => part.length),
    );
    offset += parts.length;
    results.set(key, vector);
    if (useCache) putCached(key, vector);
  }
  return texts.map((text) => [...results.get(cacheKey(text.trim()))!]);
}

export async function createLocalEmbedding(text: string): Promise<number[]> {
  return (await createLocalEmbeddings([text]))[0];
}

export function getEmbeddingModelName(): string {
  return EMBEDDING_MODEL;
}
