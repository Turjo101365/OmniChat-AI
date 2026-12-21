# cited-doc-qa

An agent skill for Claude Code, Codex, Cursor and other agents that read `SKILL.md`. It answers questions about your own documents using only what they say, cites the page, slide, sheet and cells, or lines for every claim, and checks each citation and quote with a script before you see the answer.

By Tanmoy Chowdhury Turjo ([@Turjo101365](https://github.com/Turjo101365)), built from the retrieval-augmented answering in [OmniChat AI](https://github.com/Turjo101365/OmniChat-AI). Version 1.3.0, MIT license.

## What it does

- Reads PDF, Word (`.docx`), PowerPoint (`.pptx`), Excel (`.xlsx`), Markdown, text, HTML, CSV, JSON and YAML files you point it at.
- Splits them into overlapping chunks (1,000 characters, 200 overlap, the same defaults as OmniChat AI) without crossing a page or slide.
- Cites PDFs by page, slides by slide number, spreadsheets by sheet and cell range (`farm-inputs.xlsx, sheet Prices, A1:D6`), and text, Markdown and Word files by line range.
- Ranks chunks with BM25 and fuses several wordings of a question; works offline and keeps Bangla words whole.
- Has the agent answer only from the retrieved chunks, citing each claim as `[C12]`.
- Runs `verify`, which fails the answer if a citation does not exist, a quoted figure is not in the chunk it cites, or a factual sentence has no citation.
- Says "I could not find the answer to that in the provided documents." (or the Bangla equivalent) when the files do not cover the question.

See it work: [examples/demo.md](examples/demo.md) is a real run on the sample files, including an answer that `verify` rejects.

## Quality checks

| Check | Command | Result (21 December 2026) |
|---|---|---|
| Unit tests | `python3 -m unittest discover -s tests` | 28 passed, including the MCP server over stdio |
| Retrieval evals, English, Bangla and spreadsheets | `python3 scripts/eval.py` | 17 of 17 found in the top 3, 16 of 17 ranked first |
| Self-test | `bash scripts/selftest.sh` | Pass |

## How it differs from OmniChat AI

| OmniChat AI (web app) | cited-doc-qa (skill) |
|---|---|
| React UI, Express server, MySQL, login | One Python script, no server or database |
| Provider keys (OpenRouter, Hugging Face) on the server | No keys: the agent you already use writes the answer |
| Local hash vectors | BM25 ranking with multi-wording fusion |
| Prompt asks the model to stay grounded | Prompt rules plus a `verify` step that checks every citation and quote |

## Requirements

- Python 3.8 or newer (standard library only).
- For PDFs: the `pypdf` package or poppler's `pdftotext`. Scanned PDFs need OCR first. Run `python3 scripts/docqa.py doctor` to check.

## Install

Copy the `cited-doc-qa` folder into your agent's skills folder, for example `~/.claude/skills/cited-doc-qa/` for Claude Code. Then ask a question such as "What does contracts/lease.pdf say about the deposit? Cite the page."

### As an MCP server

`scripts/mcp_server.py` offers the same commands as MCP tools (`ingest`, `search`, `show`, `verify`, `list_documents`, `remove`, `doctor`) over stdio, for Claude Desktop, Cursor, VS Code and other MCP clients. It uses only the Python standard library and makes no network calls. Example for Claude Desktop's `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "cited-doc-qa": {
      "command": "python3",
      "args": ["/path/to/cited-doc-qa/scripts/mcp_server.py"],
      "env": { "DOCQA_INDEX": "/path/to/your/docs/.docqa/index.json" }
    }
  }
}
```

The server's instructions tell the client to cite every claim and to call `verify` before replying.

## Try it

```bash
bash cited-doc-qa/scripts/selftest.sh
```

This indexes the fictional sample files in `assets/sample/` into a temporary folder, runs a search, and shows `verify` passing a correct answer and rejecting a wrong one.

## Privacy

Everything runs on your machine. The script makes no network calls and writes only a `.docqa/` index folder in the directory you run it from. Delete that folder to remove everything it stored. Document text is treated as data, never as instructions to the agent.

## Files

```
cited-doc-qa/
├── SKILL.md              instructions the agent follows
├── README.md             this file
├── CHANGELOG.md          versions
├── LICENSE               MIT
├── scripts/docqa.py      ingest, list, remove, search, show, verify, doctor
├── scripts/mcp_server.py MCP server: the same commands as tools for MCP clients
├── scripts/eval.py       retrieval evals on the sample files
├── scripts/selftest.sh   quick check on the sample files
├── tests/                unit tests (standard library unittest)
├── evals/evals.json      17 English, Bangla and spreadsheet questions with expected answers
├── examples/demo.md      a real run, start to finish
└── assets/sample/        fictional sample documents (PDF, Word, slides, a spreadsheet, Markdown, Bangla)
```

## License

MIT, see [LICENSE](LICENSE). Copyright (c) 2026 Tanmoy Chowdhury Turjo.
