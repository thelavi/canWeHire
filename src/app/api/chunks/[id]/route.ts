import { requireAdmin } from "@/lib/admin-auth";
import { NextResponse } from "next/server";
import {
  deleteResumeChunk,
  isSupabaseVectorStoreConfigured,
  upsertResumeChunk,
  type ChunkInput,
} from "@/lib/supabase-vector-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: RouteContext) {
  const denied = await requireAdmin();
  if (denied) return denied;

  if (!isSupabaseVectorStoreConfigured()) {
    return NextResponse.json(
      { error: "Supabase env vars missing." },
      { status: 400 },
    );
  }

  const { id } = await context.params;

  try {
    const body = (await request.json()) as Partial<ChunkInput>;

    const chunk: ChunkInput = {
      id,
      title: (body.title ?? "").trim(),
      content: (body.content ?? "").trim(),
      source: (body.source ?? "manual").trim(),
      tags: Array.isArray(body.tags) ? body.tags.filter(Boolean) : [],
    };

    const saved = await upsertResumeChunk(chunk);
    return NextResponse.json({ chunk: saved });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update chunk.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const denied = await requireAdmin();
  if (denied) return denied;

  if (!isSupabaseVectorStoreConfigured()) {
    return NextResponse.json(
      { error: "Supabase env vars missing." },
      { status: 400 },
    );
  }

  const { id } = await context.params;

  try {
    await deleteResumeChunk(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete chunk.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
