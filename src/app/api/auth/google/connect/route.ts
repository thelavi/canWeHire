import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { buildConsentUrl } from "@/lib/google-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATE_COOKIE = "google_oauth_state";
const STATE_TTL_SECONDS = 600; // 10 min

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", "/api/auth/google/connect");
    return NextResponse.redirect(url);
  }

  let consentUrl: string;
  const state = randomBytes(24).toString("hex");

  try {
    consentUrl = await buildConsentUrl(request.url, state);
  } catch (error) {
    const message = error instanceof Error ? error.message : "OAuth not configured.";
    return NextResponse.json(
      {
        error:
          "Google OAuth not configured. Set google_oauth_client_id and google_oauth_client_secret in /admin/settings.",
        detail: message,
      },
      { status: 503 },
    );
  }

  const response = NextResponse.redirect(consentUrl);
  response.cookies.set({
    name: STATE_COOKIE,
    value: state,
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:",
    path: "/api/auth/google",
    maxAge: STATE_TTL_SECONDS,
  });
  return response;
}
