import { NextResponse } from "next/server";
import { auth, signOut } from "@/auth";
import { updatePassword } from "@/lib/users-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = {
  current?: string;
  new?: string;
};

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Body | null;
  const current = body?.current;
  const next = body?.new;

  if (!current || !next) {
    return NextResponse.json(
      { error: "Body must include { current, new }." },
      { status: 400 },
    );
  }
  if (current === next) {
    return NextResponse.json(
      { error: "New password must differ from current." },
      { status: 400 },
    );
  }

  const result = await updatePassword(session.user.id, current, next);

  if (!result.ok) {
    const map = {
      not_found: { status: 404, message: "User no longer exists." },
      wrong_password: { status: 401, message: "Current password is incorrect." },
      weak_password: { status: 400, message: "New password must be at least 8 characters." },
    } as const;
    const m = map[result.reason];
    return NextResponse.json({ error: m.message }, { status: m.status });
  }

  // Invalidate current session so user re-logs in with new password.
  await signOut({ redirect: false });

  return NextResponse.json({ ok: true, message: "Password updated. Please sign in again." });
}
