export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (
      url.pathname === "/api/health" &&
      request.method === "GET"
    ) {
      return Response.json({
        status: "ok",
        service: "Damon Cloud API",
        mode: "public-demo",
        ai_ready: false,
        version: "1.0.0"
      });
    }

    return Response.json(
      { error: "Endpoint not found" },
      { status: 404 }
    );
  }
};