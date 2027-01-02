const API = "https://api.github.com";

export const INGEST_LIMITS = {
  maxFiles: 25,
  maxFileBytes: 16 * 1024,
  maxTotalBytes: 128 * 1024,
};

const EXTENSIONS = new Set(
  "py js jsx ts tsx java c cpp h hpp cs go rs rb php kt swift sql html css scss md txt json toml yaml yml sh".split(" ")
);

const SKIP_DIRS = new Set([
  "node_modules", "dist", "build", "vendor",
  "target", "__pycache__", "coverage",
]);

export function parseGitHubUrl(input) {
  if (typeof input !== "string" || input.length > 256) {
    throw new Error("Invalid repository URL.");
  }

  const match = input.trim().match(
    /^https:\/\/github\.com\/([a-z0-9][a-z0-9-]{0,38})\/([a-z0-9_.-]{1,100})\/?$/i
  );

  if (!match) {
    throw new Error(
      "Use https://github.com/owner/repository"
    );
  }

  const owner = match[1].toLowerCase();

  const repo = match[2]
    .replace(/\.git$/i, "")
    .toLowerCase();

  if (!repo || repo === "." || repo === "..") {
    throw new Error("Invalid repository name.");
  }

  return {
    owner,
    repo,
    repository_url: `https://github.com/${owner}/${repo}`,
    repository_name: `${owner}/${repo}`,
  };
}

async function githubJson(path) {
  const response = await fetch(API + path, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "Damon-V2",
    },
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });

  if (response.status === 403 || response.status === 429) {
    throw new Error(
      "GitHub access or rate limit reached. Try again later."
    );
  }

  if (response.status === 404) {
    throw new Error(
      "Public repository or source not found."
    );
  }

  if (!response.ok) {
    throw new Error(
      `GitHub request failed (${response.status}).`
    );
  }

  return response.json();
}

function languageFor(path) {
  const parts = path.toLowerCase().split("/");
  const name = parts.at(-1);

  if (
    parts.some(
      (p) => !p || p.startsWith(".") || SKIP_DIRS.has(p)
    )
  ) {
    return null;
  }

  if (
    /(?:^|[-_.])(?:secret|secrets|credentials|token|tokens)(?:[-_.]|$)/.test(name) ||
    /^(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/.test(name) ||
    name.endsWith(".min.js") ||
    name.endsWith(".min.css")
  ) {
    return null;
  }

  if (["readme", "dockerfile", "makefile"].includes(name)) {
    return "text";
  }

  const ext = name.split(".").at(-1);

  return name.includes(".") && EXTENSIONS.has(ext)
    ? ext
    : null;
}

function validSha(sha) {
  return (
    typeof sha === "string" &&
    /^[a-f0-9]{40}$/i.test(sha)
  );
}

export async function fetchRepository(input) {
  const repo = parseGitHubUrl(input);

  const base = `/repos/${repo.owner}/${repo.repo}`;

  // Fetch repository metadata
  const meta = await githubJson(base);

  if (meta.private !== false || !meta.default_branch) {
    throw new Error(
      "Only non-empty public repositories are supported."
    );
  }

  // Resolve the exact commit
  const commit = await githubJson(
    `${base}/commits/${encodeURIComponent(meta.default_branch)}`
  );

  const treeSha = commit.commit?.tree?.sha;

  if (!validSha(commit.sha) || !validSha(treeSha)) {
    throw new Error("Invalid GitHub commit information.");
  }

  // Discover repository files
  const tree = await githubJson(
    `${base}/git/trees/${treeSha}?recursive=1`
  );

  if (tree.truncated || !Array.isArray(tree.tree)) {
    throw new Error(
      "Repository tree is too large or incomplete."
    );
  }

  // Filter unsupported files
  const candidates = tree.tree.filter(
    (entry) =>
      entry.type === "blob" &&
      ["100644", "100755"].includes(entry.mode) &&
      typeof entry.path === "string" &&
      validSha(entry.sha) &&
      Number.isInteger(entry.size) &&
      entry.size > 0 &&
      entry.size <= INGEST_LIMITS.maxFileBytes &&
      languageFor(entry.path)
  );

  const totalBytes = candidates.reduce(
    (sum, file) => sum + file.size,
    0
  );

  if (
    candidates.length > INGEST_LIMITS.maxFiles ||
    totalBytes > INGEST_LIMITS.maxTotalBytes
  ) {
    throw new Error(
      "Repository exceeds the current Damon ingestion limit."
    );
  }

  const files = [];

  // Download source files
  for (const entry of candidates) {
    const blob = await githubJson(
      `${base}/git/blobs/${entry.sha}`
    );

    if (
      blob.sha !== entry.sha ||
      blob.encoding !== "base64" ||
      typeof blob.content !== "string" ||
      blob.size !== entry.size ||
      blob.content.length > 24000
    ) {
      throw new Error("Invalid GitHub blob.");
    }

    const data = Uint8Array.from(
      atob(blob.content.replace(/\s/g, "")),
      (char) => char.charCodeAt(0)
    );

    if (data.length !== entry.size) {
      throw new Error("Unexpected file size.");
    }

    let content;

    try {
      content = new TextDecoder("utf-8", {
        fatal: true,
      }).decode(data);
    } catch {
      continue;
    }

    if (content.includes("\0") || !content.trim()) {
      continue;
    }

    content = content.replace(/\r\n?/g, "\n");

    files.push({
      file_path: entry.path,
      language: languageFor(entry.path),
      content,
      total_lines: content.split("\n").length,
      size_bytes: data.length,
    });
  }

  if (!files.length) {
    throw new Error("No supported source files found.");
  }

  return {
    repository_url: repo.repository_url,
    repository_name: repo.repository_name,
    commit_sha: commit.sha,
    total_files: files.length,
    total_lines: files.reduce(
      (sum, f) => sum + f.total_lines,
      0
    ),
    files,
  };
}