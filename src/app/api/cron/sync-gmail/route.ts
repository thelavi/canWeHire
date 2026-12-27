import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // 5 min, enough for handful of users

/**
 * Daily cron — runs sync for every user that has Google tokens stored.
 * Triggered by Vercel cron (or any HTTPS scheduler) with bearer auth.
 */
export async function GET(request: Request) {
  return NextResponse.json(
    { ok: false, error: "Gmail sync is disabled for this product." },
    { status: 410 },
  );
  /*
  const auth = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${process.env.CRON_SECRET ?? ""}`;
  if (!process.env.CRON_SECRET || auth !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ error: "Supabase env missing" }, { status: 500 });
  }
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase
    .from("user_oauth_tokens")
    .select("user_id")
    .eq("provider", "google");
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const userIds = (data ?? []).map((r) => (r as { user_id: string }).user_id);

  const start = Date.now();
  const results: Array<Record<string, unknown>> = [];
  for (const userId of userIds) {
    try {
      const summary = await runGmailSync(userId);
      results.push({ userId, ...summary });
    } catch (error) {
      const message = error instanceof Error ? error.message : "sync_failed";
      results.push({ userId, ok: false, error: message });
    }
  }

  return NextResponse.json({
    ok: true,
    users: userIds.length,
    elapsedMs: Date.now() - start,
    results,
  });
  */
}
