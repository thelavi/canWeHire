import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EMBEDDING_DIMS,
  MAX_SEGMENT_CHARS,
  combineEmbeddings,
  isEmbedding,
  splitEmbeddingText,
} from "@/lib/embedding-math";

function vector(dim = 0): number[] {
  return Array.from({ length: EMBEDDING_DIMS }, (_, index) => index === dim ? 1 : 0);
}

describe("embedding math", () => {
  it("splits long input without truncating non-whitespace text", () => {
    const text = "React TypeScript and frontend performance ".repeat(200).trim();
    const parts = splitEmbeddingText(text);
    expect(parts.every((part) => part.length <= MAX_SEGMENT_CHARS)).toBe(true);
    expect(parts.join(" ")).toBe(text);
  });

  it("combines segments into a unit-normalized 384-dimension vector", () => {
    const result = combineEmbeddings([vector(0), vector(1)], [2, 1]);
    expect(result.length).toBe(384);
    expect(result[0]).toBeCloseTo(2 / Math.sqrt(5));
    expect(Math.hypot(...result)).toBeCloseTo(1);
  });

  it("rejects invalid vectors and empty input", () => {
    expect(isEmbedding([1, 2])).toBe(false);
    expect(isEmbedding(Array(384).fill(NaN))).toBe(false);
    expect(isEmbedding(Array(384).fill(0))).toBe(false);
    expect(() => splitEmbeddingText("   ")).toThrow();
  });
});

describe("Supabase embedding client", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.resetModules();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("SUPABASE_URL", "https://example.invalid");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-server-key");
    vi.stubEnv("EMBEDDING_FUNCTION_SECRET", "test-secret");
    fetchMock.mockImplementation(async (_url, options) => {
      const { inputs } = JSON.parse(options.body);
      return Response.json({ model: "gte-small", embeddings: inputs.map(() => vector()) });
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("batches at most four inputs and uses the dedicated server secret", async () => {
    const { createLocalEmbeddings } = await import("@/lib/local-embeddings");
    const result = await createLocalEmbeddings(["a", "b", "c", "d", "e"]);
    expect(result).toHaveLength(5);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe("https://example.invalid/functions/v1/embed");
    expect(fetchMock.mock.calls[0][1].headers["x-embedding-secret"]).toBe("test-secret");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).inputs).toHaveLength(4);
  });

  it("caches public demo embeddings only when explicitly requested", async () => {
    const { createLocalEmbeddings } = await import("@/lib/local-embeddings");
    await createLocalEmbeddings(["public demo"], { cache: true });
    await createLocalEmbeddings(["public demo"], { cache: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await createLocalEmbeddings(["private resume"]);
    await createLocalEmbeddings(["private resume"]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("rejects HTTP failures and incompatible dimensions", async () => {
    const { createLocalEmbedding } = await import("@/lib/local-embeddings");
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(createLocalEmbedding("test")).rejects.toThrow("503");
    fetchMock.mockResolvedValueOnce(Response.json({ model: "gte-small", embeddings: [[1]] }));
    await expect(createLocalEmbedding("test")).rejects.toThrow("invalid response");
  });

  it("does not call inference without configured server credentials", async () => {
    vi.stubEnv("EMBEDDING_FUNCTION_SECRET", "");
    const { createLocalEmbedding } = await import("@/lib/local-embeddings");
    await expect(createLocalEmbedding("test")).rejects.toThrow("not configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
