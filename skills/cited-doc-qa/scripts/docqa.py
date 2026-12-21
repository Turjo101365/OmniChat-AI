#!/usr/bin/env python3
"""docqa: local, citation-first document Q&A helper for AI coding agents.

Part of the `cited-doc-qa` skill by Tanmoy Chowdhury Turjo, adapted from the
retrieval pipeline of OmniChat AI (https://github.com/Turjo101365/OmniChat-AI).

The agent running the skill is the language model. This script only does the
parts that must be exact and repeatable: reading files, chunking, retrieval,
and checking that every citation in an answer points at real text.

Spreadsheets (.xlsx) are read sheet by sheet and cited by sheet and cell range.

Everything stays on the local disk. No network calls, no API keys.
Python 3.8+ standard library only. PDF text needs either the `pypdf` package
or the `pdftotext` command (poppler); the script tells you if neither exists.

Commands
  ingest PATH...         add files or folders to the index (unchanged files are skipped)
  list                   show indexed files
  remove PATH...         drop files from the index
  search "q" ["q2" ...]  top matching chunks, with ids like C12 (several wordings are fused)
  show C12 [C13 ...]     full text of chunks (--around 1 adds the neighbours)
  verify ANSWER.md       check citations and quotes in a drafted answer (--json)
  doctor                 check Python, PDF support and the index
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

VERSION = "1.2.0"
DEFAULT_INDEX = os.path.join(".docqa", "index.json")
TEXT_EXT = {".txt", ".md", ".markdown", ".rst", ".csv", ".tsv", ".json", ".log", ".yaml", ".yml"}
HTML_EXT = {".html", ".htm"}
SUPPORTED = TEXT_EXT | HTML_EXT | {".pdf", ".docx", ".pptx", ".xlsx", ".xlsm"}
SKIP_DIRS = {".git", "node_modules", ".docqa", "__pycache__", ".venv", "venv", "dist", "build"}
NOT_FOUND = "I could not find the answer to that in the provided documents."
NOT_FOUND_BN = "\u09aa\u09cd\u09b0\u09a6\u09a4\u09cd\u09a4 \u09a8\u09a5\u09bf\u09a4\u09c7 \u098f\u0987 \u09aa\u09cd\u09b0\u09b6\u09cd\u09a8\u09c7\u09b0 \u0989\u09a4\u09cd\u09a4\u09b0 \u0996\u09c1\u0981\u099c\u09c7 \u09aa\u09be\u0987\u09a8\u09bf\u0964"
RRF_K = 60

# Same defaults as OmniChat AI's RecursiveCharacterTextSplitter setup.
CHUNK_SIZE = 1000
CHUNK_OVERLAP = 200
SEPARATORS = ["\n\n", "\n", ". ", " ", ""]

# \w plus Indic letters and vowel signs (Bangla, Hindi, ...), without the danda "।"
TOKEN_RE = re.compile(r"[\w\u0300-\u036F\u0900-\u0963\u0966-\u0DFF]+", re.UNICODE)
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


def _xml_text(xml, para_tag):
    xml = re.sub(r"</%s>" % para_tag, "\n", xml)
    text = re.sub(r"<[^>]+>", "", xml)
    for a, b in (("&lt;", "<"), ("&gt;", ">"), ("&quot;", '"'), ("&apos;", "'"), ("&amp;", "&")):
        text = text.replace(a, b)
    return text


def read_pptx(path):
    """One entry per slide, in slide order; speaker notes are left out."""
    with zipfile.ZipFile(path) as z:
        names = [n for n in z.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", n)]
        names.sort(key=lambda n: int(re.search(r"(\d+)", n.rsplit("/", 1)[1]).group(1)))
        return [_xml_text(z.read(n).decode("utf-8", "replace"), "a:p") for n in names]


# --------------------------------------------------------------------------- spreadsheets

XLSX_NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
# Built-in number formats that show a date or time
DATE_FMT_IDS = set(range(14, 23)) | set(range(45, 48))


def col_letters(n):
    """1 -> A, 27 -> AA"""
    out = ""
    while n:
        n, r = divmod(n - 1, 26)
        out = chr(65 + r) + out
    return out


def col_number(letters):
    n = 0
    for ch in letters:
        n = n * 26 + (ord(ch) - 64)
    return n


def _xlsx_date(serial):
    import datetime
    try:
        value = float(serial)
    except ValueError:
        return serial
    base = datetime.datetime(1899, 12, 30)
    stamp = base + datetime.timedelta(days=value)
    if value == int(value):
        return stamp.strftime("%Y-%m-%d")
    return stamp.strftime("%Y-%m-%d %H:%M")


def _xlsx_number(raw):
    try:
        f = float(raw)
    except ValueError:
        return raw
    if f == int(f) and abs(f) < 1e15:
        return str(int(f))
    return ("%.10g" % f)


def read_xlsx(path):
    """Read every sheet of an .xlsx file.

    Returns a list of (sheet_name, text, rows, last_col): one text line per
    non-empty row, written as "Row 7: Item = Urea | Price (BDT) = 1350" when the
    first row looks like headers, or "Row 7: A7 = Urea | B7 = 1350" otherwise.
    `rows` lists the sheet row number of each text line, for cell citations.
    Formulas show their saved value, or the formula itself when none was saved.
    """
    import xml.etree.ElementTree as ET

    with zipfile.ZipFile(path) as z:
        names = set(z.namelist())
        shared = []
        if "xl/sharedStrings.xml" in names:
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in root.findall("m:si", XLSX_NS):
                shared.append("".join(t.text or "" for t in si.iter("{%s}t" % XLSX_NS["m"])))

        date_styles = set()
        if "xl/styles.xml" in names:
            styles = ET.fromstring(z.read("xl/styles.xml"))
            custom_dates = set()
            for fmt in styles.findall("m:numFmts/m:numFmt", XLSX_NS):
                code = re.sub(r'"[^"]*"|\\.|\[[^\]]*\]', "", fmt.get("formatCode", "")).lower()
                if re.search(r"[dmy]", code) and not re.search(r"[0#]", code):
                    custom_dates.add(int(fmt.get("numFmtId", "0")))
            for i, xf in enumerate(styles.findall("m:cellXfs/m:xf", XLSX_NS)):
                fid = int(xf.get("numFmtId", "0"))
                if fid in DATE_FMT_IDS or fid in custom_dates:
                    date_styles.add(i)

        rels = {}
        if "xl/_rels/workbook.xml.rels" in names:
            for rel in ET.fromstring(z.read("xl/_rels/workbook.xml.rels")):
                target = rel.get("Target", "")
                target = target.lstrip("/") if target.startswith("/") else "xl/" + target
                rels[rel.get("Id")] = os.path.normpath(target).replace(os.sep, "/")

        sheets = []
        workbook = ET.fromstring(z.read("xl/workbook.xml"))
        for sheet in workbook.findall("m:sheets/m:sheet", XLSX_NS):
            target = rels.get(sheet.get("{%s}id" % REL_NS))
            if not target or target not in names:
                continue
            root = ET.fromstring(z.read(target))
            grid = []  # (row number, {col: value})
            for row in root.findall("m:sheetData/m:row", XLSX_NS):
                cells = {}
                for c in row.findall("m:c", XLSX_NS):
                    ref = c.get("r", "")
                    m = re.match(r"([A-Z]+)(\d+)", ref)
                    if not m:
                        continue
                    kind = c.get("t", "n")
                    v = c.find("m:v", XLSX_NS)
                    raw = v.text if v is not None and v.text is not None else None
                    if kind == "s" and raw is not None:
                        value = shared[int(raw)] if int(raw) < len(shared) else ""
                    elif kind == "inlineStr":
                        value = "".join(t.text or "" for t in c.iter("{%s}t" % XLSX_NS["m"]))
                    elif kind == "b":
                        value = "TRUE" if raw == "1" else "FALSE"
                    elif raw is None:
                        f = c.find("m:f", XLSX_NS)
                        value = "(formula =%s, no saved result)" % f.text if f is not None and f.text else ""
                    elif kind in ("str", "e"):
                        value = raw
                    elif int(c.get("s", "0")) in date_styles:
                        value = _xlsx_date(raw)
                    else:
                        value = _xlsx_number(raw)
                    value = re.sub(r"\s+", " ", value).strip()
                    if value:
                        cells[col_number(m.group(1))] = value
                if cells:
                    grid.append((int(row.get("r") or len(grid) + 1), cells))
            if not grid:
                continue
            last_col = max(max(cells) for _, cells in grid)
            first_row, first = grid[0]
            headers = None
            if len(grid) > 1 and all(not re.fullmatch(r"[-+]?[\d.,]+", v) for v in first.values()):
                headers = first
            lines, rows = [], []
            for rno, cells in grid:
                if headers is not None and rno == first_row:
                    lines.append("Columns: " + " | ".join("%s = %s" % (col_letters(c), headers[c]) for c in sorted(headers)))
                else:
                    parts = []
                    for c in sorted(cells):
                        key = headers.get(c) if headers and c in headers else "%s%d" % (col_letters(c), rno)
                        parts.append("%s = %s" % (key, cells[c]))
                    lines.append("Row %d: %s" % (rno, " | ".join(parts)))
                rows.append(rno)
            sheets.append((sheet.get("name", "Sheet"), "\n".join(lines) + "\n", rows, last_col))
        return sheets


def read_pages(path):
    """Return (pages, unit): unit is "page", "slide", "sheet" or None for one-part files."""
    ext = os.path.splitext(path)[1].lower()
    if ext in (".xlsx", ".xlsm"):
        return read_xlsx(path), "sheet"
    if ext == ".pdf":
        return read_pdf_pages(path), "page"
    if ext == ".pptx":
        return read_pptx(path), "slide"
    if ext == ".docx":
        return [read_docx(path)], None
    with open(path, "rb") as fh:
        raw = fh.read().decode("utf-8", "replace")
    if ext in HTML_EXT:
        p = _TextFromHTML()
        p.feed(raw)
        raw = "".join(p.parts)
    return [raw], None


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
        pages, unit = read_pages(path)
        sheets = pages if unit == "sheet" else None
        if sheets is not None:
            pages = [text for _, text, _, _ in sheets]
        ids = []
        for pno, page in enumerate(pages, start=1):
            for s, e in chunk_text(page, a.chunk_size, a.overlap):
                cid = "C%d" % idx["next_id"]
                idx["next_id"] += 1
                body = page[s:e]
                lead = len(body) - len(body.lstrip())
                trail = len(body.rstrip())
                idx["chunks"][cid] = {
                    "file": key,
                    "unit": unit,
                    "page": pno if unit else None,
                    "line_start": page.count("\n", 0, s + lead) + 1,
                    "line_end": page.count("\n", 0, s + max(trail, 1) - 1) + 1,
                    "start": s,
                    "end": e,
                    "text": body,
                }
                if sheets is not None:
                    name, _, rows, last_col = sheets[pno - 1]
                    c = idx["chunks"][cid]
                    first_row = rows[min(c["line_start"], len(rows)) - 1]
                    last_row = rows[min(c["line_end"], len(rows)) - 1]
                    c["sheet"] = name
                    c["cells"] = "A%d:%s%d" % (first_row, col_letters(last_col), last_row)
                ids.append(cid)
        if not ids:
            print("warning: no readable text in %s (scanned PDF? it needs OCR first)" % key)
        idx["files"][key] = {"sha256": digest, "pages": len(pages), "unit": unit or "part", "chunk_ids": ids}
        added += 1
        print("indexed %s: %d %s(s), %d chunk(s)" % (key, len(pages), unit or "part", len(ids)))
    save_index(idx, a.index)
    print("done: %d file(s) indexed, %d unchanged, %d chunk(s) total -> %s"
          % (added, skipped, len(idx["chunks"]), a.index))


def cmd_list(a):
    idx = load_index(a.index)
    if not idx["files"]:
        print("index is empty: run `ingest` first")
        return
    for key, info in sorted(idx["files"].items()):
        print("%s\t%d %s(s)\t%d chunk(s)" % (key, info["pages"], info.get("unit", "page"), len(info["chunk_ids"])))


def cmd_remove(a):
    idx = load_index(a.index)
    for p in a.paths:
        key = os.path.relpath(os.path.abspath(p))
        print(("removed %s" if drop_file(idx, key) else "not indexed: %s") % key)
    save_index(idx, a.index)


def label(c):
    if c.get("sheet"):
        return "%s, sheet %s, %s" % (c["file"], c["sheet"], c["cells"])
    unit = c.get("unit", "page" if c.get("page") else None)
    if unit and c.get("page"):
        return "%s, %s %d" % (c["file"], unit, c["page"])
    if c.get("line_start"):
        if c["line_start"] == c["line_end"]:
            return "%s, line %d" % (c["file"], c["line_start"])
        return "%s, lines %d-%d" % (c["file"], c["line_start"], c["line_end"])
    return c["file"]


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


def fused_search(idx, questions, k, file_filter=None):
    """BM25 for one wording; reciprocal rank fusion when several wordings are given."""
    if len(questions) == 1:
        return [(sc, m, qn, cid) for sc, m, qn, cid in bm25(idx, questions[0], k, file_filter)]
    fused, best = {}, {}
    for q in questions:
        for rank, (sc, m, qn, cid) in enumerate(bm25(idx, q, max(k, 20), file_filter)):
            fused[cid] = fused.get(cid, 0.0) + 1.0 / (RRF_K + rank + 1)
            if cid not in best or m / max(qn, 1) > best[cid][0] / max(best[cid][1], 1):
                best[cid] = (m, qn)
    ranked = sorted(fused, key=lambda c: (-fused[c], int(c[1:])))[:k]
    return [(fused[c] * 100, best[c][0], best[c][1], c) for c in ranked]


def cmd_search(a):
    idx = load_index(a.index)
    if not idx["chunks"]:
        die("index is empty: run `ingest` on the documents first")
    hits = fused_search(idx, a.questions, a.k, a.file)
    if a.json:
        print(json.dumps([
            {"id": cid, "source": label(idx["chunks"][cid]), "score": round(sc, 3),
             "terms_matched": m, "terms_total": qn, "text": idx["chunks"][cid]["text"]}
            for sc, m, qn, cid in hits], ensure_ascii=False, indent=2))
        return
    if not hits:
        print("NO_MATCH: no chunk shares a meaningful word with the question.")
        print("Try other words or synonyms. If those fail too, answer: " + NOT_FOUND)
        return
    for sc, m, qn, cid in hits:
        c = idx["chunks"][cid]
        print("=== [%s] %s  (score %.2f, %d/%d query terms) ===" % (cid, label(c), sc, m, qn))
        print(c["text"].strip())
        print()
    if hits[0][1] / max(hits[0][2], 1) < 0.34:
        print("NOTE: weak match (few query words found). Check that these chunks really answer the question.")


def cmd_show(a):
    idx = load_index(a.index)
    wanted = []
    for cid in a.ids:
        cid = cid.strip("[],").upper()
        c = idx["chunks"].get(cid)
        if not c or not a.around:
            wanted.append(cid)
            continue
        order = idx["files"].get(c["file"], {}).get("chunk_ids", [cid])
        pos = order.index(cid) if cid in order else 0
        wanted.extend(order[max(0, pos - a.around): pos + a.around + 1])
    seen = set()
    for cid in wanted:
        if cid in seen:
            continue
        seen.add(cid)
        c = idx["chunks"].get(cid)
        if not c:
            print("=== [%s] not in index ===" % cid)
            continue
        print("=== [%s] %s ===" % (cid, label(c)))
        print(c["text"].strip())
        print()


def cmd_doctor(a):
    ok = True
    print("docqa %s, Python %s" % (VERSION, sys.version.split()[0]))
    if sys.version_info < (3, 8):
        ok = False
        print("FAIL  Python 3.8 or newer is needed")
    try:
        import pypdf  # type: ignore  # noqa: F401
        print("ok    PDF support: pypdf")
    except ImportError:
        if shutil.which("pdftotext"):
            print("ok    PDF support: pdftotext")
        else:
            print("warn  no PDF support: install `pypdf` (pip) or poppler's `pdftotext`; other file types work")
    idx = load_index(a.index)
    print("ok    index %s: %d file(s), %d chunk(s)" % (a.index, len(idx["files"]), len(idx["chunks"])))
    missing = [f for f in idx["files"] if not os.path.exists(f)]
    for f in missing:
        print("warn  indexed file no longer exists: %s (run `remove`)" % f)
    folder = os.path.dirname(os.path.abspath(a.index)) or "."
    probe = folder if os.path.isdir(folder) else os.path.dirname(folder) or "."
    if not os.access(probe, os.W_OK):
        ok = False
        print("FAIL  cannot write the index folder %s" % folder)
    print("ready" if ok else "not ready")
    if not ok:
        sys.exit(1)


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
        if NOT_FOUND.lower().rstrip(".") in sent.lower() or NOT_FOUND_BN.rstrip("\u0964") in sent:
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
    sources = [{"id": c, "source": label(idx["chunks"][c])} for c in cited if c in idx["chunks"]]
    if getattr(a, "json", False):
        print(json.dumps({"passed": not problems, "sources": sources, "problems": problems},
                         ensure_ascii=False, indent=2))
        sys.exit(1 if problems else 0)
    print("Sources:")
    for src in sources or [{"id": None, "source": None}]:
        print("- [%s] %s" % (src["id"], src["source"]) if src["id"] else "- none")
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
    p.add_argument("questions", nargs="+", metavar="question",
                   help="one or more wordings of the question; several are fused")
    p.add_argument("-k", type=int, default=6)
    p.add_argument("--file", help="only search files whose path contains this text")
    p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_search)

    p = sub.add_parser("show", help="print full chunks by id")
    p.add_argument("ids", nargs="+")
    p.add_argument("--around", type=int, default=0, help="also print N neighbouring chunks on each side")
    p.set_defaults(fn=cmd_show)

    p = sub.add_parser("verify", help="check citations and quotes in an answer")
    p.add_argument("answer", help="answer file, or - for stdin")
    p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_verify)

    p = sub.add_parser("doctor", help="check Python, PDF support and the index")
    p.set_defaults(fn=cmd_doctor)

    a = ap.parse_args(argv)
    if a.cmd == "ingest" and a.overlap >= a.chunk_size:
        die("--overlap must be smaller than --chunk-size")
    a.fn(a)


if __name__ == "__main__":
    main()
