import { describe, expect, it, vi } from "vitest";
import { createEmbedHandler } from "../supabase/functions/embed/handler";

const secret = "test-only-secret";
function post(body: unknown, supplied?: string) {
  return new Request("http://localhost/functions/v1/embed", {
    method: "POST",
    headers: { "content-type": "application/json", ...(supplied ? { "x-embedding-secret": supplied } : {}) },
    body: JSON.stringify(body),
  });
}

describe("Edge embedding handler", () => {
  it("rejects missing/wrong secrets before loading a model", async () => {
    const model = vi.fn();
    const handle = createEmbedHandler(() => secret, model);
    expect((await handle(post({ inputs: ["valid"] }))).status).toBe(401);
    expect((await handle(post({ inputs: ["valid"] }, "wrong"))).status).toBe(401);
    expect(model).not.toHaveBeenCalled();
  });

  it("rejects bad batch sizes and overly long inputs", async () => {
    const model = vi.fn();
    const handle = createEmbedHandler(() => secret, model);
    expect((await handle(post({ inputs: Array(5).fill("word") }, secret))).status).toBe(400);
    expect((await handle(post({ inputs: ["a".repeat(1201)] }, secret))).status).toBe(400);
    expect((await handle(post({ inputs: [123] }, secret))).status).toBe(400);
    expect(model).not.toHaveBeenCalled();
  });

  it("returns a batch of 384-dimensional embeddings", async () => {
    const vector = Array.from({ length: 384 }, (_, index) => index === 0 ? 1 : 0);
    const model = vi.fn().mockResolvedValue(new Float32Array(vector));
    const handle = createEmbedHandler(() => secret, model);
    const response = await handle(post({ inputs: ["hello", "world"] }, secret));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ model: "gte-small", embeddings: [vector, vector] });
    expect(model).toHaveBeenCalledTimes(2);
  });

  it("fails cleanly when the model returns invalid output", async () => {
    const handle = createEmbedHandler(() => secret, async () => [1, 2]);
    expect((await handle(post({ inputs: ["hello"] }, secret))).status).toBe(503);
  });
});
