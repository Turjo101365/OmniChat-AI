# Changelog

## 1.3.0 (21 December 2026)

- MCP server (`scripts/mcp_server.py`, standard library only, stdio transport): `ingest`, `search`, `show`, `verify`, `list_documents`, `remove` and `doctor` as tools for Claude Desktop, Cursor, VS Code and other MCP clients. Its instructions tell the client how to cite and verify.
- 6 MCP tests over stdio (28 unit tests in all).

## 1.2.0 (21 December 2026)

- Excel (`.xlsx`, `.xlsm`) support with the standard library only: every sheet is read row by row as `Row 7: Item = Urea | Price (BDT) = 1350` (headers from the first row), dates are shown as dates, formulas show their saved result, and citations name the sheet and cell range, for example `farm-inputs.xlsx, sheet Prices, A1:D6`.
- New fictional sample `farm-inputs.xlsx`, 4 spreadsheet unit tests (22 in all) and 2 spreadsheet evals (17 in all).

## 1.1.0 (21 December 2026)

- PowerPoint (`.pptx`) support, cited by slide.
- Text, Markdown and Word citations now give the line range, for example `handbook.md, lines 5-7`.
- `search` takes several wordings of a question and fuses them with reciprocal rank fusion.
- Bangla and other Indic scripts are tokenized as whole words; Bangla "not found" reply accepted by `verify`.
- `show --around N` prints neighbouring chunks; `verify --json` returns the result as data.
- New `doctor` command checks Python, PDF support and the index.
- 18 unit tests (`tests/`), 15 retrieval evals in English and Bangla (`evals/`, `scripts/eval.py`), and a worked demo (`examples/demo.md`).
- More fictional sample files: a Word policy, a slide deck and a Bangla guide.

## 1.0.0 (21 December 2026)

- First release: ingest, list, remove, search, show and verify for PDF, Word, Markdown, text, HTML, CSV, JSON and YAML files.
