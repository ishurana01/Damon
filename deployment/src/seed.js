import snapshot from "./snapshot.json";
import { generateEmbeddings } from "./ai.js";

const BATCH_SIZE = 16;

export async function seedBatch(env, offset, repositoryId) {
  if (repositoryId !== snapshot.repository_id) {
    throw new Error("Snapshot mismatch");
  }

  if (
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset >= snapshot.chunks.length
  ) {
    throw new Error("Invalid batch offset");
  }

  const chunks = snapshot.chunks.slice(
    offset,
    offset + BATCH_SIZE
  );

  const texts = chunks.map(
    (chunk) => `File: ${chunk.file_path}\n${chunk.text}`
  );

  const embeddings = await generateEmbeddings(
    env.AI,
    texts
  );

  const vectors = chunks.map((chunk, index) => ({
    id: chunk.id,
    namespace: snapshot.repository_id,
    values: embeddings[index],
    metadata: {
      file_path: chunk.file_path,
      start_line: chunk.start_line,
      end_line: chunk.end_line,
    },
  }));

  const result = await env.VECTORIZE.upsert(vectors);

  return {
    status: "ok",
    processed: chunks.length,
    next_offset: offset + chunks.length,
    total_chunks: snapshot.chunks.length,
    mutation_id: result.mutationId,
  };
}