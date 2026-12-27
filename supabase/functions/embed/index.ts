import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createEmbedHandler } from "./handler.ts";

let session: InstanceType<typeof Supabase.ai.Session> | undefined;
Deno.serve(createEmbedHandler(
  () => Deno.env.get("EMBEDDING_FUNCTION_SECRET"),
  async (text) => {
    session ??= new Supabase.ai.Session("gte-small");
    return await session.run(text, { mean_pool: true, normalize: true }) as ArrayLike<number>;
  },
));
