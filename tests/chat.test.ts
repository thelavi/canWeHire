import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/chat/route";

const mocks = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn() }));
vi.mock("@/lib/supabase-vector-store", () => ({
  isSupabaseVectorStoreConfigured: () => true,
  listResumeChunks: mocks.list,
}));
vi.mock("@/lib/config-store", () => ({ getConfig: async () => "fake" }));
vi.mock("groq-sdk", () => ({
  default: class {
    chat = { completions: { create: mocks.create } };
  },
}));

async function chat(resumeText?: string) {
  return POST(new Request("http://localhost/api/chat", {
    method: "POST",
    body: JSON.stringify({ messages: [{ role: "user", content: "Backend?" }], resumeText }),
  }));
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.create.mockResolvedValue([]);
  mocks.list.mockResolvedValue([{ title: "Backend", content: "Saved Spring Boot work", tags: [] }]);
});

it("sends stored experience to chat without a hardcoded job title", async () => {
  expect((await chat()).status).toBe(200);
  const prompt = mocks.create.mock.calls[0][0].messages[0].content;
  expect(prompt).toContain("Saved Spring Boot work");
  expect(prompt).not.toContain("4+ years");
});

it("keeps custom chat separate from saved experience", async () => {
  expect((await chat("Custom Java work")).status).toBe(200);
  expect(mocks.list).not.toHaveBeenCalled();
  expect(mocks.create.mock.calls[0][0].messages[0].content).toContain("Custom Java work");
});

it("avoids sending stale information to chat during a database outage", async () => {
  mocks.list.mockRejectedValue(new Error("offline"));
  expect((await chat()).status).toBe(503);
  expect(mocks.create).not.toHaveBeenCalled();
});
