const modelName = "Xenova/all-MiniLM-L6-v2";

type FeatureExtractionPipeline = (
  input: string | string[],
  options: { pooling: "mean"; normalize: boolean },
) => Promise<{
  data: Float32Array | number[];
  dims: number[];
}>;

let pipelinePromise: Promise<FeatureExtractionPipeline> | null = null;

async function getPipeline() {
  if (!pipelinePromise) {
    pipelinePromise = import("@xenova/transformers").then(async ({ env, pipeline }) => {
      env.allowLocalModels = true;
      env.allowRemoteModels = true;

      return pipeline("feature-extraction", modelName) as Promise<FeatureExtractionPipeline>;
    });
  }

  return pipelinePromise;
}

export async function createLocalEmbedding(text: string) {
  const extractor = await getPipeline();
  const output = await extractor(text, { pooling: "mean", normalize: true });

  return Array.from(output.data, Number);
}

export async function createLocalEmbeddings(texts: string[]) {
  const extractor = await getPipeline();

  return Promise.all(
    texts.map(async (text) => {
      const output = await extractor(text, { pooling: "mean", normalize: true });
      return Array.from(output.data, Number);
    }),
  );
}

export function getEmbeddingModelName() {
  return modelName;
}

