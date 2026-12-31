import { useEffect, useState } from 'react'
import { LogIn, LogOut, RefreshCw } from 'lucide-react'
import { api } from '../api.js'

export default function Account({ busy, onError }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading')
  const [retry, setRetry] = useState(0)
  const [signingOut, setSigningOut] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    setStatus('loading')

    api.me(controller.signal)
      .then(data => {
        if (!controller.signal.aborted) {
          setUser(data.user || null)
          setAvatarFailed(false)
          setStatus('ready')
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setStatus('error')
          onError(error.message)
        }
      })

    return () => controller.abort()
  }, [retry, onError])

  function login() {
    window.location.assign('/api/auth/google/start')
  }

  async function logout() {
    setSigningOut(true)

    try {
      await api.logout()
      window.location.replace('/')
    } catch (error) {
      onError(error.message)
      setSigningOut(false)
    }
  }

  if (status === 'loading') {
    return (
      <span className="account-loading" role="status">
        Checking account...
      </span>
    )
  }

  if (status === 'error') {
    return (
      <button
        className="ghost"
        type="button"
        onClick={() => setRetry(value => value + 1)}
      >
        <RefreshCw size={15} />
        Retry sign-in
      </button>
    )
  }

  if (!user) {
    return (
      <button
        className="google-signin"
        type="button"
        disabled={busy}
        onClick={login}
      >
        <LogIn size={15} />
        Sign in with Google
      </button>
    )
  }

  const name = user.display_name || user.email || 'Account'

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(word => word[0].toUpperCase())
    .join('')

  const safeAvatar =
    typeof user.avatar_url === 'string' &&
    /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//i
      .test(user.avatar_url)

  return (
    <div className="account-actions">
      {safeAvatar && !avatarFailed ? (
        <img
          className="account-avatar"
          src={user.avatar_url}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setAvatarFailed(true)}
        />
      ) : (
        <div className="account-avatar account-initials">
          {initials}
        </div>
      )}

      <div className="account-label" title={user.email}>
        <span>{name}</span>
        <small>Signed in</small>
      </div>

      <button
        className="icon-button"
        type="button"
        title="Log out"
        aria-label="Log out"
        disabled={busy || signingOut}
        onClick={logout}
      >
        <LogOut size={17} />
      </button>
    </div>
  )
}