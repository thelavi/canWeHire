import { createClient } from "@supabase/supabase-js";
import { resumeChunks } from "@/data/resume-chunks";
import { createLocalEmbedding } from "@/lib/local-embeddings";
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

  const rows = await Promise.all(
    resumeChunks.map(async (chunk) => {
      const embedding = await createLocalEmbedding(chunk.contentWithTags ?? formatChunkForEmbedding(chunk));

      return {
        id: chunk.id,
        title: chunk.title,
        content: chunk.content,
        source: chunk.source,
        tags: chunk.tags,
        embedding: toPgVector(embedding),
      };
    }),
  );

  const { error } = await supabase.from("resume_chunks").upsert(rows, {
    onConflict: "id",
  });

  if (error) {
    throw error;
  }

  return rows.length;
}

export async function searchResumeChunks(queryEmbedding: number[], matchCount = 6) {
  const supabase = getSupabaseClient();

  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase.rpc("match_resume_chunks", {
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
    score: Math.round(match.similarity * 100),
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

  const { data, error } = await supabase
    .from("resume_chunks")
    .select("id, title, content, source, tags, updated_at")
    .order("updated_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as ResumeChunkRow[];
}

export async function upsertResumeChunk(chunk: ChunkInput): Promise<ResumeChunkRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase not configured.");

  if (!chunk.id || !chunk.title || !chunk.content) {
    throw new Error("id, title, and content are required.");
  }

  const embedding = await createLocalEmbedding(formatChunkForEmbedding(chunk));

  const { data, error } = await supabase
    .from("resume_chunks")
    .upsert(
      {
        id: chunk.id,
        title: chunk.title,
        content: chunk.content,
        source: chunk.source || "manual",
        tags: chunk.tags ?? [],
        embedding: toPgVector(embedding),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    )
    .select("id, title, content, source, tags, updated_at")
    .single();

  if (error) throw error;
  return data as ResumeChunkRow;
}

export async function deleteResumeChunk(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase not configured.");

  const { error } = await supabase.from("resume_chunks").delete().eq("id", id);
  if (error) throw error;
}

