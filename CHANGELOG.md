# Changelog

All notable changes to OmniChat AI. The `cited-doc-qa` skill has its own [changelog](skills/cited-doc-qa/CHANGELOG.md).

## Unreleased

### Added
- Hybrid document search: BM25 keyword scores fused with vector similarity (Reciprocal Rank Fusion). `RETRIEVAL_MODE` and a per-request `mode` pick `hybrid`, `vector` or `keyword`. Each source now says how it was found.
- Chunk embeddings are saved in MySQL (`document_chunks.embedding`, `embedding_model`), so a restart reuses them; older chunks are embedded once and written back. Existing databases get the new columns on start.
- OCR with Tesseract (tesseract.js, offline language data from npm): scanned PDF pages and PNG, JPG, WEBP and BMP uploads become searchable, with the page marked as OCR. `OCR_ENABLED`, `OCR_LANGS` (`eng`, `eng+ben`), `OCR_MIN_CHARS`, `OCR_MAX_PAGES`.

### Changed
- The local vectorizer now reads letters in any script, so Bangla text gets real vectors (model id `local-hash-384-v2`).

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
