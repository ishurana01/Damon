import { useEffect, useState, useRef } from 'react'
import { Braces, GitBranch, Github, RefreshCw, X, CircleAlert } from 'lucide-react'
import { api, PUBLIC_DEMO } from './api.js'
import Sidebar from './components/Sidebar.jsx'
import Chat from './components/Chat.jsx'
import SourceViewer from './components/SourceViewer.jsx'
import Account from './components/Account.jsx'

export default function App() {
  const [repositories, setRepositories] = useState([])
  const [user, setUser] = useState(null)
  const [authStatus, setAuthStatus] = useState(PUBLIC_DEMO ? 'loading' : 'ready')
  const [refreshing, setRefreshing] = useState(true)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [selectedId, setSelectedId] = useState('')
  const [stats, setStats] = useState(null)
  const [files, setFiles] = useState([])
  const [selected, setSelected] = useState(null)
  const [file, setFile] = useState(null)
  const [status, setStatus] = useState('checking')
  const [filesLoading, setFilesLoading] = useState(false)
  const [fileLoading, setFileLoading] = useState(false)
  const [indexing, setIndexing] = useState(false)
  const [pending, setPending] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [conversations, setConversations] = useState({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showSource, setShowSource] = useState(true)
  const busyRef = useRef(false)
  const initialRepo = repositories.find(r => r.repository_id === selectedId)
  const isPersonal = Boolean(PUBLIC_DEMO && initialRepo?.personal)
  const repositoryReady = !isPersonal || initialRepo?.status === 'ready'
  const repository = stats?.repository_id === selectedId ? stats : initialRepo
  const canIndex = !PUBLIC_DEMO || (Boolean(user) && authStatus === 'ready')
  const busy = indexing || pending || refreshing || Boolean(deletingId)

  function clearSource() {
    setStats(null)
    setFiles([])
    setSelected(null)
    setFile(null)
  }

  async function refresh(signal) {
    setRefreshing(true)
    setStatus('checking')
    if (PUBLIC_DEMO) setAuthStatus('loading')
    let online = false
    try {
      await api.health(signal)
      if (signal?.aborted) return
      online = true
      let list = await api.repositories(signal)
      if (signal?.aborted) return
      let account = null
      let accountError = ''
      let nextAuthStatus = 'ready'
      if (PUBLIC_DEMO) {
        try {
          const data = await api.me(signal)
          account = data.user || null
          if (account) {
            const personal = await api.personalRepositories(signal)
            list = [...list, ...personal.map(r => ({...r, personal:true}))]
          }
        } catch (e) {
          if (signal?.aborted) return
          account = null
          nextAuthStatus = 'error'
          accountError = e.message
        }
      }
      if (signal?.aborted) return
      setUser(account)
      setAuthStatus(nextAuthStatus)
      clearSource()
      setRepositories(list)
      setRefreshVersion(v => v + 1)
      setSelectedId(old => list.some(r => r.repository_id === old) ? old : list[0]?.repository_id || '')
      const visibleIds = new Set(list.map(r => r.repository_id))
      setConversations(old => Object.fromEntries(
        Object.entries(old).filter(([id]) => visibleIds.has(id))
      ))
      setError(accountError)
      setStatus('online')
    } catch (e) {
      if (!signal?.aborted) {
        setStatus(online ? 'online' : 'offline')
        setError(e.message)
        if (PUBLIC_DEMO) {
          setUser(null)
          setAuthStatus('error')
          clearSource()
          setRepositories([])
          setSelectedId('')
          setConversations({})
        }
      }
    } finally {
      if (!signal?.aborted) setRefreshing(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    refresh(controller.signal)
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const c = new AbortController()
    setStats(null); setFiles([]); setSelected(null); setFile(null)
    if (!selectedId || !repositoryReady) { setFilesLoading(false); return () => c.abort() }
    setFilesLoading(true)
    Promise.all([api.stats(selectedId,c.signal,isPersonal),api.files(selectedId,c.signal,isPersonal)])
      .then(([s,f]) => { if (!c.signal.aborted) { setStats({...s, personal:isPersonal}); setFiles(f) } })
      .catch(e => { if (!c.signal.aborted) setError(e.message) })
      .finally(() => { if (!c.signal.aborted) setFilesLoading(false) })
    return () => c.abort()
  }, [selectedId, isPersonal, repositoryReady, refreshVersion])

  useEffect(() => {
    const c = new AbortController()
    setFile(null)
    if (!selected || !selectedId || !repositoryReady || selected.repositoryId !== selectedId) {
      setFileLoading(false); return () => c.abort()
    }
    setFileLoading(true)
    api.file(selectedId,selected.path,c.signal,isPersonal)
      .then(f => { if (!c.signal.aborted) setFile(f) })
      .catch(e => { if (!c.signal.aborted) setError(e.message) })
      .finally(() => { if (!c.signal.aborted) setFileLoading(false) })
    return () => c.abort()
  }, [selectedId,selected,isPersonal,repositoryReady])

  async function verifyAndApply(id) {
    const result = await api.verify(id)
    setRepositories(old => old.map(r =>
      r.repository_id === id ? {...r, ...result, personal:true} : r
    ))
    if (result.status === 'ready') {
      setNotice(`Indexed ${result.repository_name} · ${result.total_chunks} chunks ready.`)
    } else if (result.status === 'failed') {
      setNotice('')
      setError('Indexing failed. This repository will need cleanup before retrying.')
    } else {
      setNotice('Indexing is still in progress. Check indexing again shortly.')
    }
  }

  async function verifyIndex() {
    if (busyRef.current || refreshing || !isPersonal || !user) return
    if (initialRepo?.status !== 'indexing') return
    busyRef.current = true
    setIndexing(true); setError(''); setNotice('')
    try {
      await verifyAndApply(selectedId)
    } catch (e) {
      setError(e.message)
    } finally {
      setIndexing(false); busyRef.current = false
    }
  }

  async function index(url) {
    if (busyRef.current || refreshing || !canIndex) return false
    busyRef.current = true; setIndexing(true); setError(''); setNotice('')
    try {
      const data = await api.index(url)
      const entry = PUBLIC_DEMO ? {...data, repository_url:url, personal:true} : data
      setRepositories(old => [...old.filter(r => r.repository_id !== entry.repository_id),entry])
      clearSource()
      setSelectedId(entry.repository_id)
      setRefreshVersion(v => v + 1)
      if (PUBLIC_DEMO) {
        setNotice('Repository imported. Checking vector availability…')
        // Vectorize upsert is asynchronous. Try once, then allow manual verification.
        await new Promise(resolve => setTimeout(resolve, 3000))
        try {
          await verifyAndApply(entry.repository_id)
        } catch (e) {
          setError('Repository imported, but verification was unavailable. ' + e.message)
        }
      } else {
        setNotice(`Indexed ${data.repository_name} · ${data.total_chunks} chunks ready.`)
      }
      return true
    } catch (e) { setError(e.message); return false }
    finally { setIndexing(false); busyRef.current = false }
  }

  function applyDeletionResult(id, result) {
    if (result.repository_id !== id ||
        !['deleting', 'deleted'].includes(result.status)) {
      throw new Error('Unexpected repository deletion response. Refresh and retry.')
    }

    setConversations(old => {
      const next = { ...old }
      delete next[id]
      return next
    })

    if (id === selectedId) clearSource()

    if (result.status === 'deleted') {
      setRepositories(old => old.filter(r => r.repository_id !== id))
      setSelectedId(old => old === id
        ? repositories.find(r => r.repository_id !== id)?.repository_id || ''
        : old)
      setNotice(`Removed ${result.repository_name} from Damon.`)
      return true
    }

    setRepositories(old => old.map(r =>
      r.repository_id === id ? { ...r, status: 'deleting' } : r
    ))
    setNotice('Deletion pending. Use Retry cleanup if it does not finish.')
    return false
  }

  async function removeRepository(repo) {
    if (busyRef.current || refreshing || !PUBLIC_DEMO ||
        !user || authStatus !== 'ready' || status !== 'online') return

    const current = repositories.find(r => r.repository_id === repo.repository_id)
    if (!current?.personal ||
        !['ready', 'failed', 'deleting'].includes(current.status)) return

    const id = current.repository_id
    const resuming = current.status === 'deleting'

    if (!resuming && !window.confirm(
      `Remove ${current.repository_name} from Damon?\n\nIts indexed files, embeddings and saved conversations will be removed. The original GitHub repository will not be affected.`
    )) return

    busyRef.current = true
    setDeletingId(id)
    setError('')
    setNotice('Removing repository…')

    try {
      if (resuming) {
        // Check the prior deletion first, before requesting another mutation.
        const verified = await api.verifyDeletion(id)
        if (applyDeletionResult(id, verified)) return

        // A lost receipt or unfinished mutation can be retried safely.
        const retried = await api.deleteRepository(id)
        applyDeletionResult(id, retried)
        return
      }

      const started = await api.deleteRepository(id)
      if (applyDeletionResult(id, started)) return

      // Deletion is asynchronous. Try once, then expose a manual retry.
      await new Promise(resolve => setTimeout(resolve, 3000))
      const verified = await api.verifyDeletion(id)
      applyDeletionResult(id, verified)
    } catch (e) {
      // The server may have accepted the action even if the response was lost.
      // Re-read authoritative state rather than restoring a stale ready status.
      await refresh()
      setNotice('')
      setError(e.message + ' Refresh or retry cleanup if the repository is still listed.')
    } finally {
      setDeletingId(null)
      busyRef.current = false
    }
  }

  async function ask(question, followUp) {
    if (busyRef.current || refreshing || !selectedId || !repositoryReady || (isPersonal && !user)) return
    const id = selectedId
    const previous = conversations[id] || { messages: [], sessionId:null, hasEvidence:false }
    busyRef.current = true; setPending(true); setError(''); setNotice('')
    const userMessage = { id: crypto.randomUUID(), role:'user', text:question }
    setConversations(old => ({ ...old, [id]: {...previous, messages:[...previous.messages,userMessage]} }))
    try {
      const answer = await api.chat({question, repositoryId:id, sessionId:previous.sessionId, followUp, personal:isPersonal})
      const response = {id:crypto.randomUUID(), role:'assistant', text:answer.answer, sources:answer.sources, responseTime:answer.response_time}
      setConversations(old => ({ ...old, [id]: {
        sessionId:answer.session_id, hasEvidence:previous.hasEvidence || Boolean(answer.sources?.length),
        messages:[...previous.messages,userMessage,response],
      } }))
    } catch(e) {
      setError(e.message)
      setConversations(old => ({...old, [id]: previous}))
    } finally { setPending(false); busyRef.current = false }
  }

  function reset() {
    if (busyRef.current || !repositoryReady) return
    setConversations(old => ({...old, [selectedId]: {messages:[], sessionId:null, hasEvidence:false}}))
  }
  function openFile(path,startLine,endLine) {
    if (busyRef.current || !repositoryReady || !selectedId) return
    setShowSource(true)
    setSelected({path,startLine,endLine,repositoryId:selectedId})
    setError('')
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); setNotice('Source copied.') }
    catch { setError('Clipboard access is unavailable. Select the code to copy it manually.') }
  }
  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><Braces size={22}/></div><div><div className="brand-name">damon<span>.</span></div><div className="brand-subtitle">Codebase intelligence</div></div></div>
     <div className="top-actions">
  <a
    className="github-link"
    aria-label="Damon on GitHub"
    href="https://github.com/ishurana01/Damon"
    target="_blank"
    rel="noreferrer"
  >
    <Github size={17} />
    <span>GitHub</span>
  </a>

  <span className="status">
    <i className={status} />
    {status === 'online'
      ? 'API online'
      : status === 'checking'
        ? 'Connecting'
        : 'API offline'}
  </span>

  <button
    className="ghost"
    disabled={busy || status === 'checking'}
    onClick={() => refresh()}
    type="button"
    aria-label="Refresh repositories"
  >
    <RefreshCw size={15} />
    <span className="refresh-label">Refresh</span>
  </button>

  {PUBLIC_DEMO && (
    <Account key={user?.id || 'guest'} user={user} status={authStatus} busy={busy} onRetry={() => refresh()} onError={setError} />
  )}
</div>
    </header>
    {(error || notice) && <div role={error ? 'alert' : 'status'} className={'banner ' + (error ? 'error' : 'notice')}><CircleAlert size={17}/><span className="flex-1">{error || notice}</span><button className="icon-button" type="button" aria-label="Dismiss" onClick={() => {setError('');setNotice('')}}><X size={17}/></button></div>}
    <div className="workspace">
      <Sidebar repositories={repositories} selectedId={selectedId} onSelect={id => { if (!busyRef.current && id !== selectedId) { clearSource(); setSelectedId(id); setError(''); setNotice('') } }} onIndex={index} onDelete={removeRepository} deletingId={deletingId} canDelete={PUBLIC_DEMO && Boolean(user) && authStatus === 'ready'} canIndex={canIndex} authLoading={authStatus === 'loading'} indexing={indexing} busy={busy || status === 'offline'} files={files} filesLoading={filesLoading} selected={selected?.path} onOpen={openFile}/>
      <main className="main-workspace">
        <div className="repo-bar">
          <div className="repo-heading min-w-0"><span className="eyebrow"><GitBranch size={13}/> Workspace</span><h1 className="truncate">{repository?.repository_name || 'Select a repository'}</h1></div>
          {repository && <div className="metrics">
            <div className="metric"><span><b>{(repository.total_files ?? 0).toLocaleString()}</b> files</span></div>
            <div className="metric"><span><b>{(repository.total_lines ?? 0).toLocaleString()}</b> lines</span></div>
            <div className="metric"><span><b>{(repository.total_chunks ?? 0).toLocaleString()}</b> chunks</span></div>
            <div className="metric" title={repository.commit_sha}><span>{repository.commit_sha?.slice(0,7) || '—'}</span></div>
            {isPersonal && <span className={'repo-state ' + initialRepo.status}>{initialRepo.status}</span>}
            {isPersonal && initialRepo.status === 'indexing' && <button
              className="ghost repo-check"
              type="button"
              onClick={verifyIndex}
              disabled={busy || status !== 'online'}
            ><RefreshCw size={14}/>Check indexing</button>}
          </div>}
        </div>
        <div className={'panels' + (showSource ? '' : ' source-hidden')}>
          <Chat key={selectedId} repository={repository} conversation={conversations[selectedId]} onAsk={ask} onReset={reset} pending={pending} disabled={indexing || refreshing || Boolean(deletingId) || status !== 'online' || !repositoryReady || !selectedId || (isPersonal && !user)} onToggleSource={() => setShowSource(v => !v)} showSource={showSource} onCitation={s => openFile(s.file_path,s.start_line,s.end_line)}/>
          {showSource && <SourceViewer file={file} selected={selected} loading={fileLoading} onCopy={copy}/>}
        </div>
      </main>
    </div>
  </div>
}
