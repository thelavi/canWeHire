import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);

export default auth;

export const config = {
  matcher: [
    "/admin/:path*",
    "/api/admin/:path*",
    "/api/chunks/:path*",
    "/api/chunks",
    "/api/index-resume",
  ],
};
