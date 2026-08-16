/**
 * Embedding generation: 384-dim vectors from sentence-transformers/all-MiniLM-L6-v2.
 *
 * Two backends:
 *   - Local xenova/transformers — fast, no network, used in dev. Native ONNX
 *     binary doesn't ship on Vercel serverless runtime, so prod falls back.
 *   - Hugging Face Inference API — same model, same vector space, REST call.
 *     Used on Vercel and any environment where the local model load fails.
 *
 * Selection rule: if `huggingface_api_key` is configured AND env smells like
 * a serverless runtime (VERCEL, AWS_LAMBDA_FUNCTION_NAME), prefer remote.
 * Otherwise try local first and fall back to remote on first error.
 */

import { getConfig } from "@/lib/config-store";

const MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2";
const LOCAL_MODEL_NAME = "Xenova/all-MiniLM-L6-v2";
// HF deprecated /pipeline/feature-extraction/<model>. Use the model-level
// endpoint which auto-routes feature-extraction for sentence-transformers.
const HF_ENDPOINT = `https://api-inference.huggingface.co/models/${MODEL_NAME}`;
// Fallback: Inference Providers router (newer HF infra).
const HF_ROUTER_ENDPOINT = `https://router.huggingface.co/hf-inference/models/${MODEL_NAME}/pipeline/feature-extraction`;
const EMBEDDING_DIMS = 384;

type FeatureExtractionPipeline = (
  input: string | string[],
  options: { pooling: "mean"; normalize: boolean },
) => Promise<{
  data: Float32Array | number[];
  dims: number[];
}>;

let localPipeline: Promise<FeatureExtractionPipeline> | null = null;
let localBackendDisabled = false;

function isServerlessRuntime() {
  return Boolean(
    process.env.VERCEL ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.NETLIFY,
  );
}

async function getLocalPipeline(): Promise<FeatureExtractionPipeline> {
  if (!localPipeline) {
    localPipeline = import("@xenova/transformers").then(async ({ env, pipeline }) => {
      env.allowLocalModels = true;
      env.allowRemoteModels = true;
      return pipeline(
        "feature-extraction",
        LOCAL_MODEL_NAME,
      ) as Promise<FeatureExtractionPipeline>;
    });
  }
  return localPipeline;
}

async function embedLocally(text: string): Promise<number[]> {
  const extractor = await getLocalPipeline();
  const output = await extractor(text, { pooling: "mean", normalize: true });
  return Array.from(output.data, Number);
}

function normalizeL2(vec: number[]): number[] {
  let sum = 0;
  for (const v of vec) sum += v * v;
  const norm = Math.sqrt(sum) || 1;
  return vec.map((v) => v / norm);
}

function flattenHfPayload(payload: unknown): number[] {
  // HF API for feature-extraction returns either:
  //   - flat number[] (when input is a single string with pooling-aware model card)
  //   - number[][] (token-level matrix)  → mean-pool
  //   - number[][][] (batched) → take first
  if (Array.isArray(payload) && typeof payload[0] === "number") {
    return payload as number[];
  }
  if (Array.isArray(payload) && Array.isArray(payload[0]) && typeof payload[0][0] === "number") {
    const matrix = payload as number[][];
    const cols = matrix[0].length;
    const out = new Array<number>(cols).fill(0);
    for (const row of matrix) {
      for (let i = 0; i < cols; i++) out[i] += row[i];
    }
    for (let i = 0; i < cols; i++) out[i] /= matrix.length;
    return out;
  }
  if (
    Array.isArray(payload) &&
    Array.isArray(payload[0]) &&
    Array.isArray(payload[0][0])
  ) {
    return flattenHfPayload(payload[0]);
  }
  throw new Error("Unexpected HF embedding payload shape");
}

async function callHfEndpoint(endpoint: string, text: string, apiKey: string) {
  return fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      inputs: text,
      options: { wait_for_model: true },
    }),
  });
}

async function embedViaHuggingFace(text: string, apiKey: string): Promise<number[]> {
  // Try the legacy endpoint first; if HF returns 404/503, or the connection itself
  // fails (legacy host can refuse/reset instead of responding), try the new router.
  let res: Response;
  try {
    res = await callHfEndpoint(HF_ENDPOINT, text, apiKey);
  } catch {
    res = await callHfEndpoint(HF_ROUTER_ENDPOINT, text, apiKey);
  }
  if (!res.ok && (res.status === 404 || res.status === 503)) {
    res = await callHfEndpoint(HF_ROUTER_ENDPOINT, text, apiKey);
  }
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    throw new Error(`HF inference failed: ${res.status} ${body}`);
  }
  const json = (await res.json()) as unknown;
  const vec = flattenHfPayload(json);
  if (vec.length !== EMBEDDING_DIMS) {
    throw new Error(`HF returned ${vec.length}-dim vector, expected ${EMBEDDING_DIMS}`);
  }
  // Cosine similarity in pgvector expects unit-length, so L2-normalize.
  return normalizeL2(vec);
}

async function getHfKey(): Promise<string | null> {
  return (
    (await getConfig("huggingface_api_key")) ?? process.env.HUGGINGFACE_API_KEY ?? null
  );
}

export async function createLocalEmbedding(text: string): Promise<number[]> {
  // Prefer HF on serverless if key available; this avoids the slow first-load
  // attempt that always fails on Vercel.
  if (isServerlessRuntime() || localBackendDisabled) {
    const key = await getHfKey();
    if (!key) {
      throw new Error(
        "Embeddings unavailable: local model cannot load on serverless runtime " +
          "and `huggingface_api_key` is not set. Add it via /admin/settings.",
      );
    }
    return embedViaHuggingFace(text, key);
  }

  try {
    return await embedLocally(text);
  } catch (error) {
    // Local failed — usually missing native binary. Mark disabled, try HF.
    localBackendDisabled = true;
    const key = await getHfKey();
    if (!key) {
      const detail = error instanceof Error ? error.message : "unknown";
      throw new Error(
        `Local embeddings failed (${detail}) and huggingface_api_key not set.`,
      );
    }
    return embedViaHuggingFace(text, key);
  }
}

export async function createLocalEmbeddings(texts: string[]): Promise<number[][]> {
  // Sequential to respect HF free-tier rate limit; texts are usually <20.
  const out: number[][] = [];
  for (const text of texts) {
    out.push(await createLocalEmbedding(text));
  }
  return out;
}

export function getEmbeddingModelName(): string {
  return LOCAL_MODEL_NAME;
}
