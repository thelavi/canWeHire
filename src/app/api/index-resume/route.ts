import { requireAdmin } from "@/lib/admin-auth";
import { NextResponse } from "next/server";
import { getEmbeddingModelName } from "@/lib/local-embeddings";
import { indexResumeChunks, isSupabaseVectorStoreConfigured } from "@/lib/supabase-vector-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    if (!isSupabaseVectorStoreConfigured()) {
      return NextResponse.json(
        { error: "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before indexing." },
        { status: 400 },
      );
    }

    const count = await indexResumeChunks();

    return NextResponse.json({
      indexed: count,
      model: getEmbeddingModelName(),
      dimensions: 384,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to index resume chunks.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

