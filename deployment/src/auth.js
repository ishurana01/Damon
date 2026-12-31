import {
  SignJWT,
  jwtVerify,
  createRemoteJWKSet
} from "jose";

const GOOGLE_ISSUERS = [
  "https://accounts.google.com",
  "accounts.google.com"
];

const GOOGLE_KEYS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);

const GOOGLE_AUTH =
  "https://accounts.google.com/o/oauth2/v2/auth";

const GOOGLE_TOKEN =
  "https://oauth2.googleapis.com/token";

const CALLBACK = "/api/auth/google/callback";

const FLOW_TTL = 600;
const SESSION_TTL = 7 * 24 * 60 * 60;

const encoder = new TextEncoder();

const seconds = () =>
  Math.floor(Date.now() / 1000);

const hex = (bytes) =>
  Array.from(
    bytes,
    (byte) => byte.toString(16).padStart(2, "0")
  ).join("");

const randomToken = () =>
  hex(crypto.getRandomValues(new Uint8Array(32)));

const sha256 = async (value) =>
  new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      encoder.encode(value)
    )
  );

const hashToken = async (token) =>
  hex(await sha256(token));

const base64url = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

function config(env, request) {
  const origin = new URL(env.APP_ORIGIN);

  if (
    origin.origin !== env.APP_ORIGIN ||
    (
      origin.protocol !== "https:" &&
      !(
        origin.protocol === "http:" &&
        origin.hostname === "localhost"
      )
    )
  ) {
    throw new Error("Invalid app origin");
  }

  if (new URL(request.url).origin !== origin.origin) {
    throw new Error("Origin mismatch");
  }

  if (
    !env.GOOGLE_CLIENT_ID ||
    !env.GOOGLE_CLIENT_SECRET ||
    !/^[a-f0-9]{64}$/i.test(
      env.AUTH_COOKIE_SECRET || ""
    ) ||
    !env.DB
  ) {
    throw new Error("Missing authentication settings");
  }

  const secure = origin.protocol === "https:";

  return {
    origin: origin.origin,
    secure,
    flowCookie: secure
      ? "__Host-damon_oauth"
      : "damon_oauth",
    sessionCookie: secure
      ? "__Host-damon_session"
      : "damon_session",
    signingKey: encoder.encode(
      env.AUTH_COOKIE_SECRET
    )
  };
}

function readCookie(request, name) {
  const cookies = (
    request.headers.get("Cookie") || ""
  ).split(";");

  const matches = cookies
    .map((item) => item.trim())
    .filter((item) =>
      item.startsWith(name + "=")
    );

  return matches.length === 1
    ? matches[0].slice(name.length + 1)
    : null;
}

function cookie(name, value, age, secure) {
  return (
    name + "=" + value +
    "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
    age +
    (secure ? "; Secure" : "")
  );
}

function headers() {
  return new Headers({
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "Vary": "Cookie"
  });
}

function json(body, status = 200, cookies = []) {
  const h = headers();

  for (const value of cookies) {
    h.append("Set-Cookie", value);
  }

  return Response.json(body, {
    status,
    headers: h
  });
}

function redirect(location, cookies = []) {
  const h = headers();

  h.set("Location", location);

  for (const value of cookies) {
    h.append("Set-Cookie", value);
  }

  return new Response(null, {
    status: 303,
    headers: h
  });
}

function validToken(token) {
  return (
    typeof token === "string" &&
    /^[a-f0-9]{64}$/.test(token)
  );
}

async function beginLogin(env, cfg) {
  const state = randomToken();
  const nonce = randomToken();
  const verifier = randomToken();

  const challenge = base64url(
    await sha256(verifier)
  );

  const flow = await new SignJWT({
    state,
    nonce,
    verifier
  })
    .setProtectedHeader({
      alg: "HS256",
      typ: "JWT"
    })
    .setIssuer("damon")
    .setAudience("damon-oauth")
    .setIssuedAt()
    .setExpirationTime(seconds() + FLOW_TTL)
    .sign(cfg.signingKey);

  const url = new URL(GOOGLE_AUTH);

  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: cfg.origin + CALLBACK,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account"
  }).toString();

  return redirect(url.toString(), [
    cookie(
      cfg.flowCookie,
      flow,
      FLOW_TTL,
      cfg.secure
    )
  ]);
}

async function readFlow(request, cfg) {
  const flow = readCookie(
    request,
    cfg.flowCookie
  );

  if (!flow || flow.length > 4096) {
    throw new Error("Invalid login state");
  }

  const { payload } = await jwtVerify(
    flow,
    cfg.signingKey,
    {
      algorithms: ["HS256"],
      issuer: "damon",
      audience: "damon-oauth",
      requiredClaims: ["exp", "iat"],
      maxTokenAge: "10m"
    }
  );

  if (
    !validToken(payload.state) ||
    !validToken(payload.nonce) ||
    !validToken(payload.verifier)
  ) {
    throw new Error("Invalid login state");
  }

  return payload;
}

async function exchangeCode(
  env,
  cfg,
  code,
  verifier,
  nonce
) {
  const response = await fetch(GOOGLE_TOKEN, {
    method: "POST",
    headers: {
      "Content-Type":
        "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: cfg.origin + CALLBACK,
      grant_type: "authorization_code",
      code_verifier: verifier
    }),
    redirect: "error",
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    throw new Error("Token exchange failed");
  }

  const tokens = await response.json();

  if (typeof tokens.id_token !== "string") {
    throw new Error("Missing identity token");
  }

  const { payload } = await jwtVerify(
    tokens.id_token,
    GOOGLE_KEYS,
    {
      algorithms: ["RS256"],
      issuer: GOOGLE_ISSUERS,
      audience: env.GOOGLE_CLIENT_ID,
      requiredClaims: [
        "sub",
        "exp",
        "iat",
        "nonce"
      ],
      maxTokenAge: "10m",
      clockTolerance: 10
    }
  );

  if (
    payload.nonce !== nonce ||
    (
      payload.azp !== undefined &&
      payload.azp !== env.GOOGLE_CLIENT_ID
    ) ||
    typeof payload.sub !== "string" ||
    !payload.sub ||
    typeof payload.email !== "string" ||
    !payload.email ||
    payload.email_verified !== true
  ) {
    throw new Error(
      "Google identity verification failed"
    );
  }

  return payload;
}

async function saveUser(env, identity) {
  await env.DB.prepare(`
    INSERT INTO users (
      id,
      google_sub,
      email,
      display_name,
      avatar_url
    )
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(google_sub)
    DO UPDATE SET
      email = excluded.email,
      display_name = excluded.display_name,
      avatar_url = excluded.avatar_url,
      updated_at = CURRENT_TIMESTAMP
  `)
    .bind(
      crypto.randomUUID(),
      identity.sub,
      identity.email,
      typeof identity.name === "string"
        ? identity.name
        : null,
      typeof identity.picture === "string"
        ? identity.picture
        : null
    )
    .run();

  const user = await env.DB.prepare(`
    SELECT id
    FROM users
    WHERE google_sub = ?
  `)
    .bind(identity.sub)
    .first();

  if (!user) {
    throw new Error("User account unavailable");
  }

  return user.id;
}

async function removeSession(request, env, cfg) {
  const token = readCookie(
    request,
    cfg.sessionCookie
  );

  if (!validToken(token)) {
    return;
  }

  await env.DB.prepare(`
    DELETE FROM auth_sessions
    WHERE token_hash = ?
  `)
    .bind(await hashToken(token))
    .run();
}

async function completeLogin(request, env, cfg) {
  const clearFlow = cookie(
    cfg.flowCookie,
    "",
    0,
    cfg.secure
  );

  try {
    const params =
      new URL(request.url).searchParams;

    const flow = await readFlow(request, cfg);

    if (
      params.get("state") !== flow.state ||
      params.has("error")
    ) {
      throw new Error("Invalid login state");
    }

    const code = params.get("code");

    if (!code || code.length > 4096) {
      throw new Error("Invalid authorization code");
    }

    const identity = await exchangeCode(
      env,
      cfg,
      code,
      flow.verifier,
      flow.nonce
    );

    const userId = await saveUser(env, identity);
    const token = randomToken();

    await removeSession(request, env, cfg);

    await env.DB.prepare(`
      INSERT INTO auth_sessions (
        token_hash,
        user_id,
        expires_at
      )
      VALUES (?, ?, ?)
    `)
      .bind(
        await hashToken(token),
        userId,
        seconds() + SESSION_TTL
      )
      .run();

    return redirect(cfg.origin + "/", [
      clearFlow,
      cookie(
        cfg.sessionCookie,
        token,
        SESSION_TTL,
        cfg.secure
      )
    ]);

  } catch {
    return json(
      {
        detail:
          "Google sign-in failed. Please start again."
      },
      400,
      [clearFlow]
    );
  }
}

export async function getAuthenticatedUser(
  request,
  env
) {
  const cfg = config(env, request);

  const token = readCookie(
    request,
    cfg.sessionCookie
  );

  if (!validToken(token)) {
    return null;
  }

  const user = await env.DB.prepare(`
    SELECT
      u.id,
      u.email,
      u.display_name,
      u.avatar_url
    FROM auth_sessions AS s
    JOIN users AS u
      ON u.id = s.user_id
    WHERE
      s.token_hash = ?
      AND s.expires_at > ?
  `)
    .bind(
      await hashToken(token),
      seconds()
    )
    .first();

  return user || null;
}

export async function handleAuthApi(
  request,
  env
) {
  const { pathname } = new URL(request.url);

  if (!pathname.startsWith("/api/auth/")) {
    return null;
  }

  try {
    const cfg = config(env, request);

    if (
      pathname === "/api/auth/google/start" &&
      request.method === "GET"
    ) {
      return await beginLogin(env, cfg);
    }

    if (
      pathname === CALLBACK &&
      request.method === "GET"
    ) {
      return await completeLogin(
        request,
        env,
        cfg
      );
    }

    if (
      pathname === "/api/auth/me" &&
      request.method === "GET"
    ) {
      return json({
        user: await getAuthenticatedUser(
          request,
          env
        )
      });
    }

    if (
      pathname === "/api/auth/logout" &&
      request.method === "POST"
    ) {
      if (
        request.headers.get("Origin") !==
        cfg.origin
      ) {
        return json(
          {
            detail: "Cross-origin request denied."
          },
          403
        );
      }

      await removeSession(request, env, cfg);

      return json(
        { ok: true },
        200,
        [
          cookie(
            cfg.sessionCookie,
            "",
            0,
            cfg.secure
          )
        ]
      );
    }

    return json(
      {
        detail: "Authentication endpoint not found."
      },
      404
    );

  } catch {
    return json(
      {
        detail: "Authentication service unavailable."
      },
      503
    );
  }
}