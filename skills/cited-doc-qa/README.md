# cited-doc-qa

An agent skill for Claude Code, Codex, Cursor and other agents that read `SKILL.md`. It answers questions about your own documents using only what they say, puts a page-level citation on every claim, and checks each citation and quote with a script before you see the answer.

By Tanmoy Chowdhury Turjo ([@Turjo101365](https://github.com/Turjo101365)), built from the retrieval-augmented answering in [OmniChat AI](https://github.com/Turjo101365/OmniChat-AI).

## What it does

- Reads PDF, Word (`.docx`), Markdown, text, HTML, CSV, JSON and YAML files you point it at.
- Splits them into overlapping chunks (1,000 characters, 200 overlap, the same defaults as OmniChat AI) and keeps real PDF page numbers.
- Ranks chunks for a question with BM25, works offline, and handles non-English text such as Bangla.
- Has the agent answer only from the retrieved chunks, citing each claim as `[C12]`.
- Runs `verify`, which fails the answer if a citation does not exist, a quoted figure is not in the chunk it cites, or a factual sentence has no citation.
- Says "I could not find the answer to that in the provided documents." when the files do not cover the question.

## How it differs from OmniChat AI

| OmniChat AI (web app) | cited-doc-qa (skill) |
|---|---|
| React UI, Express server, MySQL, login | One Python script, no server or database |
| Provider keys (OpenRouter, Hugging Face) on the server | No keys: the agent you already use writes the answer |
| Hash-vector similarity, estimated PDF pages | BM25 ranking, real PDF pages |
| Prompt asks the model to stay grounded | Prompt rules plus a `verify` step that checks every citation and quote |

## Requirements

- Python 3.8 or newer (standard library only).
- For PDFs: the `pypdf` package or poppler's `pdftotext`. Scanned PDFs need OCR first.

## Install

Copy the `cited-doc-qa` folder into your agent's skills folder, for example `~/.claude/skills/cited-doc-qa/` for Claude Code. Then ask a question such as "What does contracts/lease.pdf say about the deposit? Cite the page."

## Try it

```bash
bash cited-doc-qa/scripts/selftest.sh
```

This indexes the two fictional sample files in `assets/sample/` into a temporary folder, runs a search, and shows `verify` passing a correct answer and rejecting a wrong one.

## Privacy

Everything runs on your machine. The script makes no network calls and writes only a `.docqa/` index folder in the directory you run it from. Delete that folder to remove everything it stored.

## Files

```
cited-doc-qa/
├── SKILL.md              instructions the agent follows
├── README.md             this file
├── LICENSE               MIT
├── scripts/docqa.py      ingest, search, show, verify
├── scripts/selftest.sh   quick check on the sample files
└── assets/sample/        fictional sample documents
```

## License

MIT, see [LICENSE](LICENSE). Copyright (c) 2026 Tanmoy Chowdhury Turjo.
