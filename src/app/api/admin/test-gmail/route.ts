import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getFreshAccessToken, getGoogleConnection } from "@/lib/oauth-tokens-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const connection = await getGoogleConnection(session.user.id);
  if (!connection.connected) {
    return NextResponse.json(
      { ok: false, error: "No Gmail connection. Connect via /admin/tracker first." },
      { status: 404 },
    );
  }

  const accessToken = await getFreshAccessToken(session.user.id);
  if (!accessToken) {
    return NextResponse.json(
      { ok: false, error: "Could not obtain access token. Reconnect Gmail." },
      { status: 401 },
    );
  }

  const start = Date.now();
  const profileRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!profileRes.ok) {
    const text = await profileRes.text();
    return NextResponse.json(
      { ok: false, status: profileRes.status, error: text.slice(0, 500) },
      { status: 502 },
    );
  }

  const profile = (await profileRes.json()) as {
    emailAddress: string;
    messagesTotal: number;
    threadsTotal: number;
    historyId: string;
  };

  const recentRes = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages?q=newer_than:7d&maxResults=5",
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  const recent = recentRes.ok
    ? ((await recentRes.json()) as { messages?: Array<{ id: string }>; resultSizeEstimate?: number })
    : null;

  return NextResponse.json({
    ok: true,
    elapsedMs: Date.now() - start,
    profile: {
      emailAddress: profile.emailAddress,
      messagesTotal: profile.messagesTotal,
      threadsTotal: profile.threadsTotal,
      currentHistoryId: profile.historyId,
    },
    recent: recent
      ? {
          resultSizeEstimate: recent.resultSizeEstimate ?? 0,
          messageIds: (recent.messages ?? []).map((m) => m.id),
        }
      : null,
    connection: {
      expiresAt: connection.expiresAt,
      scope: connection.scope,
    },
  });
}
