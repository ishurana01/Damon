import { handlePublicApi } from "./public.js";

export { DemoQuota } from "./quota.js";

export default {
  async fetch(request, env) {
    const response = await handlePublicApi(
      request,
      env
    );

    if (response) {
      return response;
    }

    if (
      new URL(request.url).pathname
        .startsWith("/api/")
    ) {
      return Response.json(
        { detail: "Endpoint not found." },
        { status: 404 }
      );
    }

    return env.ASSETS.fetch(request);
  },
};