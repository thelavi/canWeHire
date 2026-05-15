import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { deleteConfig } from "@/lib/config-store";
import { getDecryptedRefreshToken, deleteGoogleConnection } from "@/lib/oauth-tokens-store";
import { revokeToken } from "@/lib/google-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Best-effort revoke at Google before wiping local rows.
  const refresh = await getDecryptedRefreshToken(session.user.id).catch(() => null);
  if (refresh) {
    await revokeToken(refresh).catch(() => undefined);
  }

  await deleteGoogleConnection(session.user.id);
  await deleteConfig(`gmail_email:${session.user.id}`).catch(() => undefined);

  return NextResponse.json({ ok: true });
}
