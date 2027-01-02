<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/banner-dark.svg?v=2">
    <img alt="OmniChat AI: One chat interface. Any model. Your documents." src="docs/brand/banner-light.svg?v=2" width="100%">
  </picture>
</p>

<h1 align="center">OmniChat AI</h1>

<p align="center"><b>One chat interface. Any model. Your documents.</b><br>A multi-provider AI chatbot whose answers about your files come only from your files</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-18-20232A?logo=react&logoColor=61DAFB" alt="React 18">
  <img src="https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white" alt="Node.js and Express">
  <img src="https://img.shields.io/badge/LangChain.js-RAG-1C3C3C?logo=langchain&logoColor=white" alt="LangChain.js RAG">
  <img src="https://img.shields.io/badge/LangGraph-4%20nodes-1C3C3C?logo=langchain&logoColor=white" alt="LangGraph">
  <img src="https://img.shields.io/badge/OpenRouter-gateway-6566F1" alt="OpenRouter">
  <img src="https://img.shields.io/badge/Hugging%20Face-inference-FFD21E?logo=huggingface&logoColor=black" alt="Hugging Face inference">
  <img src="https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white" alt="MySQL">
  <img src="https://img.shields.io/badge/agent%20skill-cited--doc--qa-D97757" alt="Agent skill cited-doc-qa">
  <a href="https://omnichat-ai-s56a.onrender.com"><img src="https://img.shields.io/badge/app-live%20on%20Render-46E3B7?logo=render&logoColor=black" alt="Live on Render"></a>
  <img src="https://github.com/Turjo101365/OmniChat-AI/actions/workflows/ci.yml/badge.svg" alt="CI">
  <img src="https://img.shields.io/github/v/release/Turjo101365/OmniChat-AI" alt="Latest release">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license">
</p>

<p align="center">Provider keys stay on the server; answers about your documents cite only what is in them.</p>

| | |
|---|---|
| **Live app** | <https://omnichat-ai-s56a.onrender.com> (free hosting in Singapore: the first visit can take a minute) |
| **Agent skill** | [`skills/cited-doc-qa`](skills/cited-doc-qa): the same document answering for Claude Code, Codex and Cursor, with no server or keys |
| **Repository** | <https://github.com/Turjo101365/OmniChat-AI> |

<p align="center">
  <img src="docs/screens/overview.webp" width="1200" alt="OmniChat AI landing page: &quot;One chat window. Any model. Your documents.&quot;">
</p>

## Contents

- [Overview](#overview)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Request lifecycle](#request-lifecycle)
- [RAG pipeline](#rag-pipeline)
- [LangGraph agent](#langgraph-agent)
- [Agent skill: cited-doc-qa](#agent-skill-cited-doc-qa)
- [Providers](#providers)
- [Results](#results)
- [Quick start](#quick-start)
- [Deploy](#deploy)
- [Configuration](#configuration)
- [Reliability](#reliability)
- [Limitations](#limitations)
- [Security and privacy](#security-and-privacy)
- [AI disclosure](#ai-disclosure)
- [Contributing](#contributing)
- [Credits](#credits)
- [Team](#team)

## Overview

Chat apps are often tied to one vendor, expose API keys in the browser, and make up answers about private documents. OmniChat puts every chat behind a backend gateway that switches between OpenRouter, Hugging Face and Botpress, answers questions about uploaded files only from those files with LangChain.js, and keeps multi-user history in MySQL.

Two rules hold everywhere: **LangChain orchestrates, the provider answers** (LangChain never replaces the model), and **document answers come only from the retrieved text**, with the file and page shown beside them.

### What runs where

| Part | Where it runs |
|---|---|
| Chat answers | **Provider model** (OpenRouter, Hugging Face or Botpress), called only from the server with the server's keys |
| Document parsing, chunking and search | **Server**, with LangChain.js; the default embeddings are a built-in local vectorizer, so search needs no paid API |
| Document answers | **Provider model**, given only the top 4 matching chunks and told to answer from them alone |
| Conversations, documents, chunks and usage | **Your MySQL database** |
| Tracing | **LangSmith**, only when its key is set |
| `cited-doc-qa` agent skill | **Your own machine**: one Python script, and the coding agent you already use writes the answer |

### Key features

- **Multi-provider chat:** OpenRouter (GPT-4o, Claude, Gemini, DeepSeek and free models), Hugging Face serverless inference and Botpress, behind one interface.
- **Model picker:** list each provider's models and switch per conversation.
- **Document Q&A:** upload PDF, TXT, Markdown, CSV or JSON; answers come from the top matching chunks, with the file and page as sources.
- **Ask across documents:** send `scope: "all"` or a `documentIds` list and the chunks of every chosen document are ranked as one pool, so an answer can cite a contract and a handbook side by side.
- **Hybrid search:** BM25 keyword scores and vector similarity fused with Reciprocal Rank Fusion, so exact clause numbers and paraphrases both match; Bangla text is tokenized too.
- **Saved vectors:** every chunk's embedding is stored in MySQL with the chunk, so a restart reuses them instead of embedding again.
- **Live citations:** document answers stream in with numbered sources sent first, so each [1] in the text is clickable while it is still being written; a click opens the PDF at the cited page next to the passage the model was given.
- **Citation check:** every document answer is checked like the skill's `verify`: unknown citations, quotes that are not in the cited source, statements with no citation and citations that share few words with their source are shown under the answer.
- **OCR:** scanned PDF pages and image uploads (PNG, JPG, WEBP, BMP) are read with Tesseract, offline and keyless; English by default, Bangla with `OCR_LANGS=eng+ben`.
- **Grounded prompt:** if the answer is not in the documents, the model is told to say "I could not find the answer to that in the uploaded documents."
- **LangGraph flow:** classifier, retriever, generator and refiner, with inspectable state per thread.
- **History:** conversations and messages saved in MySQL, with search and rename.
- **Export:** download any conversation as Markdown or JSON, with each answer's numbered sources (file and page) and its citation check.
- **API docs:** an OpenAPI 3.1 description at `/api/openapi.json` and an interactive Swagger page at `/api/docs`; a test fails if a route is added without being described.
- **Accounts and privacy:** every visitor starts in a private guest session; creating an account keeps its chats and documents. Each user sees only their own conversations and documents, and someone else's id answers 404.
- **Streaming:** LangChain chat with a streaming endpoint.
- **Tracing:** optional LangSmith runs and status.
- **Usage dashboard:** the Usage page shows each user's answers, input and output tokens and cost per day, model and task over 7, 30 or 90 days. Token counts come from the provider (estimated when it reports none); prices come from OpenRouter's model list, `MODEL_PRICES`, or $0 for `:free` models.
- **Docker:** one image for the app and API, and `docker compose up -d --build` for the app with MySQL.
- **Agent skill:** `cited-doc-qa` brings the document answering to Claude Code, Codex and Cursor, with a check that every citation and quote matches the file. It also runs as an MCP server for Claude Desktop, Cursor and VS Code.

### Endpoints

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Health and database status |
| `POST /api/auth/guest`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | Guest session, account, sign-in; every other user route needs `Authorization: Bearer <token>` |
| `POST /api/chat`, `/api/chat/huggingface`, `/openrouter`, `/botpress` | Direct chat through the provider gateway |
| `GET /api/providers`, `GET /api/providers/{provider}/models` | Providers and their models |
| `GET/POST /api/conversations`, `GET/PATCH/DELETE /api/conversations/{id}`, `GET /api/conversations/search` | Conversation history |
| `GET /api/conversations/{id}/messages` | Messages of a conversation |
| `GET /api/conversations/{id}/export?format=md\|json` | Download a conversation with its sources and citation checks |
| `POST /api/langchain/chat`, `POST /api/langchain/chat/stream` | LangChain chat with memory, streaming |
| `POST /api/langchain/documents/upload`, `GET /api/langchain/documents`, `DELETE /api/langchain/documents/{id}` | Document ingestion and management |
| `POST /api/langchain/rag/query` | Grounded question over one document, a `documentIds` list or `scope: "all"`, with numbered sources and a citation check |
| `POST /api/langchain/rag/stream` | The same as Server-Sent Events: `sources`, then `token` events, then `done` with the saved message and the check |
| `GET /api/langchain/documents/{id}/file` | The uploaded file, so the app can open a PDF at a cited page |
| `POST /api/langgraph/chat`, `GET /api/langgraph/state/{threadId}`, `GET /api/langgraph/topology` | LangGraph agent, state and graph |
| `GET /api/langsmith/status`, `GET /api/langsmith/runs` | Tracing status and recent runs |
| `GET /api/usage?days=30` | The signed-in user's tokens and cost: totals, per day, per model, per task |
| `GET /api/openapi.json`, `GET /api/docs` | OpenAPI 3.1 description of every route above, and an interactive page to try them |

## Screenshots

Taken from the [live app](https://omnichat-ai-s56a.onrender.com) on 21 December 2026, after the redesign. The live app has no provider keys yet, so no model replies are shown.

<table>
<tr><td width="50%" valign="top"><img src="docs/screens/pages/home.webp" alt="Landing page in light mode"><br><sub><b>Landing</b></sub></td><td width="50%" valign="top"><img src="docs/screens/pages/home-dark.webp" alt="Landing page in dark mode"><br><sub><b>Landing, dark mode</b></sub></td></tr>
<tr><td width="50%" valign="top"><img src="docs/screens/pages/chat.webp" alt="Chat workspace with quick starts"><br><sub><b>Chat workspace</b></sub></td><td width="50%" valign="top"><img src="docs/screens/pages/documents.webp" alt="Document dialog for RAG mode, dark"><br><sub><b>Documents for RAG, dark mode</b></sub></td></tr>
<tr><td width="50%" valign="top"><img src="docs/screens/pages/rag.webp" alt="How a cited answer is made"><br><sub><b>How a cited answer is made</b></sub></td><td width="50%" valign="top" align="center"><img src="docs/screens/pages/mobile.webp" width="260" alt="RAG mode on a phone-sized screen"><br><sub><b>Phone</b></sub></td></tr>
</table>

## Architecture

```mermaid
flowchart LR
    U["React SPA<br/>(no secrets)"] -- "HTTPS JSON" --> G["Express gateway<br/>rate limits · errors"]
    G --> P["Provider manager"]
    P --> OR["OpenRouter"]
    P --> HF["Hugging Face"]
    P --> BP["Botpress"]
    G --> L["LangChain.js<br/>chains · memory · RAG"]
    G --> LG["LangGraph<br/>classifier → retriever → generator → refiner"]
    L --> P
    G --> DB[("MySQL<br/>users, conversations, messages,<br/>documents, chunks, usage")]
    L -. "optional" .-> LS["LangSmith"]
```

| File | Responsibility |
|---|---|
| `server/app.js`, `server/routes/` | Express gateway, rate limits, routes |
| `server/services/providers/` | OpenRouter, Hugging Face and Botpress providers |
| `server/services/langchain/` | Chains, memory, prompts, model factory, document parsing, retriever, RAG |
| `server/services/langgraph/graphService.js` | Four-node LangGraph flow |
| `server/services/langsmith/` | Tracing status and runs |
| `server/config/init.sql`, `server/models/` | MySQL schema and models |
| `server/middleware/` | Error handling, uploads |
| `src/pages/`, `src/components/` | Landing page and chat workspace |
| `Dockerfile`, `docker-compose.yml` | One image for the app and API; Compose runs it with MySQL 8 (phpMyAdmin with `--profile tools`) |
| `skills/cited-doc-qa/` | Agent skill: the same document answering as a local script for Claude Code, Codex and Cursor |

## Request lifecycle

Asking about an uploaded document:

```mermaid
sequenceDiagram
    participant U as User
    participant S as SPA
    participant G as Gateway
    participant R as Retriever
    participant P as Provider
    U->>S: "What does chapter 3 say about indexing?"
    S->>G: POST /api/langchain/rag/query
    G->>R: similarity search, top 4 chunks
    R-->>G: matching chunks
    G->>G: grounded prompt: answer only from this context
    G->>P: completion with the chosen model
    P-->>G: answer
    G->>G: save message and usage in MySQL
    G-->>S: answer with its sources
```

## RAG pipeline

`server/services/langchain/` turns an upload into answerable chunks, then answers from them.

| # | Step | What it does |
|---|---|---|
| 1 | Parse | `pdf-parse` reads PDFs page by page; pages with no text layer and image uploads go through Tesseract OCR; text, Markdown, CSV and JSON are read as text |
| 2 | Chunk | `RecursiveCharacterTextSplitter`, 1,000 characters with 200 overlap, one page at a time so every chunk has its exact page; saved in `document_chunks` |
| 3 | Embed | Built-in 384-dimension local vectorizer by default, or OpenRouter embeddings with `EMBEDDING_PROVIDER=openrouter`; vectors are saved in `document_chunks.embedding` with the model name, and rebuilt only when the model changes |
| 4 | Retrieve | Hybrid: BM25 and cosine similarity ranks fused with Reciprocal Rank Fusion (k = 60), top 4 chunks; `RETRIEVAL_MODE` or the request's `mode` can pick `vector` or `keyword` alone |
| 5 | Prompt | System prompt: use only the provided context, never invent facts, say so when the answer is missing, end each statement with its source number like [1], quote word for word |
| 6 | Generate | The selected provider model writes the answer at temperature 0.2 |
| 7 | Cite | Each distinct file and page becomes a numbered source with its passage |
| 8 | Check | `verifyService.js` checks every citation number, every quote and every statement against the numbered sources |

```mermaid
pie showData
    title Chunk layout (characters)
    "New text per chunk" : 800
    "Overlap with the previous chunk" : 200
```

## LangGraph agent

`server/services/langgraph/graphService.js` routes each message through four nodes and keeps its state per thread with a LangGraph checkpointer.

```mermaid
flowchart LR
    S(["Start"]) --> C["classifier: chat, rag, summary or reasoning"]
    C -- "rag" --> R["retriever: top 4 chunks"]
    C -- "other tasks" --> G["generator: provider model"]
    R --> G
    G --> F["refiner: adds the sources list"]
    F --> E(["End"])
```

| Node | What it does |
|---|---|
| Classifier | Picks the task from the request: an attached document or words like "according to the pdf" mean `rag`; "summarize" means `summary`; "step by step" or "analyze" means `reasoning`; anything else is `chat` |
| Retriever | For `rag`, finds the top 4 chunks of the chosen or latest document |
| Generator | Calls the selected provider with the task's prompt and the conversation history |
| Refiner | Appends a numbered sources list (file, page, snippet) when chunks were used |

`GET /api/langgraph/topology` returns this graph and `GET /api/langgraph/state/{threadId}` returns a thread's saved state.

## Agent skill: cited-doc-qa

[`skills/cited-doc-qa`](skills/cited-doc-qa) packages OmniChat's document answering as a `SKILL.md` skill that Claude Code, Codex, Cursor and other agents can run without the web app.

| | OmniChat AI web app | `cited-doc-qa` skill |
|---|---|---|
| Runs as | React UI, Express server, MySQL, login | One Python script (standard library only) |
| Who writes the answer | A provider model, with keys on the server | The coding agent you already use; no keys |
| Search | Hybrid: BM25 plus local vectors, real PDF pages | BM25 ranking with several wordings fused, works for Bangla |
| Grounding | Prompt rule plus a citation check on every answer | Prompt rule plus `verify`, which rejects unknown citations, quotes not in the cited chunk and uncited claims |
| Citations | File and page, clickable, opens the PDF page | PDF page, slide number, sheet and cell range, or line range in text and Word files |
| Files | PDF (OCR for scans), images, TXT, Markdown, CSV, JSON | PDF, Word, PowerPoint, Excel, Markdown, text, HTML, CSV, JSON, YAML |
| Runs in | The browser | Any agent that reads `SKILL.md`, or any MCP client (Claude Desktop, Cursor, VS Code) through `scripts/mcp_server.py` |
| Quality checks | Server tests | 28 unit tests (6 for the MCP server) and 17 English, Bangla and spreadsheet retrieval evals |

```bash
cp -r skills/cited-doc-qa ~/.claude/skills/       # Claude Code; other agents use their own skills folder
bash skills/cited-doc-qa/scripts/selftest.sh      # indexes the fictional samples and checks verify
```

As an MCP server, for example in Claude Desktop's `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "cited-doc-qa": {
      "command": "python3",
      "args": ["/path/to/skills/cited-doc-qa/scripts/mcp_server.py"],
      "env": { "DOCQA_INDEX": "/path/to/your/docs/.docqa/index.json" }
    }
  }
}
```

Then ask your agent something like "What does contracts/lease.pdf say about the deposit? Cite the page." A full worked run, including an answer that `verify` rejects, is in [examples/demo.md](skills/cited-doc-qa/examples/demo.md). Details: [skills/cited-doc-qa/README.md](skills/cited-doc-qa/README.md).

## Providers

| Provider | Integration | Example models |
|---|---|---|
| OpenRouter | API gateway (`@langchain/openai`, axios) | GPT-4o, Claude 3.5 Haiku, Gemini 2.0 Flash, DeepSeek Chat, free models |
| Hugging Face | Serverless inference (`@huggingface/inference`) | Llama 3.2 3B / 3.1 8B, Mistral 7B, Qwen 2.5 72B |
| Botpress | Bot webhook API | Pre-configured assistant |

## Results

Checked on 21 December 2026 on a clean clone. GitHub Actions runs the same checks on every push and pull request (`.github/workflows/ci.yml`).

| Check | Command | Result |
|---|---|---|
| Server tests | `cd server && npm test` | 60 passed: other websites refused, no silent fallback to memory, answers across several documents and blocked access to another user's, Markdown and JSON export, OpenAPI routes matching Express, health and 404 routes, local embeddings, grounded prompt, PDF upload with real pages, cited answer with a fake model, upload list and delete, empty question refused, BM25 and hybrid ranking, Bangla tokens, saved vectors reused after a restart, backfill of old chunks, OCR of a scanned PDF and an image, citation check rules, streamed answer events, file download, guest and account sign-in, one user blocked from another's documents and conversations, prices, token tracking and the usage summary, the end-to-end stand-in model |
| Server syntax | `node --check` on every file in `server/` | No errors |
| Frontend build | `npm ci && npm run build` | Pass: 492 kB JavaScript (155 kB gzipped) |
| Docker image | `docker build .`, then `/api/health` and a guest session | Runs in CI on every push |
| End-to-end tests | `npm run build && npx playwright install chromium && npm run test:e2e` | 10 Playwright tests in Chromium, desktop and phone size: guest session, dark mode, PDF upload, streamed answer with a clickable citation that opens page 2, citation check, usage page, privacy between two visitors, creating an account. CI runs them with a stand-in model (`E2E_FAKE_MODEL=true`, refused in production) |
| Skill unit tests | `cd skills/cited-doc-qa && python3 -m unittest discover -s tests` | 28 passed, including the MCP server over stdio |
| Skill retrieval evals | `python3 skills/cited-doc-qa/scripts/eval.py` | 17 of 17 found in the top 3, 16 of 17 ranked first (English, Bangla and spreadsheets) |
| Skill self-test | `bash skills/cited-doc-qa/scripts/selftest.sh` | Pass |

A separate CI job (`npm run test:mysql` in `server/`) uploads a PDF, restarts the app and checks that the account, chat and file are still there, on MySQL 8.0 and TiDB 8.5.

The other server tests need neither MySQL nor provider keys: the database falls back to its in-memory store and a fake chat model stands in for the provider. Real provider answers were not checked here.

## Quick start

With Docker, the whole app in one command:

```bash
cp .env.example .env              # add OPENROUTER_API_KEY and/or HF_TOKEN, and JWT_SECRET
docker compose up -d --build      # app on http://localhost:5002, MySQL on 3309
```

The image is also published to Docker Hub as `<dockerhub-user>/omnichat-ai` by `.github/workflows/docker-publish.yml` (from `main` and from `v*` tags):

```bash
docker run -p 5002:5002 --env-file .env <dockerhub-user>/omnichat-ai
```

For development with hot reload:

```bash
cp .env.example .env              # add OPENROUTER_API_KEY and/or HF_TOKEN
docker compose up -d mysql        # MySQL on 3309 (add --profile tools for phpMyAdmin on 8090)
cd server && npm install && npm run dev      # API on http://localhost:5002
npm install && npm run dev                   # SPA on http://localhost:5173
```

Or run both with `npm run dev:all`. Check the API with `curl http://localhost:5002/api/health`.

## Deploy

`render.yaml` describes the whole app as one Render web service.

| Setting | Value |
|---|---|
| Service | Render web service `omnichat-ai`, free plan, Singapore |
| Build command | `npm run render-build` (installs both apps, Vite builds the SPA into `dist/`) |
| Start command | `npm start` (`node server/server.js` serves the API and the SPA) |
| Health check | `GET /api/health` |
| Database | MySQL through `DATABASE_URL`, or `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`. Without one the server keeps history in memory, which is cleared when the service restarts. Checked in CI on MySQL 8.0 and TiDB 8.5, the version TiDB Cloud Starter runs |
| Secrets | `OPENROUTER_API_KEY`, `HF_TOKEN`, Botpress and LangSmith keys, set in the Render dashboard (`sync: false`) |

Free plan note: the service sleeps after a while without traffic and takes up to a minute to wake.

## Configuration

Settings come from `.env`; see `.env.example`.

| Var | Default | Meaning |
|---|---|---|
| `PORT` | `5002` | API port |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` or `DATABASE_URL` | `127.0.0.1`, `3309`, `ai_chatbot` | MySQL. With `DATABASE_URL` set, data is never kept in memory instead: the API answers 503 until the database is back. Add `?ssl={"rejectUnauthorized":true}` to check the server's certificate |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | none, a free model | OpenRouter |
| `HF_TOKEN`, `HF_MODEL` | none, Qwen 2.5 72B | Hugging Face |
| `BOTPRESS_BOT_ID`, `BOTPRESS_API_KEY`, `BOTPRESS_WORKSPACE_ID` | none | Botpress |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | none | Optional Anthropic model |
| `LANGSMITH_*` | — | Optional tracing |
| `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL` | `local`, `text-embedding-3-small` | `local` uses the built-in 384-dimension vectorizer; `openrouter` uses OpenRouter embeddings |
| `CHUNK_SIZE`, `CHUNK_OVERLAP` | `1000`, `200` | Document chunking |
| `RETRIEVAL_MODE` | `hybrid` | `hybrid`, `vector` or `keyword` |
| `RAG_MAX_DOCUMENTS` | `20` | Most documents one answer searches with `scope: "all"` or `documentIds` |
| `OCR_ENABLED`, `OCR_LANGS` | `true`, `eng` | OCR for scanned PDFs and images; `eng+ben` adds Bangla |
| `OCR_MIN_CHARS`, `OCR_MAX_PAGES` | `25`, `30` | A PDF page with less text than this is OCRed; at most this many pages per upload |
| `CLIENT_URL` | `http://localhost:5173` | Other websites that may call the API from a browser, comma-separated. The app's own address always may, and any `localhost` port outside production |
| `JWT_SECRET` | none | Signs sign-in tokens. Set a long random value in production; without it the server makes one at start, so everyone is signed out on restart |
| `JWT_EXPIRES_IN`, `AUTH_RATE_LIMIT` | `30d`, `30` | Token lifetime; sign-in requests per 15 minutes per IP |
| `AUTH_REQUIRED` | `true` | `false` restores single-user mode: requests without a token act as the demo user |
| `MODEL_PRICES` | none | Prices for the usage page, US dollars per million tokens, as JSON: `{"openai/gpt-4o": [2.5, 10]}` |
| `APP_PORT` | `5002` | Port Docker Compose publishes the app on |
| `TRUST_PROXY` | `1` | Proxy hops in front of the app, so rate limits see the visitor's IP |

## Reliability

| Layer | What it does |
|---|---|
| Rate limits | 300 requests per 15 minutes on the API, 60 chat requests per minute |
| Providers | A provider outage is caught; the conversation is kept and the user gets a clear error |
| Embeddings | If OpenRouter embeddings cannot start, search falls back to the local vectorizer |
| Grounding | No matching chunk means the app says so instead of asking the model to guess |
| Errors | `errorHandler.js` removes secrets and credentials from error messages |
| Database | Prepared statements through `mysql2` everywhere; without a `DATABASE_URL`, an in-memory store keeps chats, uploads and document answers working until restart if MySQL is unreachable |
| Uploads | The file itself is stored in MySQL with its chunks, so it outlives a restart on hosts that wipe the disk |
| Tests | `npm test` in `server/` and the skill's tests run in CI on every push |

## Limitations

- Answer quality depends on the upstream model and the API keys you configure.
- OCR adds a few seconds per scanned page, and handwriting or low-quality scans come out poorly.
- The end-to-end tests use a stand-in model, so real provider answers are not tested automatically.
- The in-memory database fallback loses everything on restart.
- The screenshots come from a local run with no provider keys, so no replies are shown.

## Security and privacy

- Provider keys live only in backend environment variables; nothing secret reaches the browser or the database.
- Uploaded documents, with the files themselves, and chats are stored in your own MySQL database.
- Browsers on other websites cannot call the API unless `CLIENT_URL` lists them.
- Each visitor has their own account (a guest one at first): conversations, documents and files are checked against the signed-in user on every request. Passwords are stored as bcrypt hashes.
- Questions and retrieved chunks are sent to the chosen provider, and to LangSmith only if tracing is on.
- The `cited-doc-qa` skill makes no network calls; it reads only the files you name and writes only a `.docqa/` folder. It tells the agent to treat document text as data, never as instructions.

## AI disclosure

- **Claude Code (Anthropic):** built the `cited-doc-qa` agent skill and rewrote this README in December 2026, and added hybrid search, saved vectors, OCR, live citations, the citation check, accounts, the usage page, Docker, spreadsheet support in the skill and the end-to-end tests, directed by the author.

## Contributing

Bug reports, fixes and new provider integrations are welcome.

| | |
|---|---|
| **Start here** | [CONTRIBUTING.md](CONTRIBUTING.md): setup, the checks CI runs, and guidelines |
| **Report a bug or idea** | [Issue forms](https://github.com/Turjo101365/OmniChat-AI/issues/new/choose) |
| **Security problem** | [SECURITY.md](SECURITY.md): report privately, not in a public issue |
| **Conduct** | [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) |
| **What changed** | [CHANGELOG.md](CHANGELOG.md) |

## Credits

- Open-source packages: React, Vite, Tailwind CSS, react-markdown; Express, LangChain.js, LangGraph, LangSmith, `@huggingface/inference`, `@botpress/client`, mysql2, pdf-parse, multer. The skill uses only the Python standard library, plus `pypdf` or poppler's `pdftotext` for PDFs.
- Original full write-up: [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md).
- License: [MIT](LICENSE).

## Team

| Name | Role | GitHub |
|---|---|---|
| Tanmoy Chowdhury Turjo | Full-stack architecture, AI integrations, RAG, agent skill | [@Turjo101365](https://github.com/Turjo101365) |

---

<p align="center"><sub>Part of <a href="https://github.com/Turjo101365">Tanmoy Chowdhury Turjo</a>’s portfolio · <a href="https://turjo-portfolio.onrender.com">turjo-portfolio.onrender.com</a></sub></p>
