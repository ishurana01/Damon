import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Send, MessageSquare, RotateCcw, LoaderCircle, FileCode2, Braces, PanelRight, ArrowUp } from 'lucide-react'
import { PUBLIC_DEMO } from "../api.js"

const EMPTY_MESSAGES = []
const suggestions = [
  'Explain the architecture of this project.',
  'Where is the main entry point?',
  'How does the request handling work?',
]

export default function Chat({ repository, conversation, onAsk, onReset, pending, disabled, onToggleSource, showSource, onCitation }) {
  const [question, setQuestion] = useState('')
  const [followUp, setFollowUp] = useState(false)
  const bottom = useRef(null)
  const messages = conversation?.messages || EMPTY_MESSAGES
  const canFollow = !PUBLIC_DEMO &&
  Boolean(conversation?.sessionId &&
          conversation.hasEvidence)
  useEffect(() => {
    if (messages.length || pending) bottom.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [messages, pending])
  const submit = text => {
    if (!repository || !text.trim() || pending || disabled) return
    onAsk(text.trim(), followUp && canFollow)
    setQuestion('')
    setFollowUp(false)
  }
  return <section className="chat-panel">
    <div className="panel-header">
      <div className="flex items-center gap-2 min-w-0"><MessageSquare size={17}/><h2>Assistant</h2></div>
      <div className="chat-actions"><button className="ghost" type="button" disabled={pending || disabled || !messages.length} onClick={() => { onReset(); setFollowUp(false) }}><RotateCcw size={14}/> New chat</button><button type="button" className="ghost icon-button" title={showSource ? "Hide source viewer" : "Show source viewer"} aria-label={showSource ? "Hide source viewer" : "Show source viewer"} aria-pressed={showSource} onClick={onToggleSource}><PanelRight size={16}/></button></div>
    </div>
    <div className="messages">
      {messages.length === 0 && <div className="welcome">
        <div className="welcome-icon"><Braces size={26}/></div>
        <h1>Ask your codebase.</h1>
        <p>{repository ? 'Get answers grounded in the repository’s code, with sources you can inspect.' : 'Index a public GitHub repository to begin exploring its code.'}</p>
        {repository && <div className="suggestions">{suggestions.map(s => <button type="button" key={s} disabled={pending || disabled} onClick={() => submit(s)}>{s}<ArrowUpRight size={14}/></button>)}</div>}
      </div>}
      {messages.map(message => <article key={message.id} className={'message ' + message.role}>
        <div className="message-label">{message.role === 'user' ? 'You' : 'Damon'}</div>
        <p className="message-text">{message.role === 'assistant' ? message.text.split(/(\[\d+\])/g).map((part, i) => {
          const match = /^\[(\d+)\]$/.exec(part)
          const source = match && message.sources?.[Number(match[1]) - 1]
          return source ? <button key={i} type="button" className="inline-cite" title={source.file_path} onClick={() => onCitation(source)}>{part}</button> : part
        }) : message.text}</p>
        {message.sources?.length > 0 && <div className="citations"><div className="section-title text-xs">Sources</div>
          {message.sources.map((source,i) => <button key={i} type="button" className="citation" onClick={() => onCitation(source)}>
            <FileCode2 size={15} className="shrink-0 text-cyan-300"/>
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">[{i+1}] {source.file_path}</span>
              <span className="muted text-xs">Lines {source.start_line}–{source.end_line}</span>
              <span className="quote">{source.quote}</span></span><ArrowUpRight size={14} className="shrink-0"/>
          </button>)}
        </div>}
        {message.responseTime != null && <div className="muted text-xs mt-3">{message.responseTime.toFixed(2)} s</div>}
      </article>)}
      {pending && <div className="message assistant"><div className="message-label">Damon</div><p className="flex items-center gap-2 muted"><LoaderCircle className="spin" size={16}/> Retrieving evidence and generating an answer…</p></div>}
      <div ref={bottom}/>
    </div>
    <form className="composer" onSubmit={e => { e.preventDefault(); submit(question) }}>
      <textarea aria-label="Ask a question" rows="3" maxLength={PUBLIC_DEMO ? 500 : 1000} value={question}
        onChange={e => setQuestion(e.target.value)} placeholder="Ask anything about this repository…" disabled={!repository || pending || disabled}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(question) } }}/>
      <div className="composer-footer">
  {PUBLIC_DEMO ? (
    <span className="muted text-xs">
      Single-turn demo
    </span>
  ) : (
    <label className="follow-toggle">
      <input
        type="checkbox"
        checked={followUp && canFollow}
        disabled={!canFollow || pending || disabled}
        onChange={e => setFollowUp(e.target.checked)}
      />
      Follow-up
    </label>
  )}

  <span className="composer-hint">
    Enter to send · Shift+Enter for a new line
  </span>

  <button
    type="submit"
    className="primary send"
    aria-label="Send question"
    title="Send question"
    disabled={!repository || pending || disabled || !question.trim()}
  >
    <ArrowUp size={18}/>
  </button>
</div>
    </form>
  </section>
}
