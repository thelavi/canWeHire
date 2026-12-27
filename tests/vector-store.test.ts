import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  upsert: vi.fn(),
  range: vi.fn(),
  rpc: vi.fn(),
  embeddings: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({ order: () => ({ range: mocks.range }) }),
      upsert: mocks.upsert,
    }),
    rpc: mocks.rpc,
  }),
}));
vi.mock("@/lib/local-embeddings", () => ({
  createLocalEmbeddings: mocks.embeddings,
  getEmbeddingModelName: () => "supabase/gte-small-chunked-v1",
}));

import { indexResumeChunks, searchResumeChunks } from "@/lib/supabase-vector-store";

const vector = [1, ...Array(383).fill(0)];
const existing = {
  id: "admin-edited-resume",
  title: "A custom title",
  content: "Current content edited by the admin",
  source: "manual",
  tags: ["react"],
  updated_at: "2026-12-01T00:00:00Z",
};

describe("vector index migration", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("SUPABASE_URL", "https://example.invalid");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-key");
    mocks.range.mockResolvedValue({ data: [existing], error: null });
    mocks.embeddings.mockResolvedValue([vector]);
    mocks.upsert.mockResolvedValue({ error: null });
    mocks.rpc.mockResolvedValue({ data: [], error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("preserves existing custom content and tags the new model when reindexing", async () => {
    expect(await indexResumeChunks()).toBe(1);
    expect(mocks.embeddings).toHaveBeenCalledWith([expect.stringContaining(existing.content)]);
    expect(mocks.upsert).toHaveBeenCalledWith(
      [expect.objectContaining({
        id: existing.id,
        title: existing.title,
        content: existing.content,
        embedding_model: "supabase/gte-small-chunked-v1",
      })],
      { onConflict: "id" },
    );
  });

  it("does not write anything if re-embedding fails", async () => {
    mocks.embeddings.mockRejectedValue(new Error("unavailable"));
    await expect(indexResumeChunks()).rejects.toThrow("unavailable");
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("uses a versioned search instead of comparing incompatible vectors", async () => {
    await searchResumeChunks(vector);
    expect(mocks.rpc).toHaveBeenCalledWith(
      "match_resume_chunks_v2",
      expect.objectContaining({ query_model: "supabase/gte-small-chunked-v1" }),
    );
  });
});
