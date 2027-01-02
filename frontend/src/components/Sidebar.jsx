import { useState, useMemo } from 'react'
import { PUBLIC_DEMO } from "../api.js"
import { Folder, FolderOpen, FileCode2, ChevronRight, ChevronDown, GitFork, Plus, Search, LoaderCircle, Github, Trash2, RefreshCw } from 'lucide-react'

function buildTree(files) {
  const root = { children: new Map() }
  for (const file of files) {
    let node = root
    const parts = file.file_path.split('/')
    parts.forEach((name, index) => {
      if (!node.children.has(name)) {
        node.children.set(name, { name, children: new Map(), file: index === parts.length - 1 ? file : null })
      }
      node = node.children.get(name)
    })
  }
  return root
}

function TreeNode({ node, depth, onOpen, selected, searching }) {
  const [expanded, setExpanded] = useState(depth === 0)
  const isFolder = !node.file
  const open = expanded || searching
  if (!isFolder) return (
    <button type="button" className={'tree-row ' + (selected === node.file.file_path ? 'selected' : '')}
      style={{ paddingLeft: 9 + depth * 14 }} title={node.file.file_path}
      onClick={() => onOpen(node.file.file_path)}>
      <FileCode2 size={15} className="shrink-0 text-slate-400" /><span className="truncate">{node.name}</span>
    </button>
  )
  return <div>
    <button type="button" className="tree-row" style={{ paddingLeft: 9 + depth * 14 }}
      onClick={() => setExpanded(p => !p)} aria-expanded={open}>
      {open ? <ChevronDown size={12}/> : <ChevronRight size={12}/>}
      {open ? <FolderOpen size={15} className="folder"/> : <Folder size={15} className="folder"/>}
      <span className="truncate">{node.name}</span>
    </button>
    {open && sortedNodes(node).map(child => <TreeNode key={child.name} node={child} depth={depth + 1}
      onOpen={onOpen} selected={selected} searching={searching}/>)}
  </div>
}
function sortedNodes(node) {
  return [...node.children.values()].sort((a,b) => Number(Boolean(a.file)) - Number(Boolean(b.file)) || a.name.localeCompare(b.name))
}

export default function Sidebar({ repositories, selectedId, onSelect, onIndex, onDelete, deletingId, canDelete, canIndex, authLoading, indexing, busy, files, filesLoading, selected, onOpen }) {
  const [url, setUrl] = useState('')
  const [query, setQuery] = useState('')
  const filter = query.trim().toLowerCase()
  const filtered = useMemo(() => files.filter(f => f.file_path.toLowerCase().includes(filter)), [files,filter])
  const tree = useMemo(() => buildTree(filtered), [filtered])
  return <aside className="sidebar">
    <div className="side-section">
      <div className="section-title"><GitFork size={15}/> Repositories</div>
     {PUBLIC_DEMO && !canIndex ? (
  <p className="muted text-xs p-2">
    {authLoading
      ? 'Checking your account…'
      : 'Sign in with Google to add your own public GitHub repositories.'}
  </p>
) : (
  <form
    className="index-form"
    onSubmit={async e => {
      e.preventDefault()
      if (await onIndex(url.trim())) setUrl('')
    }}
  >
    <label htmlFor="repo-url" className="sr-only">
      Public GitHub repository URL
    </label>

    <input
      id="repo-url"
      type="url"
      placeholder="https://github.com/owner/repo"
      required
      value={url}
      onChange={e => setUrl(e.target.value)}
      disabled={busy}
    />

    <button
      className="primary"
      disabled={busy || !url.trim()}
      type="submit"
    >
      {indexing ? (
        <LoaderCircle className="spin" size={15}/>
      ) : (
        <Plus size={15}/>
      )}

      {indexing ? 'Indexing…' : 'Add repository'}
    </button>
  </form>
)}
      <div className="repo-list">
        {repositories.length === 0 && <p className="muted text-xs">No repositories indexed yet.</p>}
        {repositories.map(r => {
          const removable = canDelete && r.personal &&
            ['ready', 'failed', 'deleting'].includes(r.status)
          const removing = deletingId === r.repository_id
          const retry = r.status === 'deleting'
          const action = retry ? 'Retry cleanup' : 'Remove repository'
          return <div className="repo-row" key={r.repository_id}>
            <button type="button"
              className={'repo-item ' + (selectedId === r.repository_id ? 'selected' : '')}
              onClick={() => onSelect(r.repository_id)} disabled={busy} title={r.repository_name}>
              <Github size={17} className="shrink-0"/>
              <span className="min-w-0 text-left flex-1">
                <span className="block truncate font-medium">{r.repository_name}</span>
                <span className="muted text-xs block">{r.commit_sha?.slice(0,7) || '—'} · {r.total_files ?? 0} files</span>
                {PUBLIC_DEMO && <span className={'repo-state ' + (r.personal ? r.status : 'demo')}>
                  {removing ? 'Removing…' : r.personal ? (r.status || 'indexing') : 'Public demo'}
                </span>}
              </span>
            </button>
            {removable && <button type="button"
              className={'repo-delete icon-button' + (retry ? ' retry' : '')}
              disabled={busy}
              title={removing ? 'Removing repository…' : action}
              aria-label={action + ': ' + r.repository_name}
              onClick={() => onDelete(r)}>
              {removing ? <LoaderCircle size={15} className="spin"/> :
                retry ? <RefreshCw size={15}/> : <Trash2 size={15}/>}
            </button>}
          </div>
        })}
      </div>
    </div>
    <div className="side-section explorer-section">
      <div className="section-title justify-between"><span className="flex items-center gap-2"><Folder size={15}/> Explorer</span><span className="muted text-xs">{files.length}</span></div>
      <div className="search-box"><Search size={14}/><input aria-label="Find a file" placeholder="Find a file" value={query} onChange={e => setQuery(e.target.value)}/></div>
      <div className="file-tree">
        {filesLoading ? <div className="muted text-xs flex items-center gap-2 p-2"><LoaderCircle size={14} className="spin"/> Loading files…</div>
          : sortedNodes(tree).length ? sortedNodes(tree).map(node => <TreeNode key={node.name} node={node} depth={0} onOpen={onOpen} selected={selected} searching={Boolean(filter)}/>)
          : <p className="muted text-xs p-2">{filter ? 'No matching files.' : 'Select an indexed repository.'}</p>}
      </div>
    </div>
  </aside>
}
