# Damon
[![Live Demo](https://img.shields.io/badge/Live_Demo-Damon-brightgreen?style=for-the-badge)](https://damon-ai.pages.dev/)
AI-powered Codebase Intelligence Copilot using RAG, semantic search, AST-based parsing and LLMs.
## 🌐 Live Demo

**Try Damon:** https://damon-ai.pages.dev/

Damon's public demo allows developers to explore a pre-indexed GitHub repository, ask natural-language questions about its codebase, and inspect source citations without installing anything locally.

### Public Demo Capabilities

- AI-powered codebase question answering
- Semantic search and retrieval-augmented generation (RAG)
- Interactive repository file explorer
- Source citations with file paths and line numbers
- Integrated source code viewer

### Cloud Architecture

| Component | Technology |
|---|---|
| Frontend | React, Vite |
| Hosting | Cloudflare Pages |
| Backend | Cloudflare Workers |
| LLM | Qwen 2.5 Coder 32B |
| Embeddings | BGE Small EN v1.5 |
| Vector Database | Cloudflare Vectorize |
| Quota Management | Cloudflare Durable Objects |

### Public Demo Limitations

- One pre-indexed repository containing 35 files and 325 code chunks.
- Single-turn question answering.
- Approximately three requests per minute per client.
- 25 questions per day shared across all public demo visitors.
- AI-generated answers may be incomplete or inaccurate; verify answers against their source citations.
- Additional repository indexing and other local capabilities require running Damon locally.

### Public Demo Snapshot

The hosted demo uses an immutable repository snapshot from commit `c77dbe13f956`, containing 35 files and 325 code chunks.

The generated snapshot is not stored in Git. To regenerate it from the repository root, run:

```bash
python deployment/export_snapshot.py c77dbe13f956
```

The generated file is saved to `deployment/src/snapshot.json`.

The deployed Vectorize index must contain embeddings matching this snapshot.
