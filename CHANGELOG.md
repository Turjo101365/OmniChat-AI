# Changelog

All notable changes to OmniChat AI. The `cited-doc-qa` skill has its own [changelog](skills/cited-doc-qa/CHANGELOG.md).

## Unreleased

## 1.2.0 (2 January 2027)

### Added
- Uploaded files are stored in MySQL (`document_files`), so they outlive a restart on hosts that wipe the disk. Files uploaded earlier are still read from `server/uploads`. Without a database, uploads stay on disk as before.
- CI checks on MySQL 8.0 and TiDB 8.5 that accounts, chats and files survive a restart (`npm run test:mysql` in `server/`).
- Answers across documents: `scope: "all"` or `documentIds: [..]` on `/api/langchain/rag/query`, `/rag/stream` and `/chat` (task `rag`) ranks the chunks of every chosen document as one pool; other users' ids answer 404. `RAG_MAX_DOCUMENTS` caps the pool (default 20).
- Conversation export: `GET /api/conversations/{id}/export?format=md|json` with each answer's numbered sources and citation check.
- OpenAPI 3.1 description at `/api/openapi.json` and a Swagger page at `/api/docs`; a test checks it lists exactly the routes Express serves.
- `cited-doc-qa` 1.3.0: an MCP server (`scripts/mcp_server.py`, standard library only) so Claude Desktop, Cursor and VS Code can use the skill's tools.
- Hybrid document search: BM25 keyword scores fused with vector similarity (Reciprocal Rank Fusion). `RETRIEVAL_MODE` and a per-request `mode` pick `hybrid`, `vector` or `keyword`. Each source now says how it was found.
- Chunk embeddings are saved in MySQL (`document_chunks.embedding`, `embedding_model`), so a restart reuses them; older chunks are embedded once and written back. Existing databases get the new columns on start.
- Live citations: `POST /api/langchain/rag/stream` sends the numbered sources first, then the answer piece by piece. In the app, each [n] in an answer is a button that opens the cited PDF page beside the passage the model saw; a Stop button ends the answer early.
- Citation check on every document answer (`verifyService.js`, same rules as the skill's `verify`): unknown source numbers, quotes not found in the cited source, statements without a citation and citations with little word overlap are listed under the answer.
- `GET /api/langchain/documents/{id}/file` returns the uploaded file.
- Accounts: a private guest session starts on the first visit (`POST /api/auth/guest`), and `register` turns it into a named account that keeps its chats and documents; `login` and `me` too. Passwords are hashed with bcrypt, tokens are JWTs, sign-in routes are rate limited.
- Per-user privacy: conversations, messages, documents, files, document answers and LangGraph state are checked against the signed-in user; anyone else's id answers 404. `AUTH_REQUIRED=false` keeps the old single-user mode.
- Usage dashboard (`/usage` page, `GET /api/usage`): answers, input and output tokens and cost per day, model and task for the signed-in user. Every chat, document answer and LangGraph run records its tokens (from the provider, or estimated when it reports none) and cost (OpenRouter's published prices, `MODEL_PRICES`, `:free` models at $0). Messages show their tokens and cost.
- Docker: a `Dockerfile` for the app and API in one image, and `docker compose up -d --build` for the whole app with MySQL; phpMyAdmin moved behind `--profile tools`. CI builds the image and checks it answers.
- `cited-doc-qa` 1.2.0: Excel (`.xlsx`) files, cited by sheet and cell range.
- Playwright end-to-end tests (`npm run test:e2e`, 10 tests, desktop and phone) run in CI against the built app with a stand-in model (`E2E_FAKE_MODEL=true`, refused when `NODE_ENV=production`).
- OCR with Tesseract (tesseract.js, offline language data from npm): scanned PDF pages and PNG, JPG, WEBP and BMP uploads become searchable, with the page marked as OCR. `OCR_ENABLED`, `OCR_LANGS` (`eng`, `eng+ben`), `OCR_MIN_CHARS`, `OCR_MAX_PAGES`.

### Changed
- With `DATABASE_URL` set, data is never kept in memory instead: the API answers 503 while the database cannot be reached, and the server keeps trying to connect.
- `/api/health` says `in-memory` when there is no database, where it used to say `connected`.
- `CLIENT_URL` takes several addresses, comma-separated.
- `render.yaml` has Render generate `JWT_SECRET`, so a restart signs nobody out.
- The database falls back to memory only when MySQL cannot be reached; a failing query is now an error instead of being written to memory.
- Rate limits read the visitor's IP behind a proxy (`TRUST_PROXY`).
- The document prompt numbers its sources and asks the model to cite them like [1]; chunks from one page share a number.
- The local vectorizer now reads letters in any script, so Bangla text gets real vectors (model id `local-hash-384-v2`).

### Fixed
- An upload that fails halfway no longer leaves part of a document, or its file, behind.

### Security
- Browsers on other websites can no longer call the API: only the app's own address and those in `CLIENT_URL` can, and `localhost` outside production. Every website could before.
- `DATABASE_URL` can ask for the server's certificate to be checked, with `?ssl={"rejectUnauthorized":true}`.

## 1.1.0 (21 December 2026)

### Added
- `cited-doc-qa` agent skill (version 1.1.0) in `skills/`: the document answering as a local script for Claude Code, Codex and Cursor, with citation checks, tests, evals and a demo.
- Server tests (`npm test` in `server/`) that need neither MySQL nor provider keys.
- GitHub Actions CI: server tests, skill tests and evals on Python 3.8 and 3.12, frontend build.
- MIT license, contributing guide, code of conduct, security policy, issue and pull request templates, Dependabot.

### Changed
- Web app redesigned in the portfolio style, with dark mode.
- README rewritten with architecture, LangGraph, skill and results sections.
- PDF chunks are split page by page, so every citation shows the exact page.

### Fixed
- PDF uploads failed with pdf-parse 2.x (`pdfParse is not a function`); they now use the 2.x API.
- With MySQL unreachable, the in-memory store now keeps uploaded documents and chunks, so document answers still work.
- Deleting a document now clears its cached vector store.
- `.env.example` had stray `+` characters on the LangSmith and Anthropic lines.

## 1.0.0

- Multi-provider chat (OpenRouter, Hugging Face, Botpress), document Q&A with LangChain.js RAG, four-node LangGraph flow, MySQL history, streaming and optional LangSmith tracing.
