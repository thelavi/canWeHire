import { expect, it } from "vitest";
import { newResumeChunks, resumeSegments } from "@/lib/resume-import";

function parse(text: string) {
  return resumeSegments(text).map(content => ({ id: "", content, source: "test.pdf" }));
}

it("adds only new bullets and preserves short skills and source", () => {
  const old = parse("React • TypeScript");
  const added = newResumeChunks(parse("REACT • Spring  Boot • Spring Boot • SQL"), old);
  expect(added.map(c => c.content)).toEqual(["Spring  Boot", "SQL"]);
  expect(added[0].source).toBe("test.pdf");
  expect(newResumeChunks(parse("SQL • Spring Boot • React"), [...old, ...added])).toEqual([]);
});

it("preserves edited chunks and generates stable IDs across reorderings", () => {
  const [row] = newResumeChunks(parse("Next.js"), []);
  expect(newResumeChunks(parse("Java • next.js"), [])[1].id).toBe(row.id);
  expect(newResumeChunks(parse("Next.js"), [{ ...row, content: "Edited" }])[0].id).not.toBe(row.id);
});

it("keeps long text and short trailing fragments", () => {
  const text = "Next.js ".repeat(225) + "SQL";
  expect(resumeSegments(text).join(" ")).toBe(text);
});

it("skips wording variants without dropping new metrics or technologies", () => {
  const old = parse("Reduced LCP by 61% • Built Spring Boot services");
  const added = newResumeChunks(parse(
    "I cut largest contentful paint (LCP) by 61 percent. • Developed Spring-Boot services • Reduced LCP by 40% • Built Spring Boot services with Kafka",
  ), old);
  expect(added.map(c => c.content)).toEqual(["Reduced LCP by 40%", "Built Spring Boot services with Kafka"]);
});
