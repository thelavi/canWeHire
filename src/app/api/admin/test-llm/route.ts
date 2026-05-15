import { NextResponse } from "next/server";
import Groq from "groq-sdk";
import { getConfig } from "@/lib/config-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KEY_CANDIDATES = ["grok_api_key", "groq_api_key"];

export async function GET() {
  let apiKey: string | null = null;
  let foundUnder: string | null = null;

  for (const candidate of KEY_CANDIDATES) {
    const v = await getConfig(candidate);
    if (v) {
      apiKey = v;
      foundUnder = candidate;
      break;
    }
  }

  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: `No key found in app_config. Tried: ${KEY_CANDIDATES.join(", ")}` },
      { status: 404 },
    );
  }

  try {
    const client = new Groq({ apiKey });
    const start = Date.now();
    const response = await client.chat.completions.create({
      model: "llama-3.1-8b-instant",
      max_tokens: 8,
      messages: [{ role: "user", content: "Reply with the single word: pong" }],
    });
    const elapsedMs = Date.now() - start;
    const text = response.choices[0]?.message?.content ?? "";

    return NextResponse.json({
      ok: true,
      keyName: foundUnder,
      model: "llama-3.1-8b-instant",
      elapsedMs,
      response: text.trim(),
      usage: response.usage,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "LLM call failed.";
    const status =
      error instanceof Error && /401|unauthor/i.test(error.message) ? 401 : 500;
    return NextResponse.json(
      { ok: false, keyName: foundUnder, error: message },
      { status },
    );
  }
}
