import { NextResponse } from "next/server";
import {
  deleteConfig,
  getConfig,
  listConfigKeys,
  setConfig,
} from "@/lib/config-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Proxy (src/proxy.ts) gates /api/admin/* to authenticated admin sessions.
// Routes here trust the proxy decision and skip re-checking.

export async function GET(request: Request) {
  const url = new URL(request.url);
  const key = url.searchParams.get("key");

  try {
    if (key) {
      const value = await getConfig(key);
      if (value === null) {
        return NextResponse.json({ key, found: false }, { status: 404 });
      }
      return NextResponse.json({ key, value, found: true });
    }
    const keys = await listConfigKeys();
    return NextResponse.json({ keys });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to read config.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

type UpsertBody = {
  key?: string;
  value?: string;
  description?: string;
  isSecret?: boolean;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as UpsertBody;
    if (!body.key || typeof body.value !== "string") {
      return NextResponse.json(
        { error: "Body must include { key, value }." },
        { status: 400 },
      );
    }
    await setConfig(body.key, body.value, {
      description: body.description,
      isSecret: body.isSecret,
    });
    return NextResponse.json({ ok: true, key: body.key });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to write config.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const key = url.searchParams.get("key");
  if (!key) {
    return NextResponse.json({ error: "?key= required" }, { status: 400 });
  }

  try {
    await deleteConfig(key);
    return NextResponse.json({ ok: true, key });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete config.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
