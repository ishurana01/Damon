# Damon frontend

The React dashboard calls the existing Day 5 FastAPI service. It contains a repository selector, synchronous indexing, repository statistics, a filterable directory tree, a conversation per repository, explicit follow-up mode, line-numbered syntax-highlighted source viewing and clickable citations.

## Run locally

Use two terminals in the Damon project. In the first, activate the Python virtual environment and run:

```cmd
python -m uvicorn app.api.server:app --host 127.0.0.1 --port 8000
```

Keep Ollama running with qwen3:4b installed. Close other Qdrant demo processes.

In the other terminal:

```cmd
cd frontend
npm install
npm test
npm run dev
```

Open http://127.0.0.1:5173. The backend must allow that origin (already configured in Day 5). Vite's port is fixed to avoid CORS problems.

For a production build use `npm run build`, and for local preview use `npm run preview`. For another backend URL copy .env.example to .env.local and adjust it; configure backend CORS to match. Never place secrets in VITE_ environment variables.

## Check the integration

1. Confirm API online and select the previously indexed Damon repository.
2. Confirm the 25 files, 2,338 lines, and 125 chunks for the previously indexed version.
3. Ask "How does the hybrid chunker enforce the embedding model token limit?"
4. Open a returned citation and confirm the highlighted source line.
5. Enable Follow-up and ask a related question.
6. Start a new chat and verify the Follow-up box is disabled until a supported reply.
7. Index a trusted public repository (or reuse an unchanged registered repository).

## Limitations

This is a local single-user frontend. It has no authentication and should not be published to untrusted users with the current backend. API online indicates HTTP health only. Model generation may take tens of seconds and indexing may take longer. Message histories are kept in browser memory and backend conversation anchors are held in server memory; reloads/restarts do not preserve everything. A new chat resolves expired backend sessions. The frontend cannot verify the factual correctness of the LLM's claims beyond displaying returned evidence.
