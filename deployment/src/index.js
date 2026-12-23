import { seedBatch } from "./seed.js";
import { askRepository } from "./rag.js";
import { handlePublicApi } from "./public.js";
import {
  GENERATION_MODEL,
  EMBEDDING_MODEL,
  generateAnswer,
  generateEmbeddings,
} from "./ai.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const apiResponse = await handlePublicApi(
    request,
    env
    );

    if (apiResponse) {
    return apiResponse;
    }

    if (
      url.pathname === "/api/health" &&
      request.method === "GET"
    ) {
      return Response.json({
        status: "ok",
        service: "Damon Cloud API",
        mode: "public-demo",
        ai_bound: Boolean(env.AI),
        ai_ready: false,
        version: "1.0.0",
      });
    }

    if (
      url.pathname === "/api/dev/ai-check" &&
      request.method === "POST" &&
      env.ENABLE_AI_SMOKE_TEST === "true"
    ) {
      try {
        const answer = await generateAnswer(env.AI, [
          {
            role: "system",
            content: "You are a concise programming assistant.",
          },
          {
            role: "user",
            content: "Explain vector embeddings in one sentence.",
          },
        ]);

        const vectors = await generateEmbeddings(env.AI, [
          "Damon is an AI codebase intelligence copilot.",
        ]);

        return Response.json({
          status: "ok",
          generation_model: GENERATION_MODEL,
          embedding_model: EMBEDDING_MODEL,
          answer,
          embedding_dimensions: vectors[0].length,
        });
      } catch (error) {
        console.error(error);

        return Response.json(
          { status: "error", error: "AI inference failed" },
          { status: 502 }
        );
      }
    }
    if (
  url.pathname === "/api/dev/vector-check" &&
  request.method === "GET" &&
  env.ENABLE_AI_SMOKE_TEST === "true"
) {
  try {
    const details = await env.VECTORIZE.describe();

    return Response.json({
      status: "ok",
      index: "damon-code",
      details,
    });
  } catch (error) {
    console.error(error);

    return Response.json(
      {
        status: "error",
        error: "Vectorize connection failed",
      },
      { status: 502 }
    );
  }
}
    if (
        url.pathname === "/api/dev/seed" &&
        request.method === "POST" &&
        env.ENABLE_AI_SMOKE_TEST === "true"
) {
  try {
            const offset = Number(
            url.searchParams.get("offset")
    );

            const repositoryId = url.searchParams.get(
            "repository_id"
    );

    const result = await seedBatch(
      env,
      offset,
      repositoryId
    );

    return Response.json(result);
  } catch (error) {
    console.error(error);

    return Response.json(
      {
        status: "error",
        error: "Batch ingestion failed",
      },
      { status: 500 }
    );
  }
} 
   if (
  url.pathname === "/api/dev/rag-check" &&
  request.method === "POST" &&
  env.ENABLE_AI_SMOKE_TEST === "true"
) {
  let body;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  const question = body?.question;

  if (
    typeof question !== "string" ||
    !question.trim() ||
    question.length > 500
  ) {
    return Response.json(
      { error: "Provide a valid question" },
      { status: 400 }
    );
  }

  try {
    const result = await askRepository(
      env,
      question.trim()
    );

    return Response.json(result);
  } catch (error) {
    console.error(error);

    return Response.json(
      { error: "Cloud RAG request failed" },
      { status: 502 }
    );
  }
}  
    return Response.json(
      { error: "Endpoint not found" },
      { status: 404 }
    );
  },
};