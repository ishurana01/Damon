import { handlePublicApi } from "./public.js";
import { handleAuthApi } from "./auth.js";
import { handleRepositoryApi } from "./repositories.js";

export { DemoQuota } from "./quota.js";

export default {
  async fetch(request, env) {
    const authResponse = await handleAuthApi(
      request,
      env
    );

    if (authResponse) {
      return authResponse;
    }

    const repositoryResponse = await handleRepositoryApi(
      request,
      env
    );

    if (repositoryResponse) {
      return repositoryResponse;
    }

    const response = await handlePublicApi(
      request,
      env
    );

    if (response) {
      return response;
    }

    if (
      new URL(request.url).pathname.startsWith("/api/")
    ) {
      return Response.json(
        { detail: "Endpoint not found." },
        { status: 404 }
      );
    }

    return env.ASSETS.fetch(request);
  },
};