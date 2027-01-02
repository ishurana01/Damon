import { getAuthenticatedUser } from "./auth.js";
import {askPersonalRepository,} from "./personal-rag.js";
import {deleteRepository,verifyDeletion,} from "./deletion.js";

import {
  ingestRepository,
  verifyRepository,
  IngestError,
} from "./ingest.js";

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

async function readJson(request) {
  const type =
    request.headers.get("Content-Type") || "";

  if (
    type.split(";")[0].trim().toLowerCase()
      !== "application/json"
  ) {
    throw new IngestError(
      "JSON request required.", 415
    );
  }

  if (!request.body) {
    throw new IngestError(
      "Missing request body.", 400
    );
  }

  let size = 0;
  let text = "";

  const decoder = new TextDecoder();

  for await (const chunk of request.body) {
    size += chunk.byteLength;

    if (size > 2048) {
      throw new IngestError(
        "Request too large.", 413
      );
    }

    text += decoder.decode(chunk, {
      stream: true,
    });
  }

  try {
    return JSON.parse(text + decoder.decode());
  } catch {
    throw new IngestError("Invalid JSON.", 400);
  }
}

export async function handleRepositoryApi(request, env) {
  const url = new URL(request.url);
  const base = "/api/v2/repositories";

  if (
    url.pathname !== base &&
    !url.pathname.startsWith(base + "/")
  ) {
    return null;
  }

  try {
    const user = await getAuthenticatedUser(request, env);

    if (!user) {
      return json({ detail: "Sign in required." }, 401);
    }
    const deleteMatch = url.pathname.match(
  /^\/api\/v2\/repositories\/([0-9a-f-]{36})(\/delete\/verify)?$/
);

if (deleteMatch) {
  const [, repositoryId, confirmPath] = deleteMatch;

  const expectedMethod =
    confirmPath ? "POST" : "DELETE";

  if (request.method !== expectedMethod) {
    return json({
      detail: "Method not allowed."
    }, 405);
  }

  if (
    !env.APP_ORIGIN ||
    request.headers.get("Origin") !== env.APP_ORIGIN ||
    url.origin !== env.APP_ORIGIN
  ) {
    return json({
      detail: "Cross-origin request denied."
    }, 403);
  }

  const rate = await env.CHAT_RATE.limit({
    key: (
      confirmPath
        ? "v2-delete-verify:"
        : "v2-delete-start:"
    ) + user.id,
  });

  if (!rate.success) {
    return json({
      detail: "Please wait a minute."
    }, 429);
  }

  const result = confirmPath
    ? await verifyDeletion(
        env, user.id, repositoryId
      )
    : await deleteRepository(
        env, user.id, repositoryId
      );

  return json(
    result,
    result.status === "deleted" ? 200 : 202
  );
}
    // List the signed-in user's repositories
    if (
      request.method === "GET" &&
      url.pathname === base
    ) {
      const { results } = await env.DB.prepare(`
        SELECT id AS repository_id,
               repository_url,
               repository_name,
               commit_sha,
               status,
               total_files,
               total_lines,
               total_chunks
        FROM repositories
        WHERE user_id = ?
        ORDER BY created_at DESC
      `).bind(user.id).all();

      return json(results);
    }
    // Personal repository details and RAG chat

const detailMatch = url.pathname.match(
  /^\/api\/v2\/repositories\/([0-9a-f-]{36})\/(stats|files|file|chat)$/
);

if (detailMatch) {
  const [, repositoryId, action] = detailMatch;

  // Check allowed HTTP method
  const expectedMethod =
    action === "chat" ? "POST" : "GET";

  if (request.method !== expectedMethod) {
    return json({
      detail: "Method not allowed."
    }, 405);
  }

  // Verify origin for authenticated chat
  if (
    action === "chat" &&
    (
      !env.APP_ORIGIN ||
      request.headers.get("Origin") !== env.APP_ORIGIN ||
      url.origin !== env.APP_ORIGIN
    )
  ) {
    return json({
      detail: "Cross-origin request denied."
    }, 403);
  }

  // Verify repository ownership
  const repository = await env.DB.prepare(`
    SELECT id AS repository_id,
           repository_url,
           repository_name,
           commit_sha,
           status,
           total_files,
           total_lines,
           total_chunks
    FROM repositories
    WHERE id = ? AND user_id = ?
  `).bind(
    repositoryId,
    user.id
  ).first();

  if (!repository) {
    return json({
      detail: "Repository not found."
    }, 404);
  }

  // Repository statistics
  if (action === "stats") {
    return json(repository);
  }

  if (repository.status !== "ready") {
    return json({
      detail: "Repository is not ready."
    }, 409);
  }

  // List source files
  if (action === "files") {
    const { results } = await env.DB.prepare(`
      SELECT file_path, language,
             total_lines, size_bytes
      FROM repository_files
      WHERE repository_id = ?
      ORDER BY file_path
    `).bind(repositoryId).all();

    return json(
      results.map((file) => ({
        ...file,
        file_name: file.file_path.split("/").pop(),
      }))
    );
  }

  // Read a specific source file
  if (action === "file") {
    const path = url.searchParams.get("path");

    if (!path || path.length > 2048) {
      return json({
        detail: "Invalid file path."
      }, 400);
    }

    const file = await env.DB.prepare(`
      SELECT file_path, language,
             content, total_lines, size_bytes
      FROM repository_files
      WHERE repository_id = ?
        AND file_path = ?
    `).bind(repositoryId, path).first();

    if (!file) {
      return json({
        detail: "File not found."
      }, 404);
    }

    return json({
      ...file,
      file_name: file.file_path.split("/").pop(),
    });
  }

  // Ask a repository-specific question
  if (action === "chat") {
    const body = await readJson(request);

    const question = body?.question;

    if (
      typeof question !== "string" ||
      !question.trim() ||
      question.length > 500
    ) {
      return json({
        detail: "Enter a question between 1 and 500 characters."
      }, 400);
    }

    if (
      body.follow_up !== undefined &&
      body.follow_up !== false
    ) {
      return json({
        detail: "Conversation memory is not available yet."
      }, 400);
    }

    // Per-user chat rate limit
    const rate = await env.CHAT_RATE.limit({
      key: "v2-chat:" + user.id,
    });

    if (!rate.success) {
      return json({
        detail: "Too many questions. Please wait a minute."
      }, 429);
    }

    // Separate global V2 daily quota
    const quota = env.DEMO_QUOTA.get(
      env.DEMO_QUOTA.idFromName("damon-v2-global")
    );

    const reserved = await quota.fetch(
      "https://quota.internal/reserve",
      { method: "POST" }
    );

    if (reserved.status === 429) {
      return json({
        detail: "V2 daily chat quota exhausted."
      }, 429);
    }

    if (!reserved.ok) {
      return json({
        detail: "Quota service unavailable."
      }, 503);
    }

    return json(
      await askPersonalRepository(
        env,
        user.id,
        repositoryId,
        question.trim()
      )
    );
  }
}

    if (request.method === "POST") {
      // Reject cross-origin mutations
      if (
        !env.APP_ORIGIN ||
        request.headers.get("Origin") !== env.APP_ORIGIN ||
        url.origin !== env.APP_ORIGIN
      ) {
        return json({
          detail: "Cross-origin request denied."
        }, 403);
      }

      // Import a new repository
      if (url.pathname === base + "/index") {
        const body = await readJson(request);

        const rate = await env.CHAT_RATE.limit({
          key: "v2-ingest:" + user.id,
        });

        if (!rate.success) {
          return json({
            detail: "Please wait a minute."
          }, 429);
        }

        const result = await ingestRepository(
          env,
          user.id,
          body?.repository_url
        );

        return json(result, 202);
      }

      // Verify indexing completion
      const match = url.pathname.match(
        /^\/api\/v2\/repositories\/([0-9a-f-]{36})\/verify$/
      );

      if (match) {
        const rate = await env.CHAT_RATE.limit({
          key: "v2-verify:" + user.id,
        });

        if (!rate.success) {
          return json({
            detail: "Please wait a minute."
          }, 429);
        }

        return json(
          await verifyRepository(
            env, user.id, match[1]
          )
        );
      }
    }

    return json({
      detail: "Endpoint not found."
    }, 404);
  } catch (error) {
    if (error instanceof IngestError) {
      return json({
        detail: error.message
      }, error.status);
    }

    console.error(
      "V2 repository API failed:",
      error.message
    );

    return json({
      detail: "Repository service unavailable."
    }, 503);
  }
}