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

const repoPath = (id, personal = false) =>
  (PUBLIC_DEMO && personal ? '/v2/repositories/' : '/repositories/') +
  encodeURIComponent(id)

export const api = {
    me: signal => request('/auth/me', { signal }),

  logout: () => request('/auth/logout', {
    method: 'POST',
  }),
  health: signal => request('/health', { signal }),
  repositories: signal => request('/repositories', { signal }),
  personalRepositories: signal => request('/v2/repositories', { signal }),
  verify: id => request(repoPath(id, true) + '/verify', { method: 'POST' }),
  deleteRepository: id => {
    if (!PUBLIC_DEMO) throw new Error('Personal repository deletion requires cloud mode.')
    return request(repoPath(id, true), { method: 'DELETE' })
  },
  verifyDeletion: id => {
    if (!PUBLIC_DEMO) throw new Error('Personal repository deletion requires cloud mode.')
    return request(repoPath(id, true) + '/delete/verify', { method: 'POST' })
  },
  index: url => request(PUBLIC_DEMO ? '/v2/repositories/index' : '/repositories/index', {
    method: 'POST', body: { repository_url: url },
  }),
  stats: (id, signal, personal = false) => request(repoPath(id, personal) + '/stats', { signal }),
  files: (id, signal, personal = false) => request(repoPath(id, personal) + '/files', { signal }),
  file: (id, path, signal, personal = false) => request(
    repoPath(id, personal) + '/file?' + new URLSearchParams({ path }), { signal },
  ),
  chat: ({ question, repositoryId, sessionId, followUp = false, personal = false }) => request(
    PUBLIC_DEMO && personal ? repoPath(repositoryId, true) + '/chat' : '/chat', {
    method: 'POST',
    body: {
      question, repository_id: repositoryId,
      session_id: sessionId || null, follow_up: PUBLIC_DEMO && personal ? false : followUp,
    },
  }),
}
