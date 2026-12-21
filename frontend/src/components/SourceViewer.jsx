import { useEffect, useRef } from 'react'
import { Code2, Copy, LoaderCircle, FileCode2 } from 'lucide-react'
import SyntaxHighlighter from 'react-syntax-highlighter/dist/esm/prism-light'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'

import python from 'react-syntax-highlighter/dist/esm/languages/prism/python'
import javascript from 'react-syntax-highlighter/dist/esm/languages/prism/javascript'
import jsx from 'react-syntax-highlighter/dist/esm/languages/prism/jsx'
import typescript from 'react-syntax-highlighter/dist/esm/languages/prism/typescript'
import tsx from 'react-syntax-highlighter/dist/esm/languages/prism/tsx'
import java from 'react-syntax-highlighter/dist/esm/languages/prism/java'
import cpp from 'react-syntax-highlighter/dist/esm/languages/prism/cpp'
import c from 'react-syntax-highlighter/dist/esm/languages/prism/c'
import csharp from 'react-syntax-highlighter/dist/esm/languages/prism/csharp'
import go from 'react-syntax-highlighter/dist/esm/languages/prism/go'
import rust from 'react-syntax-highlighter/dist/esm/languages/prism/rust'
import markup from 'react-syntax-highlighter/dist/esm/languages/prism/markup'
import css from 'react-syntax-highlighter/dist/esm/languages/prism/css'
import sql from 'react-syntax-highlighter/dist/esm/languages/prism/sql'
import markdown from 'react-syntax-highlighter/dist/esm/languages/prism/markdown'
import json from 'react-syntax-highlighter/dist/esm/languages/prism/json'
import yaml from 'react-syntax-highlighter/dist/esm/languages/prism/yaml'
import toml from 'react-syntax-highlighter/dist/esm/languages/prism/toml'

SyntaxHighlighter.registerLanguage('python', python)
SyntaxHighlighter.registerLanguage('javascript', javascript)
SyntaxHighlighter.registerLanguage('jsx', jsx)
SyntaxHighlighter.registerLanguage('typescript', typescript)
SyntaxHighlighter.registerLanguage('tsx', tsx)
SyntaxHighlighter.registerLanguage('java', java)
SyntaxHighlighter.registerLanguage('cpp', cpp)
SyntaxHighlighter.registerLanguage('c', c)
SyntaxHighlighter.registerLanguage('csharp', csharp)
SyntaxHighlighter.registerLanguage('go', go)
SyntaxHighlighter.registerLanguage('rust', rust)
SyntaxHighlighter.registerLanguage('markup', markup)
SyntaxHighlighter.registerLanguage('css', css)
SyntaxHighlighter.registerLanguage('sql', sql)
SyntaxHighlighter.registerLanguage('markdown', markdown)
SyntaxHighlighter.registerLanguage('json', json)
SyntaxHighlighter.registerLanguage('yaml', yaml)
SyntaxHighlighter.registerLanguage('toml', toml)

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
      : file ? <><div className="code-meta"><span>{file.language}</span><span>{file.total_lines} lines</span>{start && <span className="text-lime-200">Citation {start}–{end}</span>}</div>
        <div ref={codeRef} className="code-scroll">
          <SyntaxHighlighter language={languages[file.language] || 'text'} style={oneDark}
            showLineNumbers wrapLines lineProps={n => ({
              'data-line': n, style: { display:'block', ...(start && n >= start && n <= end ? {background:'rgba(197,230,155,.14)', borderLeft:'2px solid #c5e69b'} : {}) },
            })}
            customStyle={{margin:0, padding:'14px 10px', background:'#17181a', fontSize:12, lineHeight:1.75, minHeight:'100%', overflow:'visible'}}
            codeTagProps={{style:{fontFamily:'ui-monospace, SFMono-Regular, Consolas, monospace'}}}
          >{file.content}</SyntaxHighlighter>
        </div></>
        : <div className="empty-source"><Code2 size={32}/><p>Open a file or a source citation.</p></div>}
  </section>
}
