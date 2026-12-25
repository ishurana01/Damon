import { DurableObject } from "cloudflare:workers";

const DAILY_LIMIT = 25;

export class DemoQuota extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);

    this.sql = ctx.storage.sql;

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS quota (
        day TEXT PRIMARY KEY,
        used INTEGER NOT NULL
      )
    `);
  }

  async fetch(request) {
    if (request.method !== "POST") {
      return new Response("Method not allowed", {
        status: 405,
      });
    }

    const day = new Date()
      .toISOString()
      .slice(0, 10);

    const rows = this.sql.exec(`
      INSERT INTO quota (day, used)
      VALUES (?, 1)
      ON CONFLICT(day) DO UPDATE SET
        used = quota.used + 1
      WHERE quota.used < ?
      RETURNING used
    `, day, DAILY_LIMIT).toArray();

    if (!rows.length) {
      return Response.json(
        { allowed: false },
        { status: 429 }
      );
    }

    return Response.json({
      allowed: true,
      used: rows[0].used,
      limit: DAILY_LIMIT,
    });
  }
}

export async function reserveChat(request, env) {
  const key =
  request.headers.get("X-Damon-Client-IP") ||
  request.headers.get("CF-Connecting-IP") ||
  "anonymous";

  const rate = await env.CHAT_RATE.limit({ key });

  if (!rate.success) {
    return Response.json(
      {
        detail:
          "Too many questions. Please wait a minute.",
      },
      {
        status: 429,
        headers: { "Retry-After": "60" },
      }
    );
  }

  const id = env.DEMO_QUOTA.idFromName(
    "damon-global"
  );

  const quota = env.DEMO_QUOTA.get(id);

  const response = await quota.fetch(
    "https://quota.internal/reserve",
    { method: "POST" }
  );

  if (response.status === 429) {
    return Response.json(
      {
        detail:
          "Today's public demo quota is exhausted. Please try again tomorrow.",
      },
      { status: 429 }
    );
  }

  if (!response.ok) {
    throw new Error("Quota service unavailable");
  }

  return null;
}