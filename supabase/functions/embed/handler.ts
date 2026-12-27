const MODEL = "gte-small";
const MAX_BATCH = 4;
const MAX_TEXT_LENGTH = 1200;
const encoder = new TextEncoder();

// The gateway permits server-to-server requests; this independent, dedicated
// secret authenticates the caller before any inference is performed.
async function authenticated(request: Request, expected: string | undefined): Promise<boolean> {
  const supplied = request.headers.get("x-embedding-secret");
  if (!expected || !supplied || supplied.length > 256) return false;
  const [a, b] = await Promise.all(
    [expected, supplied].map(async (value) =>
      new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))),
    ),
  );
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

export function createEmbedHandler(
  getSecret: () => string | undefined,
  embed: (text: string) => Promise<ArrayLike<number>>,
) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== "POST") {
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }
    if (!(await authenticated(request, getSecret()))) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    let inputs: unknown;
    try {
      ({ inputs } = await request.json());
    } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400 });
    }
    if (
      !Array.isArray(inputs) ||
      inputs.length < 1 ||
      inputs.length > MAX_BATCH ||
      inputs.some((text) => typeof text !== "string" || !text.trim() || text.length > MAX_TEXT_LENGTH)
    ) {
      return Response.json({ error: "Invalid embedding inputs" }, { status: 400 });
    }

    try {
      const embeddings: number[][] = [];
      // Keep CPU/memory predictable on the free Edge Functions tier.
      for (const text of inputs) {
        const result = await embed(text);
        const embedding = Array.from(result);
        if (embedding.length !== 384 || !embedding.every(Number.isFinite)) {
          throw new Error("Invalid model output");
        }
        embeddings.push(embedding);
      }
      return Response.json({ model: MODEL, embeddings });
    } catch {
      return Response.json({ error: "Embedding inference unavailable" }, { status: 503 });
    }
  };
}
