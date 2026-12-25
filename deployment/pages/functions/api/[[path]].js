export async function onRequest(context) {
  const { request, env } = context;

  try {
    const headers = new Headers(request.headers);

    headers.delete("X-Damon-Client-IP");

    headers.set(
      "X-Damon-Client-IP",
      request.headers.get("CF-Connecting-IP") ||
        "anonymous"
    );

    return await env.DAMON_API.fetch(
      new Request(request, { headers })
    );
  } catch (error) {
    console.error(error);

    return Response.json(
      {
        detail: "Damon backend is temporarily unavailable."
      },
      { status: 503 }
    );
  }
}