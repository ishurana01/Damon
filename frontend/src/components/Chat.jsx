import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Send, MessageSquare, RotateCcw, LoaderCircle, FileCode2, Sparkles } from 'lucide-react'

const suggestions = [
  'Explain the architecture of this project.',
  'Where is the main entry point?',
  'How does the request handling work?',
]

export default function Chat({ repository, conversation, onAsk, onReset, pending, disabled, onCitation }) {
  const [question, setQuestion] = useState('')
  const [followUp, setFollowUp] = useState(false)
  const bottom = useRef(null)
  const messages = conversation?.messages || []
  const canFollow = Boolean(conversation?.sessionId && conversation.hasEvidence)
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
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
      <button className="ghost" type="button" disabled={pending || disabled || !messages.length} onClick={() => { onReset(); setFollowUp(false) }}><RotateCcw size={14}/> New chat</button>
    </div>
    <div className="messages">
      {messages.length === 0 && <div className="welcome">
        <div className="welcome-icon"><Sparkles size={25}/></div>
        <h1>Understand your codebase.</h1>
        <p>{repository ? 'Ask a question about the selected repository. Damon retrieves relevant code and cites its evidence.' : 'Index a public GitHub repository to begin exploring its code.'}</p>
        {repository && <div className="suggestions">{suggestions.map(s => <button type="button" key={s} disabled={pending || disabled} onClick={() => submit(s)}>{s}<ArrowUpRight size={14}/></button>)}</div>}
      </div>}
      {messages.map(message => <article key={message.id} className={'message ' + message.role}>
        <div className="message-label">{message.role === 'user' ? 'You' : 'Damon'}</div>
        <p className="message-text">{message.text}</p>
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
      <textarea aria-label="Ask a question" rows="3" maxLength={1000} value={question}
        onChange={e => setQuestion(e.target.value)} placeholder="Ask about the selected repository…" disabled={!repository || pending || disabled}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(question) } }}/>
      <div className="composer-footer">
        <label className="follow-toggle"><input type="checkbox" checked={followUp && canFollow} disabled={!canFollow || pending || disabled} onChange={e => setFollowUp(e.target.checked)}/> Follow-up</label>
        <button type="submit" className="primary send" disabled={!repository || pending || disabled || !question.trim()}><Send size={16}/> Send</button>
      </div>
    </form>
  </section>
}
