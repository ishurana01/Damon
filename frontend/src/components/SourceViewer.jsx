import { useEffect, useRef } from 'react'
import { Code2, Copy, LoaderCircle, FileCode2 } from 'lucide-react'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'

const languages = {py:'python', js:'javascript', jsx:'jsx', ts:'typescript', tsx:'tsx', java:'java', cpp:'cpp', c:'c', h:'c', cs:'csharp', go:'go', rs:'rust', html:'markup', css:'css', sql:'sql', md:'markdown', json:'json', yaml:'yaml', yml:'yaml', toml:'toml'}

export default function SourceViewer({ file, selected, loading, onCopy }) {
  const codeRef = useRef(null)
  const start = selected?.startLine, end = selected?.endLine
  useEffect(() => {
    if (file && start) {
      codeRef.current?.querySelector(`[data-line="${start}"]`)?.scrollIntoView({ block: 'center' })
    }
  }, [file,start,end])
  return <section className="source-panel">
    <div className="panel-header"><div className="flex items-center gap-2"><Code2 size={17}/><h2>Source viewer</h2></div>
      <button type="button" className="ghost" disabled={!file || loading} onClick={() => onCopy(file.content)}><Copy size={14}/> Copy</button>
    </div>
    {selected && <div className="source-path" title={selected.path}><FileCode2 size={15} className="shrink-0"/><span className="truncate">{selected.path}</span></div>}
    {loading ? <div className="empty-source"><LoaderCircle size={22} className="spin"/><span>Opening source…</span></div>
      : file ? <><div className="code-meta"><span>{file.language}</span><span>{file.total_lines} lines</span>{start && <span className="text-cyan-300">Citation {start}–{end}</span>}</div>
        <div ref={codeRef} className="code-scroll">
          <SyntaxHighlighter language={languages[file.language] || 'text'} style={oneDark}
            showLineNumbers wrapLines lineProps={n => ({
              'data-line': n, style: { display:'block', ...(start && n >= start && n <= end ? {background:'rgba(42,196,184,.18)', borderLeft:'2px solid #5eead4'} : {}) },
            })}
            customStyle={{margin:0, padding:'14px 10px', background:'#10171d', fontSize:12, lineHeight:1.75, minHeight:'100%', overflow:'visible'}}
            codeTagProps={{style:{fontFamily:'ui-monospace, SFMono-Regular, Consolas, monospace'}}}
          >{file.content}</SyntaxHighlighter>
        </div></>
        : <div className="empty-source"><Code2 size={32}/><p>Open a file or a source citation.</p></div>}
  </section>
}
