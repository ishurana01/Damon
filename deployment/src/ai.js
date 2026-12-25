export const GENERATION_MODEL =
  "@cf/qwen/qwen2.5-coder-32b-instruct";

export const EMBEDDING_MODEL =
  "@cf/baai/bge-small-en-v1.5";

export async function generateAnswer(ai, messages) {
  const result = await ai.run(GENERATION_MODEL, {
    messages,
    max_tokens: 512,
    temperature: 0.1,
  });

  const output =
    result?.response ??
    result?.choices?.[0]?.message?.content ??
    result;

  // Handle plain text responses
  if (typeof output === "string") {
    return output.trim();
  }

  // Handle structured JSON responses
  if (
    output &&
    typeof output === "object" &&
    Array.isArray(output.claims)
  ) {
    return JSON.stringify(output);
  }

  // Log unexpected response structure
  console.error("Unexpected AI response shape:", {
    keys: Object.keys(result ?? {}),
    responseType: typeof result?.response,
    outputKeys:
      output && typeof output === "object"
        ? Object.keys(output)
        : [],
  });

  throw new Error("Invalid generation response");
}

export async function generateEmbeddings(ai, texts) {
  const result = await ai.run(EMBEDDING_MODEL, {
    text: texts,
    pooling: "cls",
  });

  if (
    !Array.isArray(result.data) ||
    result.data.length !== texts.length ||
    result.data.some(
      (vector) =>
        !Array.isArray(vector) ||
        vector.length !== 384 ||
        !vector.every(Number.isFinite)
    )
  ) {
    throw new Error("Invalid embedding response");
  }

  return result.data;
}