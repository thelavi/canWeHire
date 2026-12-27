import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  upsert: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  selected: vi.fn(),
  range: vi.fn(),
  rpc: vi.fn(),
  embeddings: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({ order: () => ({ range: mocks.range }) }),
      upsert: mocks.upsert,
      update: mocks.update,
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
    const query = { eq: mocks.eq, select: mocks.selected };
    mocks.update.mockReturnValue(query);
    mocks.eq.mockReturnValue(query);
    mocks.selected.mockResolvedValue({ data: [{ id: existing.id }], error: null });
    mocks.rpc.mockResolvedValue({ data: [], error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("preserves existing custom content and tags the new model when reindexing", async () => {
    expect(await indexResumeChunks()).toBe(1);
    expect(mocks.embeddings).toHaveBeenCalledWith([expect.stringContaining(existing.content)]);
    expect(mocks.update).toHaveBeenCalledWith({
      embedding: expect.any(String),
      embedding_model: "supabase/gte-small-chunked-v1",
    });
    expect(mocks.eq).toHaveBeenCalledWith("id", existing.id);
    expect(mocks.eq).toHaveBeenCalledWith("updated_at", existing.updated_at);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("does not recreate deleted rows or overwrite a newer revision", async () => {
    mocks.selected.mockResolvedValue({ data: [], error: null });
    await expect(indexResumeChunks()).rejects.toThrow("changed during reindexing");
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("seeds an empty table without overriding concurrent inserts", async () => {
    mocks.range.mockResolvedValue({ data: [], error: null });
    mocks.upsert.mockReturnValue({ select: mocks.selected });
    mocks.embeddings.mockImplementation(async (texts: string[]) => texts.map(() => vector));
    await indexResumeChunks();
    expect(mocks.upsert).toHaveBeenCalledWith(expect.any(Array), { onConflict: "id", ignoreDuplicates: true });
  });

  it("does not write anything if re-embedding fails", async () => {
    mocks.embeddings.mockRejectedValue(new Error("unavailable"));
    await expect(indexResumeChunks()).rejects.toThrow("unavailable");
    expect(mocks.update).not.toHaveBeenCalled();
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
