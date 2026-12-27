import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildKeywordResult, parseResumeSections } from "@/lib/matching";
import { resumeTextForMatching } from "@/data/resume-chunks";

const mocks = vi.hoisted(() => ({
  embed: vi.fn(),
  embedBatch: vi.fn(),
  configured: vi.fn(),
  search: vi.fn(),
  list: vi.fn(),
}));

vi.mock("@/lib/local-embeddings", () => ({
  createLocalEmbedding: mocks.embed,
  createLocalEmbeddings: mocks.embedBatch,
  getEmbeddingModelName: () => "supabase/gte-small-chunked-v1",
}));
vi.mock("@/lib/supabase-vector-store", () => ({
  isSupabaseVectorStoreConfigured: mocks.configured,
  searchResumeChunks: mocks.search,
  listResumeChunks: mocks.list,
  matchesToSections: (matches: Array<{ title: string; text: string; score: number }>) => matches,
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: () => ({ allowed: true }),
  getClientKey: () => "test",
}));

import { POST } from "@/app/api/match/route";

const jd = "We need a frontend engineer experienced with React, TypeScript, accessibility, testing and scalable production web applications.";
const vector = [1, ...Array(383).fill(0)];

function request(body: unknown) {
  return new Request("http://localhost/api/match", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("keyword fallback", () => {
  it("labels the method and ranks relevant real evidence above unrelated sections", () => {
    const result = buildKeywordResult(jd, parseResumeSections(
      "Frontend skills:\nReact and TypeScript accessibility testing\n\nOther:\nCooking and gardening",
    ));
    expect(result.model).toContain("not semantic");
    expect(result.confidence).toBe("Low");
    expect(result.sections[0].text).toContain("React");
    expect(result.matchedSkills).toContain("React");
    expect(result.score).toBeGreaterThan(0);
  });

  it("produces zero for no matching terms", () => {
    const result = buildKeywordResult(jd, [{ title: "Gardening", text: "Tulips and orchids" }]);
    expect(result.score).toBe(0);
  });
});

describe("match route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.embed.mockResolvedValue(vector);
    mocks.embedBatch.mockImplementation(async (sections: string[]) => sections.map(() => vector));
    mocks.configured.mockReturnValue(true);
    mocks.search.mockResolvedValue([{ title: "Frontend", text: "React and TypeScript", score: 83 }]);
    mocks.list.mockResolvedValue([{ title: "Skills", content: "React and TypeScript, testing", tags: ["testing"] }]);
  });

  it("reuses the indexed demo resume with no per-section inference", async () => {
    const response = await POST(request({ jobDescription: jd }));
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result.model).toContain("pgvector");
    expect(result.matchedSkills).toContain("Testing");
    expect(mocks.embed).toHaveBeenCalledTimes(1);
    expect(mocks.embedBatch).not.toHaveBeenCalled();
  });

  it("recognizes unchanged legacy-client demo resume as indexed", async () => {
    await POST(request({ jobDescription: jd, resumeText: resumeTextForMatching }));
    expect(mocks.search).toHaveBeenCalledTimes(1);
    expect(mocks.embedBatch).not.toHaveBeenCalled();
  });

  it("uses a pasted custom resume without querying the public index or caching it", async () => {
    const response = await POST(request({ jobDescription: jd, resumeText: "My work: React, TypeScript, accessibility." }));
    expect(response.status).toBe(200);
    expect(mocks.search).not.toHaveBeenCalled();
    expect(mocks.embedBatch).toHaveBeenCalledWith(expect.any(Array), { cache: false });
  });

  it("survives a missing or stale index by matching stored content directly", async () => {
    mocks.search.mockResolvedValue([]);
    const response = await POST(request({ jobDescription: jd }));
    expect((await response.json()).model).toContain("cosine similarity");
    expect(mocks.embedBatch).toHaveBeenCalledWith([expect.stringContaining("React and TypeScript, testing")], { cache: false });
  });

  it("uses saved backend evidence even when embeddings fail", async () => {
    mocks.embed.mockRejectedValue(new Error("offline"));
    mocks.list.mockResolvedValue([{ title: "Backend", content: "Spring Boot", tags: ["Hibernate"] }]);
    const response = await POST(request({ jobDescription: jd + " Spring-Boot and Hibernate" }));
    const result = await response.json();
    expect(result.matchedSkills.join(" ").toLowerCase()).toContain("spring boot");
    expect(result.matchedSkills).not.toContain("React");
  });

  it("does not substitute a demo for an unavailable profile", async () => {
    mocks.list.mockRejectedValue(new Error("offline"));
    expect((await POST(request({ jobDescription: jd }))).status).toBe(503);
  });

  it("returns a useful, labeled fallback when inference fails", async () => {
    mocks.embed.mockRejectedValue(new Error("402"));
    const response = await POST(request({ jobDescription: jd }));
    expect(response.status).toBe(200);
    expect((await response.json()).model).toContain("Keyword matching");
  });

  it("rejects malformed inputs and an explicitly empty resume", async () => {
    expect((await POST(request({ jobDescription: 123 }))).status).toBe(400);
    expect((await POST(request({ jobDescription: jd, resumeText: "" }))).status).toBe(400);
    expect(mocks.embed).not.toHaveBeenCalled();
  });
});
