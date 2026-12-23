import snapshot from "./snapshot.json";
import { askRepository } from "./rag.js";

const repository = {
  repository_id: snapshot.repository_id,
  repository_name: snapshot.repository_name,
  repository_url: snapshot.repository_url,
  commit_sha: snapshot.commit_sha,
  total_files: snapshot.total_files,
  total_lines: snapshot.total_lines,
  total_chunks: snapshot.total_chunks,
  collection_name: "damon-code",
};

const filesByPath = new Map(
  snapshot.files.map((file) => [file.file_path, file])
);

function fileInfo(file) {
  const name = file.file_path.split("/").pop();

  return {
    file_path: file.file_path,
    file_name: name,
    language: name.includes(".")
      ? name.split(".").pop()
      : "text",
    total_lines: file.total_lines,
    size_bytes: new TextEncoder()
      .encode(file.content).length,
  };
}

function error(detail, status) {
  return Response.json({ detail }, { status });
}

export async function handlePublicApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (
    !path.startsWith("/api/") ||
    path.startsWith("/api/dev/")
  ) {
    return null;
  }

  const repoPath =
    `/api/repositories/${repository.repository_id}`;

  if (
    path === "/api/health" &&
    request.method === "GET"
  ) {
    return Response.json({
      status: "online",
      service: "Damon Cloud API",
      mode: "public-demo",
    });
  }

  if (
    path === "/api/repositories" &&
    request.method === "GET"
  ) {
    return Response.json([repository]);
  }

  if (
    path === repoPath + "/stats" &&
    request.method === "GET"
  ) {
    return Response.json(repository);
  }

  if (
    path === repoPath + "/files" &&
    request.method === "GET"
  ) {
    return Response.json(
      snapshot.files.map(fileInfo)
    );
  }

  if (
    path === repoPath + "/file" &&
    request.method === "GET"
  ) {
    const file = filesByPath.get(
      url.searchParams.get("path")
    );

    if (!file) {
      return error("File not found.", 404);
    }

    return Response.json({
      ...fileInfo(file),
      content: file.content,
    });
  }

  if (path === "/api/repositories/index") {
    return error(
      "Repository indexing is available in the local version.",
      403
    );
  }

  if (
    path === "/api/chat" &&
    request.method === "POST"
  ) {
    // Temporary local testing gate.
    // Public access will be enabled after rate limiting.
    if (env.ENABLE_AI_SMOKE_TEST !== "true") {
      return error("Public chat is not enabled yet.", 503);
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return error("Invalid JSON body.", 400);
    }

    if (
      body?.repository_id !== repository.repository_id
    ) {
      return error("Repository not found.", 404);
    }

    if (body.follow_up === true) {
      return error(
        "Follow-up mode is not supported in the public demo.",
        400
      );
    }

    if (
      typeof body.question !== "string" ||
      !body.question.trim() ||
      body.question.length > 500
    ) {
      return error(
        "Enter a question between 1 and 500 characters.",
        400
      );
    }

    try {
      const result = await askRepository(
        env,
        body.question.trim()
      );

      return Response.json({
        ...result,
        session_id: null,
      });
    } catch (e) {
      console.error(e);

      return error(
        "Cloud AI service temporarily unavailable.",
        503
      );
    }
  }

  return error("Endpoint not found.", 404);
}