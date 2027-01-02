import { parseGitHubUrl, fetchRepository } from "./github.js";
import { chunkRepository } from "./chunking.js";
import { generateEmbeddings } from "./ai.js";

export class IngestError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function ingestRepository(env, userId, input) {
  let parsed;

  try {
    parsed = parseGitHubUrl(input);
  } catch (e) {
    throw new IngestError(e.message, 400);
  }

  const id = crypto.randomUUID();
  const db = env.DB;

  // Reserve a repository slot
  const created = await db.prepare(`
    INSERT INTO repositories
      (id, user_id, repository_url, repository_name, status)
    SELECT ?, ?, ?, ?, 'indexing'
    WHERE (
      SELECT COUNT(*) FROM repositories WHERE user_id = ?
    ) < 3
    AND (
      SELECT COUNT(*) FROM repositories
    ) < 25
    ON CONFLICT(user_id, repository_url) DO NOTHING
  `).bind(
    id,
    userId,
    parsed.repository_url,
    parsed.repository_name,
    userId
  ).run();

  if (!created.meta.changes) {
    const existing = await db.prepare(`
      SELECT id FROM repositories
      WHERE user_id = ? AND repository_url = ?
    `).bind(
      userId,
      parsed.repository_url
    ).first();

    if (existing) {
      throw new IngestError(
        "Repository already exists.", 409
      );
    }

    throw new IngestError(
      "Repository limit reached.", 429
    );
  }

  try {
    // Fetch and chunk repository
    const repo = await fetchRepository(
      parsed.repository_url
    );

    const chunks = chunkRepository(id, repo.files);

    // Prepare source file inserts
    const statements = repo.files.map((file) =>
      db.prepare(`
        INSERT INTO repository_files
          (repository_id, file_path, language,
           content, total_lines, size_bytes)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(
        id,
        file.file_path,
        file.language,
        file.content,
        file.total_lines,
        file.size_bytes
      )
    );

    // Prepare chunk inserts
    for (const chunk of chunks) {
      statements.push(
        db.prepare(`
          INSERT INTO repository_chunks
            (id, repository_id, file_path,
             start_line, end_line, text)
          VALUES (?, ?, ?, ?, ?, ?)
        `).bind(
          chunk.id,
          id,
          chunk.file_path,
          chunk.start_line,
          chunk.end_line,
          chunk.text
        )
      );
    }

    // Update repository metadata
    statements.push(
      db.prepare(`
        UPDATE repositories
        SET commit_sha = ?,
            total_files = ?,
            total_lines = ?,
            total_chunks = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ?
          AND status = 'indexing'
      `).bind(
        repo.commit_sha,
        repo.total_files,
        repo.total_lines,
        chunks.length,
        id,
        userId
      )
    );

    // Atomic database transaction
    await db.batch(statements);

    // Generate embeddings
    const vectors = [];

    for (
      let start = 0;
      start < chunks.length;
      start += 16
    ) {
      const batch = chunks.slice(start, start + 16);

      const embeddings = await generateEmbeddings(
        env.AI,
        batch.map((chunk) => chunk.text)
      );

      for (let i = 0; i < batch.length; i++) {
        vectors.push({
          id: batch[i].id,
          namespace: id,
          values: embeddings[i],
        });
      }
    }

    // Store vectors in V2 index only
    await env.VECTORIZE_V2.upsert(vectors);

    return {
      repository_id: id,
      repository_name: repo.repository_name,
      commit_sha: repo.commit_sha,
      total_files: repo.total_files,
      total_lines: repo.total_lines,
      total_chunks: chunks.length,
      status: "indexing",
    };
  } catch (error) {
    console.error(
      "Repository ingestion failed:",
      error.message
    );

    await db.prepare(`
      UPDATE repositories
      SET status = 'failed',
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND user_id = ?
        AND status = 'indexing'
    `).bind(id, userId).run();

    throw new IngestError(
      "Ingestion failed. Check the Worker logs.",
      502
    );
  }
}

export async function verifyRepository(env, userId, id) {
  const repo = await env.DB.prepare(`
    SELECT id AS repository_id,
           repository_name, status, total_chunks
    FROM repositories
    WHERE id = ? AND user_id = ?
  `).bind(id, userId).first();

  if (!repo) {
    throw new IngestError("Repository not found.", 404);
  }

  if (repo.status !== "indexing" || !repo.total_chunks) {
    return repo;
  }

  const { results } = await env.DB.prepare(`
    SELECT id FROM repository_chunks
    WHERE repository_id = ?
  `).bind(id).all();

  if (results.length !== repo.total_chunks) {
    throw new IngestError(
      "Repository chunks are incomplete.", 503
    );
  }

  // Verify that vectors have become available
  for (
    let start = 0;
    start < results.length;
    start += 50
  ) {
    const ids = results
      .slice(start, start + 50)
      .map((row) => row.id);

    const vectors =
      await env.VECTORIZE_V2.getByIds(ids);

    const found = new Set(
      vectors.map((vector) => vector.id)
    );

    if (!ids.every((chunkId) => found.has(chunkId))) {
      return repo;
    }
  }

  // Mark repository ready
  await env.DB.prepare(`
    UPDATE repositories
    SET status = 'ready',
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND user_id = ?
      AND status = 'indexing'
  `).bind(id, userId).run();

  return await env.DB.prepare(`
    SELECT id AS repository_id,
           repository_name, status, total_chunks
    FROM repositories
    WHERE id = ? AND user_id = ?
  `).bind(id, userId).first();
}