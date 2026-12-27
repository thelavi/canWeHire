// Keep these values in sync with supabase/functions/embed/index.ts.
export const EMBEDDING_MODEL = "supabase/gte-small-chunked-v1";
export const EMBEDDING_DIMS = 384;
export const MAX_SEGMENT_CHARS = 1200;
export const MAX_EMBEDDING_BATCH = 4;

export function splitEmbeddingText(text: string): string[] {
  const remaining = text.trim();
  if (!remaining) throw new Error("Embedding text must not be empty");
  const segments: string[] = [];
  let offset = 0;
  while (offset < remaining.length) {
    let end = Math.min(offset + MAX_SEGMENT_CHARS, remaining.length);
    if (end < remaining.length) {
      const boundary = remaining.lastIndexOf(" ", end);
      if (boundary > offset + MAX_SEGMENT_CHARS / 2) end = boundary;
      // Do not split a UTF-16 surrogate pair.
      const last = remaining.charCodeAt(end - 1);
      if (last >= 0xd800 && last <= 0xdbff) end--;
    }
    const segment = remaining.slice(offset, end).trim();
    if (segment) segments.push(segment);
    offset = end;
  }
  return segments;
}

export function isEmbedding(value: unknown): value is number[] {
  return Array.isArray(value) &&
    value.length === EMBEDDING_DIMS &&
    value.every((entry) => typeof entry === "number" && Number.isFinite(entry)) &&
    value.some((entry) => entry !== 0);
}

export function combineEmbeddings(vectors: number[][], weights: number[]): number[] {
  if (!vectors.length || vectors.length !== weights.length ||
      vectors.some((vector) => !isEmbedding(vector))) {
    throw new Error("Invalid embedding vectors");
  }
  const result = Array<number>(EMBEDDING_DIMS).fill(0);
  vectors.forEach((vector, index) => {
    const weight = weights[index];
    if (!Number.isFinite(weight) || weight <= 0) throw new Error("Invalid embedding weight");
    vector.forEach((value, dim) => { result[dim] += value * weight; });
  });
  const norm = Math.hypot(...result);
  if (!Number.isFinite(norm) || norm === 0) throw new Error("Invalid embedding norm");
  return result.map((value) => value / norm);
}
