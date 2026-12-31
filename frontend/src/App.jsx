import { useEffect, useState, useRef } from 'react'
import { Braces, GitBranch, Github, PanelRight, RefreshCw, X, CircleAlert } from 'lucide-react'
import { api, PUBLIC_DEMO } from './api.js'
import Sidebar from './components/Sidebar.jsx'
import Chat from './components/Chat.jsx'
import SourceViewer from './components/SourceViewer.jsx'
import Account from './components/Account.jsx'

export default function App() {
  const [repositories, setRepositories] = useState([])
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
  const [conversations, setConversations] = useState({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showSource, setShowSource] = useState(true)
  const busyRef = useRef(false)
  const initialRepo = repositories.find(r => r.repository_id === selectedId)
  const repository = stats?.repository_id === selectedId ? stats : initialRepo
  const busy = indexing || pending

  async function refresh(signal) {
    setStatus('checking')
    try {
      await api.health(signal)
      if (signal?.aborted) return
      setStatus('online')
    } catch (e) {
      if (!signal?.aborted) { setStatus('offline'); setError(e.message) }
      return
    }
    try {
      const list = await api.repositories(signal)
      if (signal?.aborted) return
      setRepositories(list)
      setSelectedId(old => list.some(r => r.repository_id === old) ? old : list[0]?.repository_id || '')
      setError('')
    } catch (e) { if (!signal?.aborted) setError(e.message) }
  }

  useEffect(() => {
    const controller = new AbortController()
    refresh(controller.signal)
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const c = new AbortController()
    setStats(null); setFiles([]); setSelected(null); setFile(null)
    if (!selectedId) { setFilesLoading(false); return () => c.abort() }
    setFilesLoading(true)
    Promise.all([api.stats(selectedId,c.signal),api.files(selectedId,c.signal)])
      .then(([s,f]) => { if (!c.signal.aborted) { setStats(s); setFiles(f) } })
      .catch(e => { if (!c.signal.aborted) setError(e.message) })
      .finally(() => { if (!c.signal.aborted) setFilesLoading(false) })
    return () => c.abort()
  }, [selectedId])

  useEffect(() => {
    const c = new AbortController()
    setFile(null)
    if (!selected || !selectedId || selected.repositoryId !== selectedId) {
      setFileLoading(false); return () => c.abort()
    }
    setFileLoading(true)
    api.file(selectedId,selected.path,c.signal)
      .then(f => { if (!c.signal.aborted) setFile(f) })
      .catch(e => { if (!c.signal.aborted) setError(e.message) })
      .finally(() => { if (!c.signal.aborted) setFileLoading(false) })
    return () => c.abort()
  }, [selectedId,selected])

  async function index(url) {
    if (busyRef.current) return false
    busyRef.current = true; setIndexing(true); setError(''); setNotice('')
    try {
      const data = await api.index(url)
      setRepositories(old => [...old.filter(r => r.repository_id !== data.repository_id),data])
      setSelectedId(data.repository_id)
      setNotice(`Indexed ${data.repository_name} · ${data.total_chunks} chunks ready.`)
      return true
    } catch (e) { setError(e.message); return false }
    finally { setIndexing(false); busyRef.current = false }
  }

  async function ask(question, followUp) {
    if (busyRef.current || !selectedId) return
    const id = selectedId
    const previous = conversations[id] || { messages: [], sessionId:null, hasEvidence:false }
    busyRef.current = true; setPending(true); setError(''); setNotice('')
    const userMessage = { id: crypto.randomUUID(), role:'user', text:question }
    setConversations(old => ({ ...old, [id]: {...previous, messages:[...previous.messages,userMessage]} }))
    try {
      const answer = await api.chat({question, repositoryId:id, sessionId:previous.sessionId, followUp})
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
    setConversations(old => ({...old, [selectedId]: {messages:[], sessionId:null, hasEvidence:false}}))
  }
  function openFile(path,startLine,endLine) {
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
    <Account busy={busy} onError={setError} />
  )}
</div>
    </header>
    {(error || notice) && <div role={error ? 'alert' : 'status'} className={'banner ' + (error ? 'error' : 'notice')}><CircleAlert size={17}/><span className="flex-1">{error || notice}</span><button className="icon-button" type="button" aria-label="Dismiss" onClick={() => {setError('');setNotice('')}}><X size={17}/></button></div>}
    <div className="workspace">
      <Sidebar repositories={repositories} selectedId={selectedId} onSelect={id => { if (!busyRef.current) { setSelectedId(id); setError(''); setNotice('') } }} onIndex={index} indexing={indexing} busy={busy || status === 'offline'} files={files} filesLoading={filesLoading} selected={selected?.path} onOpen={openFile}/>
      <main className="main-workspace">
        <div className="repo-bar">
          <div className="repo-heading min-w-0"><span className="eyebrow"><GitBranch size={13}/> Workspace</span><h1 className="truncate">{repository?.repository_name || 'Select a repository'}</h1></div>
          {repository && <div className="metrics">
            <div className="metric"><span><b>{repository.total_files.toLocaleString()}</b> files</span></div>
            <div className="metric"><span><b>{repository.total_lines.toLocaleString()}</b> lines</span></div>
            <div className="metric"><span><b>{repository.total_chunks.toLocaleString()}</b> chunks</span></div>
            <div className="metric" title={repository.commit_sha}><span>{repository.commit_sha.slice(0,7)}</span></div>
          </div>}
        </div>
        <div className={'panels' + (showSource ? '' : ' source-hidden')}>
          <Chat key={selectedId} repository={repository} conversation={conversations[selectedId]} onAsk={ask} onReset={reset} pending={pending} disabled={indexing || status === 'offline'} onToggleSource={() => setShowSource(v => !v)} showSource={showSource} onCitation={s => openFile(s.file_path,s.start_line,s.end_line)}/>
          {showSource && <SourceViewer file={file} selected={selected} loading={fileLoading} onCopy={copy}/>}
        </div>
      </main>
    </div>
  </div>
}
