import {
  generateEmbeddings,
  generateAnswer,
} from "./ai.js";

import {
  FALLBACK,
  buildMessages,
  validateClaims,
} from "./rag.js";

export async function askPersonalRepository(
  env,
  userId,
  repositoryId,
  question
) {
  const start = performance.now();

  // Generate question embedding
  const [queryVector] = await generateEmbeddings(
    env.AI,
    [question]
  );

  // Search only the selected repository namespace
  const matches = await env.VECTORIZE_V2.query(
    queryVector,
    {
      topK: 10,
      namespace: repositoryId,
    }
  );

  const ids = [
    ...new Set(
      matches.matches.map((match) => match.id)
    ),
  ].slice(0, 10);

  let chunks = [];

  if (ids.length) {
    const placeholders = ids.map(() => "?").join(",");

    // Retrieve source text with ownership verification
    const { results } = await env.DB.prepare(`
      SELECT c.id,
             c.file_path,
             c.start_line,
             c.end_line,
             c.text
      FROM repository_chunks c
      JOIN repositories r
        ON r.id = c.repository_id
      WHERE r.id = ?
        AND r.user_id = ?
        AND r.status = 'ready'
        AND c.id IN (${placeholders})
    `).bind(
      repositoryId,
      userId,
      ...ids
    ).all();

    // Preserve semantic retrieval ranking
    const byId = new Map(
      results.map((chunk) => [chunk.id, chunk])
    );

    chunks = ids
      .map((id) => byId.get(id))
      .filter(Boolean)
      .slice(0, 8);
  }

  let result = {
    answer: FALLBACK,
    sources: [],
  };

  if (chunks.length) {
    const answer = await generateAnswer(
      env.AI,
      buildMessages(question, chunks)
    );

    result = validateClaims(answer, chunks);
  }

  return {
    ...result,
    session_id: null,
    response_time: Number(
      ((performance.now() - start) / 1000).toFixed(3)
    ),
  };
}
