
import { IngestError } from "./ingest.js";

const RETRY_DELAY = 15000;

async function ownedRepository(env, userId, id) {
  const repo = await env.DB.prepare(`
    SELECT id, repository_name, status, total_chunks,
           deletion_origin, deletion_mutation_id,
           deletion_submitted_at
    FROM repositories
    WHERE id = ? AND user_id = ?
  `).bind(id, userId).first();

  if (!repo) {
    throw new IngestError("Repository not found.", 404);
  }

  return repo;
}

async function chunkIds(env, repo) {
  const { results } = await env.DB.prepare(`
    SELECT id FROM repository_chunks
    WHERE repository_id = ?
  `).bind(repo.id).all();

  if (results.length !== repo.total_chunks) {
    throw new IngestError(
      "Chunk count mismatch. Cleanup paused.", 503
    );
  }

  return results.map(row => row.id);
}

function pending(repo, message) {
  return {
    repository_id: repo.id,
    repository_name: repo.repository_name,
    status: "deleting",
    detail: message,
  };
}

async function finishDeletion(env, userId, repo) {
  const result = await env.DB.prepare(`
    DELETE FROM repositories
    WHERE id = ? AND user_id = ?
      AND status = 'deleting'
      AND deletion_mutation_id IS ?
  `).bind(
    repo.id,
    userId,
    repo.deletion_mutation_id
  ).run();

  if (!result.meta.changes) {
    throw new IngestError(
      "Deletion state changed. Refresh and retry.", 409
    );
  }

  return {
    repository_id: repo.id,
    repository_name: repo.repository_name,
    status: "deleted",
  };
}

export async function deleteRepository(env, userId, id) {
  let repo = await ownedRepository(env, userId, id);

  if (repo.status === "ready" || repo.status === "failed") {
    await env.DB.prepare(`
      UPDATE repositories
      SET deletion_origin = status,
          status = 'deleting',
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND user_id = ?
        AND status IN ('ready', 'failed')
    `).bind(id, userId).run();

    repo = await ownedRepository(env, userId, id);
  }

  if (repo.status !== "deleting") {
    throw new IngestError(
      "Wait for indexing to finish before deleting.", 409
    );
  }

  const ids = await chunkIds(env, repo);

  if (!ids.length) {
    return finishDeletion(env, userId, repo);
  }

  if (
    repo.deletion_mutation_id &&
    Date.now() - repo.deletion_submitted_at < RETRY_DELAY
  ) {
    return pending(
      repo, "Vector deletion already submitted."
    );
  }

  const deletion =
    await env.VECTORIZE_V2.deleteByIds(ids);

  if (
    typeof deletion?.mutationId !== "string" ||
    !deletion.mutationId
  ) {
    throw new IngestError(
      "Vector deletion receipt unavailable. Retry deletion.",
      503
    );
  }

  await env.DB.prepare(`
    UPDATE repositories
    SET deletion_mutation_id = ?,
        deletion_submitted_at = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND user_id = ?
      AND status = 'deleting'
      AND deletion_mutation_id IS ?
  `).bind(
    deletion.mutationId,
    Date.now(),
    id,
    userId,
    repo.deletion_mutation_id
  ).run();

  return pending(
    repo,
    "Vector deletion submitted. Verify cleanup shortly."
  );
}

export async function verifyDeletion(env, userId, id) {
  const repo = await ownedRepository(env, userId, id);

  if (repo.status !== "deleting") {
    throw new IngestError(
      "Deletion has not started.", 409
    );
  }

  const ids = await chunkIds(env, repo);

  if (!ids.length) {
    return finishDeletion(env, userId, repo);
  }

  if (!repo.deletion_mutation_id) {
    return pending(
      repo, "Deletion receipt missing. Retry deletion."
    );
  }

  if (repo.deletion_origin === "failed") {
    const info = await env.VECTORIZE_V2.describe();

    if (
      info.processedUpToMutation !==
      repo.deletion_mutation_id
    ) {
      return pending(
        repo,
        "Awaiting deletion confirmation. Retry deletion if it remains pending."
      );
    }
  } else if (repo.deletion_origin !== "ready") {
    throw new IngestError(
      "Unknown deletion origin. Cleanup paused.", 503
    );
  }

  for (let start = 0; start < ids.length; start += 50) {
    const batch = ids.slice(start, start + 50);

    const remaining =
      await env.VECTORIZE_V2.getByIds(batch);

    if (!Array.isArray(remaining)) {
      throw new IngestError(
        "Invalid vector lookup response.", 503
      );
    }

    if (remaining.length) {
      return pending(
        repo, "Vector cleanup still in progress."
      );
    }
  }

  return finishDeletion(env, userId, repo);
}