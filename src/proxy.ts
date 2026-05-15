import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const REALM = 'Basic realm="canwehire-admin", charset="UTF-8"';

export function proxy(request: NextRequest) {
  const adminUser = process.env.ADMIN_USER ?? "admin";
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminPassword) {
    return new NextResponse(
      "ADMIN_PASSWORD env var not set. Refusing to expose admin surface.",
      { status: 503 },
    );
  }

  const expected = `Basic ${btoa(`${adminUser}:${adminPassword}`)}`;
  const provided = request.headers.get("authorization") ?? "";

  if (!safeEqual(provided, expected)) {
    return new NextResponse("Authentication required.", {
      status: 401,
      headers: {
        "WWW-Authenticate": REALM,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.next();
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return diff === 0;
}

export const config = {
  matcher: ["/admin/:path*", "/api/chunks/:path*", "/api/chunks", "/api/index-resume"],
};
