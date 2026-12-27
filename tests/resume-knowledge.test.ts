import { expect, it, vi } from "vitest";
import { chatContext, loadResumeKnowledge, resumeSummary } from "@/lib/resume-knowledge";

vi.mock("@/lib/supabase-vector-store", () => ({
  isSupabaseVectorStoreConfigured: () => true,
  listResumeChunks: async () => [
    { title: "Frontend", content: "React UI", tags: ["TypeScript"], source: "personal.pdf" },
    { title: "Backend", content: "SpringBoot with JPA", tags: ["Hibernate"] },
  ],
}));

it("returns skills across stored profiles without publishing raw rows", async () => {
  const { sections } = await loadResumeKnowledge();
  expect(resumeSummary(sections)).toEqual({
    count: 2, skills: expect.arrayContaining(["react", "typescript", "spring boot", "jpa", "hibernate"]),
  });
});

it("prioritizes the recruiter's question over JD keywords in a limited chat context", async () => {
  const { sections } = await loadResumeKnowledge();
  const text = chatContext(sections, "Experience with JPA?", "Frontend React TypeScript", 32);
  expect(text).toContain("SpringBoot with JPA");
  expect(text.length).toBeLessThanOrEqual(32);
});
