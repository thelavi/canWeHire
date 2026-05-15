import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getGoogleConnection } from "@/lib/oauth-tokens-store";
import { runGmailSync } from "@/lib/sync-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // allow up to 60s for batched LLM calls

export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const connection = await getGoogleConnection(session.user.id);
  if (!connection.connected) {
    return NextResponse.json(
      { error: "No Gmail connection. Connect via /admin/tracker." },
      { status: 412 },
    );
  }

  const start = Date.now();
  try {
    const result = await runGmailSync(session.user.id);
    return NextResponse.json({
      ...result,
      elapsedMs: Date.now() - start,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "sync_failed";
    return NextResponse.json(
      { ok: false, error: message, elapsedMs: Date.now() - start },
      { status: 500 },
    );
  }
}
