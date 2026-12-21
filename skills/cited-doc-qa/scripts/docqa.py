#!/usr/bin/env python3
"""docqa: local, citation-first document Q&A helper for AI coding agents.

Part of the `cited-doc-qa` skill by Tanmoy Chowdhury Turjo, adapted from the
retrieval pipeline of OmniChat AI (https://github.com/Turjo101365/OmniChat-AI).

The agent running the skill is the language model. This script only does the
parts that must be exact and repeatable: reading files, chunking, retrieval,
and checking that every citation in an answer points at real text.

Everything stays on the local disk. No network calls, no API keys.
Python 3.8+ standard library only. PDF text needs either the `pypdf` package
or the `pdftotext` command (poppler); the script tells you if neither exists.

Commands
  ingest PATH...         add files or folders to the index (unchanged files are skipped)
  list                   show indexed files
  remove PATH...         drop files from the index
  search "question"      top matching chunks, with ids like C12
  show C12 [C13 ...]     full text of chunks
  verify ANSWER.md       check citations and quotes in a drafted answer
"""

import argparse
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import unicodedata
import zipfile
from html.parser import HTMLParser

VERSION = "1.0.0"
DEFAULT_INDEX = os.path.join(".docqa", "index.json")
TEXT_EXT = {".txt", ".md", ".markdown", ".rst", ".csv", ".tsv", ".json", ".log", ".yaml", ".yml"}
HTML_EXT = {".html", ".htm"}
SUPPORTED = TEXT_EXT | HTML_EXT | {".pdf", ".docx"}
SKIP_DIRS = {".git", "node_modules", ".docqa", "__pycache__", ".venv", "venv", "dist", "build"}
NOT_FOUND = "I could not find the answer to that in the provided documents."

# Same defaults as OmniChat AI's RecursiveCharacterTextSplitter setup.
CHUNK_SIZE = 1000
CHUNK_OVERLAP = 200
SEPARATORS = ["\n\n", "\n", ". ", " ", ""]

TOKEN_RE = re.compile(r"\w+", re.UNICODE)
STOPWORDS = set(
    "a an and are as at be but by for from has have how i if in into is it its of on or "
    "that the their there these this to was were what when where which who why will with "
    "does do did can could should would you your about".split()
)


def die(msg, code=2):
    print("error: " + msg, file=sys.stderr)
    sys.exit(code)


# --------------------------------------------------------------------------- reading

class _TextFromHTML(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self._skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self._skip += 1
        elif tag in ("p", "br", "div", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6"):
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self._skip:
            self._skip -= 1

    def handle_data(self, data):
        if not self._skip:
            self.parts.append(data)


def read_pdf_pages(path):
    """Return a list of page strings (real page numbers, not estimates)."""
    try:
        import pypdf  # type: ignore

        reader = pypdf.PdfReader(path)
        return [(p.extract_text() or "") for p in reader.pages]
    except ImportError:
        pass
    if shutil.which("pdftotext"):
        out = subprocess.run(
            ["pdftotext", "-layout", "-enc", "UTF-8", path, "-"],
            capture_output=True, check=False,
        )
        if out.returncode != 0:
            die("pdftotext could not read %s: %s" % (path, out.stderr.decode("utf-8", "replace").strip()))
        pages = out.stdout.decode("utf-8", "replace").split("\f")
        if pages and not pages[-1].strip():
            pages = pages[:-1]
        return pages
    die(
        "cannot read PDF %s: install the Python package `pypdf` or poppler's `pdftotext`, "
        "then run ingest again" % path
    )


def read_docx(path):
    with zipfile.ZipFile(path) as z:
        xml = z.read("word/document.xml").decode("utf-8", "replace")
    xml = re.sub(r"</w:p>", "\n", xml)
    xml = re.sub(r"<w:tab/>", "\t", xml)
    text = re.sub(r"<[^>]+>", "", xml)
    for a, b in (("&lt;", "<"), ("&gt;", ">"), ("&quot;", '"'), ("&apos;", "'"), ("&amp;", "&")):
        text = text.replace(a, b)
    return text


def read_pages(path):
    ext = os.path.splitext(path)[1].lower()
    if ext == ".pdf":
        return read_pdf_pages(path)
    if ext == ".docx":
        return [read_docx(path)]
    with open(path, "rb") as fh:
        raw = fh.read().decode("utf-8", "replace")
    if ext in HTML_EXT:
        p = _TextFromHTML()
        p.feed(raw)
        raw = "".join(p.parts)
    return [raw]


# --------------------------------------------------------------------------- chunking

def _split_recursive(text, size, separators):
    """Port of LangChain's RecursiveCharacterTextSplitter piece logic (no overlap yet)."""
    if len(text) <= size:
        return [text] if text.strip() else []
    sep = separators[-1]
    rest = []
    for i, s in enumerate(separators):
        if s == "" or s in text:
            sep, rest = s, separators[i + 1:]
            break
    pieces = list(text) if sep == "" else text.split(sep)
    out = []
    for i, piece in enumerate(pieces):
        if sep and i < len(pieces) - 1:
            piece = piece + sep  # keep the separator so offsets stay exact
        if len(piece) > size and rest:
            out.extend(_split_recursive(piece, size, rest))
        elif piece:
            out.append(piece)
    return out


def chunk_text(text, size=CHUNK_SIZE, overlap=CHUNK_OVERLAP):
    """Merge small pieces into chunks of <= size chars with ~overlap chars carried over.
    Returns (start, end) character spans into `text`."""
    pieces = _split_recursive(text, size, SEPARATORS)
    spans, pos = [], 0
    for p in pieces:
        idx = text.find(p, pos)
        if idx < 0:
            idx = pos
        spans.append((idx, idx + len(p)))
        pos = idx + len(p)
    chunks = []
    cur = []  # list of piece spans
    for sp in spans:
        cur_len = (cur[-1][1] - cur[0][0]) if cur else 0
        if cur and cur_len + (sp[1] - sp[0]) > size:
            chunks.append((cur[0][0], cur[-1][1]))
            while cur and ((cur[-1][1] - cur[0][0]) > overlap or sp[1] - cur[0][0] > size):
                cur.pop(0)
        cur.append(sp)
    if cur:
        chunks.append((cur[0][0], cur[-1][1]))
    out = []
    for s, e in chunks:
        if text[s:e].strip() and (not out or (s, e) != out[-1]):
            out.append((s, e))
    return out


# --------------------------------------------------------------------------- index

def stem(t):
    """Very light English suffix folding so "payments" matches "payment"."""
    if not t.isascii() or len(t) < 5:
        return t
    for suf in ("ing", "ed", "es", "s"):
        if t.endswith(suf) and len(t) - len(suf) >= 4 and not t.endswith("ss"):
            return t[: -len(suf)]
    return t


def tokens(text):
    norm = unicodedata.normalize("NFKC", text).lower()
    return [stem(t) for t in TOKEN_RE.findall(norm) if t not in STOPWORDS]


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def load_index(path):
    if not os.path.exists(path):
        return {"version": VERSION, "next_id": 1, "files": {}, "chunks": {}}
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def save_index(idx, path):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(idx, fh, ensure_ascii=False)
    os.replace(tmp, path)


def iter_files(paths):
    for p in paths:
        if os.path.isdir(p):
            for root, dirs, files in os.walk(p):
                dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and not d.startswith("."))
                for f in sorted(files):
                    if os.path.splitext(f)[1].lower() in SUPPORTED:
                        yield os.path.join(root, f)
        elif os.path.isfile(p):
            if os.path.splitext(p)[1].lower() not in SUPPORTED:
                print("skip (unsupported type): %s" % p)
                continue
            yield p
        else:
            print("skip (not found): %s" % p)


def drop_file(idx, key):
    info = idx["files"].pop(key, None)
    if info:
        for cid in info["chunk_ids"]:
            idx["chunks"].pop(cid, None)
    return info is not None


def cmd_ingest(a):
    idx = load_index(a.index)
    added = skipped = 0
    for path in iter_files(a.paths):
        key = os.path.relpath(os.path.abspath(path))
        digest = sha256_file(path)
        if key in idx["files"] and idx["files"][key]["sha256"] == digest and not a.force:
            skipped += 1
            continue
        drop_file(idx, key)
        pages = read_pages(path)
        ids = []
        for pno, page in enumerate(pages, start=1):
            for s, e in chunk_text(page, a.chunk_size, a.overlap):
                cid = "C%d" % idx["next_id"]
                idx["next_id"] += 1
                idx["chunks"][cid] = {
                    "file": key,
                    "page": pno if len(pages) > 1 or path.lower().endswith(".pdf") else None,
                    "start": s,
                    "end": e,
                    "text": page[s:e],
                }
                ids.append(cid)
        if not ids:
            print("warning: no readable text in %s (scanned PDF? it needs OCR first)" % key)
        idx["files"][key] = {"sha256": digest, "pages": len(pages), "chunk_ids": ids}
        added += 1
        print("indexed %s: %d page(s), %d chunk(s)" % (key, len(pages), len(ids)))
    save_index(idx, a.index)
    print("done: %d file(s) indexed, %d unchanged, %d chunk(s) total -> %s"
          % (added, skipped, len(idx["chunks"]), a.index))


def cmd_list(a):
    idx = load_index(a.index)
    if not idx["files"]:
        print("index is empty: run `ingest` first")
        return
    for key, info in sorted(idx["files"].items()):
        print("%s\t%d page(s)\t%d chunk(s)" % (key, info["pages"], len(info["chunk_ids"])))


def cmd_remove(a):
    idx = load_index(a.index)
    for p in a.paths:
        key = os.path.relpath(os.path.abspath(p))
        print(("removed %s" if drop_file(idx, key) else "not indexed: %s") % key)
    save_index(idx, a.index)


def label(c):
    return c["file"] + (", page %d" % c["page"] if c.get("page") else "")


def bm25(idx, query, k, file_filter=None, k1=1.5, b=0.75):
    chunks = idx["chunks"]
    if file_filter:
        chunks = {cid: c for cid, c in chunks.items() if file_filter.lower() in c["file"].lower()}
    q = list(dict.fromkeys(tokens(query)))
    if not chunks or not q:
        return []
    toks = {cid: tokens(c["text"]) for cid, c in chunks.items()}
    n = len(toks)
    avg = sum(len(t) for t in toks.values()) / max(n, 1)
    df = {t: sum(1 for tt in toks.values() if t in tt) for t in q}
    scored = []
    for cid, tt in toks.items():
        tf = {}
        for t in tt:
            tf[t] = tf.get(t, 0) + 1
        s = 0.0
        for t in q:
            if t not in tf:
                continue
            idf = math.log(1 + (n - df[t] + 0.5) / (df[t] + 0.5))
            s += idf * tf[t] * (k1 + 1) / (tf[t] + k1 * (1 - b + b * len(tt) / max(avg, 1)))
        if s > 0:
            matched = sum(1 for t in q if t in tf)
            scored.append((s, matched, cid))
    scored.sort(key=lambda x: (-x[0], int(x[2][1:])))
    return [(s, m, len(q), cid) for s, m, cid in scored[:k]]


def cmd_search(a):
    idx = load_index(a.index)
    if not idx["chunks"]:
        die("index is empty: run `ingest` on the documents first")
    hits = bm25(idx, a.question, a.k, a.file)
    if a.json:
        print(json.dumps([
            {"id": cid, "source": label(idx["chunks"][cid]), "score": round(s, 3),
             "terms_matched": m, "terms_total": qn, "text": idx["chunks"][cid]["text"]}
            for s, m, qn, cid in hits], ensure_ascii=False, indent=2))
        return
    if not hits:
        print("NO_MATCH: no chunk shares a meaningful word with the question.")
        print("Try other words or synonyms. If those fail too, answer: " + NOT_FOUND)
        return
    for s, m, qn, cid in hits:
        c = idx["chunks"][cid]
        print("=== [%s] %s  (score %.2f, %d/%d query terms) ===" % (cid, label(c), s, m, qn))
        print(c["text"].strip())
        print()
    if hits[0][1] / max(hits[0][2], 1) < 0.34:
        print("NOTE: weak match (few query words found). Check that these chunks really answer the question.")


def cmd_show(a):
    idx = load_index(a.index)
    for cid in a.ids:
        cid = cid.strip("[]").upper()
        c = idx["chunks"].get(cid)
        if not c:
            print("=== [%s] not in index ===" % cid)
            continue
        print("=== [%s] %s ===" % (cid, label(c)))
        print(c["text"].strip())
        print()


# --------------------------------------------------------------------------- verify

CITE_RE = re.compile(r"\[(C\d+(?:\s*,\s*C\d+)*)\]")
QUOTE_RE = re.compile(r"[\"\u201c]([^\"\u201d]{8,}?)[\"\u201d]")


def squash(s):
    s = unicodedata.normalize("NFKC", s)
    s = s.replace("\u2019", "'").replace("\u2018", "'").replace("\u2013", "-").replace("\u2014", "-")
    return re.sub(r"\s+", " ", s).strip().lower()


def sentences(text):
    body = re.sub(r"```.*?```", " ", text, flags=re.S)
    out = []
    for line in body.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or line.lower().startswith(("sources", "**sources")):
            continue
        line = re.sub(r"^([-*+]|\d+[.)])\s+", "", line)
        for s in re.split(r"(?<=[.!?\u0964])\s+(?=[A-Z0-9\"\u201c(\[]|[^\x00-\x7f])", line):
            if s.strip():
                out.append(s.strip())
    return out


def cmd_verify(a):
    idx = load_index(a.index)
    text = sys.stdin.read() if a.answer == "-" else open(a.answer, encoding="utf-8").read()
    problems, cited = [], []
    for sent in sentences(text):
        ids = [i.strip() for m in CITE_RE.findall(sent) for i in m.split(",")]
        for cid in ids:
            if cid not in idx["chunks"]:
                problems.append("unknown citation [%s] in: %s" % (cid, sent[:120]))
            elif cid not in cited:
                cited.append(cid)
        if NOT_FOUND.lower().rstrip(".") in sent.lower():
            continue
        words = TOKEN_RE.findall(re.sub(r"\[[^\]]*\]", "", sent))
        framing = sent.rstrip().endswith(":") and not re.search(r"\d", sent)
        if not ids and len(words) >= 6 and not framing:
            problems.append("uncited claim: %s" % sent[:160])
        for q in QUOTE_RE.findall(sent):
            pool = [idx["chunks"][c]["text"] for c in ids if c in idx["chunks"]]
            if not pool:
                problems.append('quote has no valid citation: "%s"' % q[:100])
            elif not any(squash(q) in squash(p) for p in pool):
                problems.append('quote not found in cited chunk(s) %s: "%s"' % (",".join(ids), q[:100]))
    print("Sources:")
    if cited:
        for cid in cited:
            if cid in idx["chunks"]:
                print("- [%s] %s" % (cid, label(idx["chunks"][cid])))
    else:
        print("- none")
    if problems:
        print("\nFAILED (%d problem(s)):" % len(problems))
        for p in problems:
            print("- " + p)
        sys.exit(1)
    print("\nPASSED: every claim is cited and every quote appears in its cited chunk.")


# --------------------------------------------------------------------------- main

def main(argv=None):
    ap = argparse.ArgumentParser(prog="docqa", description=__doc__.split("\n\n")[0])
    ap.add_argument("--index", default=os.environ.get("DOCQA_INDEX", DEFAULT_INDEX),
                    help="index file (default %s or $DOCQA_INDEX)" % DEFAULT_INDEX)
    ap.add_argument("--version", action="version", version="docqa " + VERSION)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("ingest", help="index files or folders")
    p.add_argument("paths", nargs="+")
    p.add_argument("--chunk-size", type=int, default=CHUNK_SIZE)
    p.add_argument("--overlap", type=int, default=CHUNK_OVERLAP)
    p.add_argument("--force", action="store_true", help="re-index even if unchanged")
    p.set_defaults(fn=cmd_ingest)

    p = sub.add_parser("list", help="show indexed files")
    p.set_defaults(fn=cmd_list)

    p = sub.add_parser("remove", help="drop files from the index")
    p.add_argument("paths", nargs="+")
    p.set_defaults(fn=cmd_remove)

    p = sub.add_parser("search", help="find the chunks that best match a question")
    p.add_argument("question")
    p.add_argument("-k", type=int, default=6)
    p.add_argument("--file", help="only search files whose path contains this text")
    p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_search)

    p = sub.add_parser("show", help="print full chunks by id")
    p.add_argument("ids", nargs="+")
    p.set_defaults(fn=cmd_show)

    p = sub.add_parser("verify", help="check citations and quotes in an answer")
    p.add_argument("answer", help="answer file, or - for stdin")
    p.set_defaults(fn=cmd_verify)

    a = ap.parse_args(argv)
    if a.cmd == "ingest" and a.overlap >= a.chunk_size:
        die("--overlap must be smaller than --chunk-size")
    a.fn(a)


if __name__ == "__main__":
    main()
