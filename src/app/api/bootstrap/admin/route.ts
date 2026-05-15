import { NextResponse } from "next/server";
import { countUsers, createUser, findUserByEmail } from "@/lib/users-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * One-time admin bootstrap. Refuses once any admin already exists.
 * Guarded by BOOTSTRAP_TOKEN to prevent random callers from claiming admin.
 */
export async function POST(request: Request) {
  const expected = process.env.BOOTSTRAP_TOKEN;
  if (!expected) {
    return NextResponse.json(
      { error: "BOOTSTRAP_TOKEN not set on server." },
      { status: 500 },
    );
  }
  const provided = request.headers.get("x-bootstrap-token");
  if (provided !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const total = await countUsers();
  if (total > 0) {
    return NextResponse.json(
      { error: "Bootstrap closed: users already exist." },
      { status: 409 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    email?: string;
    password?: string;
    name?: string;
  } | null;

  if (!body?.email || !body?.password) {
    return NextResponse.json(
      { error: "Body must include { email, password }." },
      { status: 400 },
    );
  }

  const existing = await findUserByEmail(body.email);
  if (existing) {
    return NextResponse.json({ error: "Email already taken." }, { status: 409 });
  }

  const user = await createUser({
    email: body.email,
    password: body.password,
    name: body.name,
    role: "admin",
  });

  return NextResponse.json({
    ok: true,
    user: { id: user.id, email: user.email, role: user.role },
  });
}
