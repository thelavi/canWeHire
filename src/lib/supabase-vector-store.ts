import { createClient } from "@supabase/supabase-js";
import { resumeChunks } from "@/data/resume-chunks";
import { createLocalEmbeddings, getEmbeddingModelName } from "@/lib/local-embeddings";
import type { MatchSection } from "@/lib/matching";

type ResumeChunkMatch = {
  id: string;
  title: string;
  content: string;
  source: string;
  tags: string[];
  similarity: number;
};

export type ResumeChunkRow = {
  id: string;
  title: string;
  content: string;
  source: string;
  tags: string[];
  updated_at?: string;
};

export type ChunkInput = {
  id: string;
  title: string;
  content: string;
  source: string;
  tags: string[];
};

function getSupabaseClient() {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    return null;
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function isSupabaseVectorStoreConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export async function indexResumeChunks() {
  const supabase = getSupabaseClient();

  if (!supabase) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before indexing.");
  }

  // Re-embed the existing knowledge base rather than overwriting admin edits.
  // Seed the checked-in demo resume only when the table is empty.
  const existing = await listResumeChunks();
  const chunks: ChunkInput[] = existing.length ? existing : resumeChunks;
  const embeddings = await createLocalEmbeddings(chunks.map(formatChunkForEmbedding));
  const vectors = embeddings.map(embedding => ({
    embedding: toPgVector(embedding),
    embedding_model: getEmbeddingModelName(),
  }));
  if (!existing.length) {
    // Do not overwrite an admin upload racing initial seeding.
    const { data, error } = await supabase.from("resume_chunks")
      .upsert(chunks.map((chunk, i) => ({ ...chunk, ...vectors[i] })),
        { onConflict: "id", ignoreDuplicates: true })
      .select("id");
    if (error) throw error;
    return data?.length ?? 0;
  }

  // A plain upsert can resurrect deleted records or erase edits made during
  // inference. Only patch vectors for the exact revision we read.
  const batchSize = 5;
  for (let i = 0; i < existing.length; i += batchSize) {
    await Promise.all(existing.slice(i, i + batchSize).map(async (chunk, offset) => {
      if (!chunk.updated_at) throw new Error("Chunk revision missing. Refresh and retry.");
      const { data, error } = await supabase.from("resume_chunks")
        .update(vectors[i + offset])
        .eq("id", chunk.id)
        .eq("updated_at", chunk.updated_at)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Resume changed during reindexing. Refresh and retry.");
    }));
  }
  return existing.length;
}

export async function searchResumeChunks(queryEmbedding: number[], matchCount = 6) {
  const supabase = getSupabaseClient();

  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase.rpc("match_resume_chunks_v2", {
    query_model: getEmbeddingModelName(),
    query_embedding: toPgVector(queryEmbedding),
    match_count: matchCount,
  });

  if (error) {
    throw error;
  }

  return (data ?? []) as ResumeChunkMatch[];
}

export function matchesToSections(matches: ResumeChunkMatch[]): Array<MatchSection & { score: number }> {
  return matches.map((match) => ({
    title: match.title,
    text: `${match.content}\nSemantic tags - ${match.tags.join(", ")}`,
    score: Math.max(0, Math.min(100, Math.round(match.similarity * 100))),
  }));
}

function formatChunkForEmbedding(chunk: { title: string; content: string; tags: string[] }) {
  return `${chunk.title}\n${chunk.content}\nSemantic tags - ${chunk.tags.join(", ")}`;
}

function toPgVector(embedding: number[]) {
  return `[${embedding.map((value) => Number(value).toFixed(8)).join(",")}]`;
}

export async function listResumeChunks(): Promise<ResumeChunkRow[]> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase not configured.");

  const rows: ResumeChunkRow[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("resume_chunks")
      .select("id, title, content, source, tags, updated_at")
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as ResumeChunkRow[]));
    if (!data || data.length < pageSize) break;
  }
  return rows.sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));

}

// Generate all embeddings before committing rows; existing rows remain intact
// when a model invocation fails partway through a PDF upload.
export async function upsertResumeChunks(chunks: ChunkInput[], options: { ignoreDuplicates?: boolean } = {}): Promise<ResumeChunkRow[]> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase not configured.");
  if (!chunks.length || chunks.some((chunk) => !chunk.id || !chunk.title || !chunk.content)) {
    throw new Error("id, title, and content are required.");
  }

  const embeddings = await createLocalEmbeddings(chunks.map(formatChunkForEmbedding));
  const rows = chunks.map((chunk, index) => ({
    id: chunk.id,
    title: chunk.title,
    content: chunk.content,
    source: chunk.source || "manual",
    tags: chunk.tags ?? [],
    embedding: toPgVector(embeddings[index]),
    embedding_model: getEmbeddingModelName(),
    updated_at: new Date().toISOString(),
  }));
  const { data, error } = await supabase.from("resume_chunks")
    .upsert(rows, { onConflict: "id", ...options })
    .select("id, title, content, source, tags, updated_at");
  if (error) throw error;
  return (data ?? []) as ResumeChunkRow[];
}

export async function upsertResumeChunk(chunk: ChunkInput): Promise<ResumeChunkRow> {
  const [row] = await upsertResumeChunks([chunk]);
  if (!row) throw new Error("Resume chunk was not saved.");
  return row;
}

export async function deleteResumeChunk(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase not configured.");

  const { error } = await supabase.from("resume_chunks").delete().eq("id", id);
  if (error) throw error;
}

