import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe NextAuth config — used by `proxy.ts` which runs on the edge runtime
 * and cannot import Node-only modules (Supabase, node:crypto scrypt, etc.).
 *
 * The Credentials provider lives in `src/auth.ts` (Node runtime).
 */
export const authConfig = {
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  providers: [],
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const path = nextUrl.pathname;
      const isAdminUi = path.startsWith("/admin");
      const isAdminApi = path.startsWith("/api/admin");
      const isProtected = isAdminUi || isAdminApi;

      if (!isProtected) return true;

      if (!auth?.user) {
        // For UI routes, redirect to /login. For API routes, deny.
        if (isAdminUi) {
          const url = new URL("/login", nextUrl);
          url.searchParams.set("next", path);
          return Response.redirect(url);
        }
        return false;
      }

      if (auth.user.role !== "admin") {
        if (isAdminUi) {
          return Response.redirect(new URL("/", nextUrl));
        }
        return false;
      }

      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      if (typeof token.id === "string") {
        session.user.id = token.id;
      }
      if (token.role === "admin" || token.role === "user") {
        session.user.role = token.role;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
