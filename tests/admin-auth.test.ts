import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), configured: vi.fn(), reindex: vi.fn() }));
vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/supabase-vector-store", () => ({
  isSupabaseVectorStoreConfigured: mocks.configured,
  indexResumeChunks: mocks.reindex,
}));
vi.mock("@/lib/local-embeddings", () => ({ getEmbeddingModelName: () => "supabase/gte-small-chunked-v1" }));

import { requireAdmin } from "@/lib/admin-auth";
import { POST } from "@/app/api/index-resume/route";
import { authConfig } from "@/auth.config";

describe("resume management authorization", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.configured.mockReturnValue(true);
    mocks.reindex.mockResolvedValue(24);
  });

  it("denies an unauthenticated request before touching the database", async () => {
    mocks.auth.mockResolvedValue(null);
    expect((await POST()).status).toBe(401);
    expect(mocks.reindex).not.toHaveBeenCalled();
  });

  it("denies a non-admin session", async () => {
    mocks.auth.mockResolvedValue({ user: { role: "user" } });
    expect((await POST()).status).toBe(403);
    expect(mocks.reindex).not.toHaveBeenCalled();
  });

  it("permits authenticated admins", async () => {
    mocks.auth.mockResolvedValue({ user: { role: "admin" } });
    expect(await requireAdmin()).toBeNull();
    const response = await POST();
    expect(response.status).toBe(200);
    expect((await response.json()).indexed).toBe(24);
  });

  it("protects all chunk and reindex paths at the proxy as well", () => {
    const authorized = authConfig.callbacks.authorized;
    for (const pathname of ["/api/chunks", "/api/chunks/item", "/api/chunks/upload", "/api/index-resume"]) {
      const response = authorized({
        auth: null,
        request: { nextUrl: { pathname } },
      } as Parameters<typeof authorized>[0]);
      expect(response).toBeInstanceOf(Response);
      expect((response as Response).status).toBe(401);
    }
  });
});
