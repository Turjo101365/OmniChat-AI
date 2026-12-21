# Changelog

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
