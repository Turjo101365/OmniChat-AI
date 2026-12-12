<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/banner-dark.svg?v=2">
    <img alt="OmniChat AI: One chat interface. Any model. Your documents." src="docs/brand/banner-light.svg?v=2" width="100%">
  </picture>
</p>

<h1 align="center">OmniChat AI</h1>

<p align="center">One chat interface, any model, your documents: a multi-provider AI chatbot with LangChain.js retrieval-augmented generation</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-18-20232A?logo=react&logoColor=61DAFB" alt="React 18">
  <img src="https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white" alt="Node.js and Express">
  <img src="https://img.shields.io/badge/LangChain.js-RAG-1C3C3C?logo=langchain&logoColor=white" alt="LangChain.js RAG">
  <img src="https://img.shields.io/badge/LangGraph-4%20nodes-1C3C3C?logo=langchain&logoColor=white" alt="LangGraph">
  <img src="https://img.shields.io/badge/OpenRouter-gateway-6566F1" alt="OpenRouter">
  <img src="https://img.shields.io/badge/Hugging%20Face-inference-FFD21E?logo=huggingface&logoColor=black" alt="Hugging Face inference">
  <img src="https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white" alt="MySQL">
  <img src="https://img.shields.io/badge/app-live%20on%20Render-46E3B7?logo=render&logoColor=black" alt="Live on Render">
</p>

<p align="center">Provider keys stay on the server; answers about your documents cite only what is in them.</p>

| | |
|---|---|
| **Live app** | <https://omnichat-ai-zqzu.onrender.com> (free hosting: the first visit can take a minute) |
| **Repository** | <https://github.com/Turjo101365/OmniChat-AI> |

<p align="center">
  <img src="docs/screens/overview.webp" width="1200" alt="OmniChat AI landing page: &quot;One unified platform. Any AI model you choose.&quot;">
</p>

## Contents

- [Overview](#overview)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Request lifecycle](#request-lifecycle)
- [RAG pipeline](#rag-pipeline)
- [Providers](#providers)
- [Quick start](#quick-start)
- [Deploy](#deploy)
- [Configuration](#configuration)
- [Reliability](#reliability)
- [Limitations](#limitations)
- [Security and privacy](#security-and-privacy)
- [Credits](#credits)
- [Team](#team)

## Overview

Chat apps are often tied to one vendor, expose API keys in the browser, and make up answers about private documents. OmniChat puts every chat behind a backend gateway that can switch between OpenRouter, Hugging Face and Botpress, grounds answers in uploaded documents with LangChain.js, and keeps multi-user history in MySQL.

Two rules hold everywhere: **LangChain orchestrates, it does not replace the model** (the providers still do inference), and **RAG answers come only from the retrieved context**.

### Key features

- **Multi-provider chat:** OpenRouter (GPT-4o, Claude, Gemini, DeepSeek and free models), Hugging Face serverless inference and Botpress, behind one interface.
- **Model picker:** list each provider's models and switch per conversation.
- **Document Q&A:** upload PDF, TXT or Markdown; answers are grounded in the top matching chunks.
- **LangGraph flow:** classifier → retriever → generator → refiner, with inspectable state per thread.
- **History:** conversations and messages saved in MySQL, with search and rename.
- **Streaming:** LangChain chat with a streaming endpoint.
- **Tracing:** optional LangSmith runs and status.

### Endpoints

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Health and database status |
| `POST /api/chat`, `/api/chat/huggingface`, `/openrouter`, `/botpress` | Direct chat through the provider gateway |
| `GET /api/providers`, `GET /api/providers/{provider}/models` | Providers and their models |
| `GET/POST /api/conversations`, `GET/PATCH/DELETE /api/conversations/{id}`, `GET /api/conversations/search` | Conversation history |
| `GET /api/conversations/{id}/messages` | Messages of a conversation |
| `POST /api/langchain/chat`, `POST /api/langchain/chat/stream` | LangChain chat with memory, streaming |
| `POST /api/langchain/documents/upload`, `GET /api/langchain/documents`, `DELETE /api/langchain/documents/{id}` | Document ingestion and management |
| `POST /api/langchain/rag/query` | Grounded question over the uploaded documents |
| `POST /api/langgraph/chat`, `GET /api/langgraph/state/{threadId}`, `GET /api/langgraph/topology` | LangGraph agent, state and graph |
| `GET /api/langsmith/status`, `GET /api/langsmith/runs` | Tracing status and recent runs |

## Screenshots

Every page, one picture each. Captured from a local run of the front end; no provider keys were configured, so no replies are shown.

<table>
<tr><td width="50%" valign="top"><img src="docs/screens/pages/home.webp" alt="Landing"><br><sub><b>Landing</b></sub></td><td width="50%" valign="top"><img src="docs/screens/pages/features.webp" alt="Features"><br><sub><b>Features</b></sub></td></tr>
<tr><td width="50%" valign="top"><img src="docs/screens/pages/more.webp" alt="Providers &amp; RAG"><br><sub><b>Providers &amp; RAG</b></sub></td><td width="50%" valign="top"><img src="docs/screens/pages/chat.webp" alt="Chat workspace"><br><sub><b>Chat workspace</b></sub></td></tr>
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
| `docker-compose.yml` | MySQL 8 and phpMyAdmin for local development |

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

| # | Step | What it does |
|---|---|---|
| 1 | Parse | `pdf-parse` extracts text and metadata (PDF, TXT, MD) |
| 2 | Chunk | `RecursiveCharacterTextSplitter`, 1,000 characters with 200 overlap; chunks saved in `document_chunks` |
| 3 | Index | Chunks embedded into an in-memory vector store |
| 4 | Retrieve | Top 4 chunks by similarity |
| 5 | Prompt | System prompt: answer only from the provided context |
| 6 | Generate | The selected provider model writes the answer |

## Providers

| Provider | Integration | Example models |
|---|---|---|
| OpenRouter | API gateway (`@langchain/openai`, axios) | GPT-4o, Claude 3.5 Haiku, Gemini 2.0 Flash, DeepSeek Chat, free models |
| Hugging Face | Serverless inference (`@huggingface/inference`) | Llama 3.2 3B / 3.1 8B, Mistral 7B, Qwen 2.5 72B |
| Botpress | Bot webhook API | Pre-configured assistant |

## Quick start

```bash
cp .env.example .env              # add OPENROUTER_API_KEY and/or HF_TOKEN
docker compose up -d              # MySQL on 3309, phpMyAdmin on 8090
cd server && npm install && npm run dev      # API on http://localhost:5002
npm install && npm run dev                   # SPA on http://localhost:5173
```

Or run both with `npm run dev:all`. Check the API with `curl http://localhost:5002/api/health`.

## Deploy

| Part | Service | Notes |
|---|---|---|
| App | Render web service `omnichat-ai` (free) | `render.yaml`: builds the SPA, `npm start` serves it with the API; health check `/api/health` |
| Database | MySQL via `DATABASE_URL` | Provider and LangSmith keys are set in the Render dashboard |

## Configuration

Settings come from `.env`; see `.env.example`.

| Var | Default | Meaning |
|---|---|---|
| `PORT` | `5002` | API port |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` or `DATABASE_URL` | `127.0.0.1`, `3309`, `ai_chatbot` | MySQL |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | none, a free model | OpenRouter |
| `HF_TOKEN`, `HF_MODEL` | none, Qwen 2.5 72B | Hugging Face |
| `BOTPRESS_BOT_ID`, `BOTPRESS_API_KEY`, `BOTPRESS_WORKSPACE_ID` | none | Botpress |
| `ANTHROPIC_API_KEY` | none | Optional Anthropic model |
| `LANGSMITH_*` | — | Optional tracing |
| `CLIENT_URL` | `http://localhost:5173` | Allowed origin |

## Reliability

| Layer | What it does |
|---|---|
| Rate limits | 300 requests per 15 minutes on the API, 60 chat requests per minute |
| Providers | A provider outage is caught; the conversation is kept and the user gets a clear error |
| Errors | `errorHandler.js` removes secrets and credentials from error messages |
| Database | Prepared statements through `mysql2` everywhere |

## Limitations

- Answer quality depends on the upstream model and the API keys you configure.
- The vector store is in memory, so embeddings are rebuilt after a restart (chunks stay in MySQL).
- There is no automated test suite yet.
- The screenshots come from a local run with no provider keys, so no replies are shown.

## Security and privacy

- Provider keys live only in backend environment variables; nothing secret reaches the browser or the database.
- Uploaded documents and chats are stored in your own MySQL database.
- Questions and retrieved chunks are sent to the chosen provider, and to LangSmith only if tracing is on.

## Credits

- Open-source packages: React, Vite, Tailwind CSS, react-markdown; Express, LangChain.js, LangGraph, LangSmith, `@huggingface/inference`, `@botpress/client`, mysql2, pdf-parse, multer.
- Original full write-up: [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md).
- License: none yet; all rights reserved by the author until one is added.

## Team

| Name | Role | GitHub |
|---|---|---|
| Tanmoy Chowdhury Turjo | Full-stack architecture, AI integrations, RAG | [@Turjo101365](https://github.com/Turjo101365) |

---

<p align="center"><sub>Part of <a href="https://github.com/Turjo101365">Tanmoy Chowdhury Turjo</a>’s portfolio · <a href="https://turjo-portfolio.onrender.com">turjo-portfolio.onrender.com</a></sub></p>
