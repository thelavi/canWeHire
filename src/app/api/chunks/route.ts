import { requireAdmin } from "@/lib/admin-auth";
import { NextResponse } from "next/server";
import {
  isSupabaseVectorStoreConfigured,
  listResumeChunks,
  upsertResumeChunk,
  type ChunkInput,
} from "@/lib/supabase-vector-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  if (!isSupabaseVectorStoreConfigured()) {
    return NextResponse.json(
      { error: "Supabase env vars missing." },
      { status: 400 },
    );
  }

  try {
    const chunks = await listResumeChunks();
    return NextResponse.json({ chunks });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to list chunks.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  if (!isSupabaseVectorStoreConfigured()) {
    return NextResponse.json(
      { error: "Supabase env vars missing." },
      { status: 400 },
    );
  }

  try {
    const body = (await request.json()) as Partial<ChunkInput>;

    const chunk: ChunkInput = {
      id: (body.id ?? "").trim(),
      title: (body.title ?? "").trim(),
      content: (body.content ?? "").trim(),
      source: (body.source ?? "manual").trim(),
      tags: Array.isArray(body.tags) ? body.tags.filter(Boolean) : [],
    };

    const saved = await upsertResumeChunk(chunk);
    return NextResponse.json({ chunk: saved });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save chunk.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
