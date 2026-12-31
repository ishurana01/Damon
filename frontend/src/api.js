// The API client holds the frontend/backend contract in one place.
export const PUBLIC_DEMO =
  import.meta.env?.MODE === "cloud"

const BASE = PUBLIC_DEMO
  ? "/api"
  : (
      import.meta.env?.VITE_API_BASE_URL ||
      "http://127.0.0.1:8000"
    ).replace(/\/$/, "")

async function request(path, { method = 'GET', body, signal } = {}) {
  let response
  try {
    response = await fetch(BASE + path, {
      method, signal,
      ...(body === undefined ? {} : {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error(
  PUBLIC_DEMO
    ? "Damon Cloud API is temporarily unavailable."
    : "Cannot reach Damon API. Check that FastAPI is running on port 8000."
 )
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = data?.detail
    throw new Error(typeof detail === 'string'
      ? detail
      : Array.isArray(detail)
        ? detail.map(item => item.msg).join('; ')
        : `Request failed (HTTP ${response.status}).`)
  }
  if (data === null) throw new Error('The API did not return valid JSON.')
  return data
}

const repoPath = id => '/repositories/' + encodeURIComponent(id)

export const api = {
    me: signal => request('/auth/me', { signal }),

  logout: () => request('/auth/logout', {
    method: 'POST',
  }),
  health: signal => request('/health', { signal }),
  repositories: signal => request('/repositories', { signal }),
  index: url => request('/repositories/index', {
    method: 'POST', body: { repository_url: url },
  }),
  stats: (id, signal) => request(repoPath(id) + '/stats', { signal }),
  files: (id, signal) => request(repoPath(id) + '/files', { signal }),
  file: (id, path, signal) => request(
    repoPath(id) + '/file?' + new URLSearchParams({ path }), { signal },
  ),
  chat: ({ question, repositoryId, sessionId, followUp = false }) => request('/chat', {
    method: 'POST',
    body: {
      question, repository_id: repositoryId,
      session_id: sessionId || null, follow_up: followUp,
    },
  }),
}
