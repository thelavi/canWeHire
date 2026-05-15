import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { exchangeCodeForTokens, fetchUserEmail } from "@/lib/google-auth";
import { upsertGoogleTokens } from "@/lib/oauth-tokens-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATE_COOKIE = "google_oauth_state";

function redirectWithStatus(
  request: Request,
  status: "ok" | "error",
  detail?: string,
): NextResponse {
  const url = new URL("/admin/tracker", request.url);
  url.searchParams.set("gmail", status);
  if (detail) url.searchParams.set("reason", detail);
  const response = NextResponse.redirect(url);
  // Clear state cookie either way.
  response.cookies.set({
    name: STATE_COOKIE,
    value: "",
    path: "/api/auth/google",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return redirectWithStatus(request, "error", "not_signed_in");
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");
  const errorParam = url.searchParams.get("error");

  if (errorParam) {
    return redirectWithStatus(request, "error", errorParam);
  }
  if (!code || !stateParam) {
    return redirectWithStatus(request, "error", "missing_code");
  }

  const stateCookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${STATE_COOKIE}=`))
    ?.split("=")[1];

  if (!stateCookie || stateCookie !== stateParam) {
    return redirectWithStatus(request, "error", "state_mismatch");
  }

  try {
    const tokens = await exchangeCodeForTokens(code, request.url);

    if (!tokens.refresh_token) {
      // Google omits refresh_token if user already granted; force prompt=consent
      // already set in connect route, so this is unexpected.
      return redirectWithStatus(request, "error", "no_refresh_token");
    }

    await upsertGoogleTokens({
      userId: session.user.id,
      refreshToken: tokens.refresh_token,
      accessToken: tokens.access_token,
      expiresInSeconds: tokens.expires_in,
      scope: tokens.scope,
    });

    // Best-effort: record connected Gmail address for display.
    const email = await fetchUserEmail(tokens.access_token).catch(() => null);
    if (email) {
      // Reuse app_config for now (cheap label store). Avoids new schema.
      // Per-user key: `gmail_email:<user_id>` — kept lowercase, encrypted.
      const { setConfig } = await import("@/lib/config-store");
      await setConfig(`gmail_email:${session.user.id}`, email, {
        description: "Connected Gmail account",
        isSecret: false,
      });
    }

    return redirectWithStatus(request, "ok");
  } catch (error) {
    const message = error instanceof Error ? error.message : "exchange_failed";
    return redirectWithStatus(request, "error", message.slice(0, 200));
  }
}
