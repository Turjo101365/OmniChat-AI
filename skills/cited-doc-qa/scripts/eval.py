#!/usr/bin/env python3
"""Retrieval evaluation for cited-doc-qa.

Indexes the sample documents into a temporary folder, asks every question in
evals/evals.json, and reports how often the expected text is in the top k
chunks and whether the citation points at the expected file and page.

Usage: python3 scripts/eval.py [--evals evals/evals.json] [--json]
Exit code 1 if any case fails.
"""
import argparse
import importlib.util
import io
import json
import os
import shutil
import sys
import tempfile
from contextlib import redirect_stdout

SKILL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("docqa", os.path.join(SKILL, "scripts", "docqa.py"))
docqa = importlib.util.module_from_spec(spec)
spec.loader.exec_module(docqa)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--evals", default=os.path.join(SKILL, "evals", "evals.json"))
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    with open(a.evals, encoding="utf-8") as fh:
        spec_ = json.load(fh)
    k = spec_.get("k", 3)
    has_pdf = importlib.util.find_spec("pypdf") is not None or shutil.which("pdftotext") is not None

    tmp = tempfile.mkdtemp()
    try:
        index = os.path.join(tmp, "index.json")
        samples = os.path.join(SKILL, "assets", "sample")
        with redirect_stdout(io.StringIO()):
            docqa.main(["--index", index, "ingest", samples])
        idx = docqa.load_index(index)
        results = []
        for case in spec_["cases"]:
            if case["source"].split(",")[0].endswith(".pdf") and not has_pdf:
                results.append(dict(case, status="skipped", rank=None, got=None))
                continue
            hits = docqa.fused_search(idx, [case["question"]], k)
            rank, got = None, None
            for i, (_, _, _, cid) in enumerate(hits, start=1):
                if docqa.squash(case["expect"]) in docqa.squash(idx["chunks"][cid]["text"]):
                    rank, got = i, docqa.label(idx["chunks"][cid])
                    break
            cited_ok = bool(got) and got.endswith(case["source"]) or (
                bool(got) and "," not in case["source"] and case["source"] in got)
            results.append(dict(case, status="pass" if rank and cited_ok else "fail", rank=rank, got=got))
    finally:
        shutil.rmtree(tmp)

    ran = [r for r in results if r["status"] != "skipped"]
    passed = [r for r in ran if r["status"] == "pass"]
    top1 = [r for r in passed if r["rank"] == 1]
    summary = {
        "cases": len(results), "ran": len(ran), "passed": len(passed),
        "hit_at_%d" % k: round(len(passed) / max(len(ran), 1), 3),
        "hit_at_1": round(len(top1) / max(len(ran), 1), 3),
        "skipped": len(results) - len(ran),
    }
    if a.json:
        print(json.dumps({"summary": summary, "results": results}, ensure_ascii=False, indent=2))
    else:
        for r in results:
            mark = {"pass": "PASS", "fail": "FAIL", "skipped": "SKIP"}[r["status"]]
            where = ("rank %d, %s" % (r["rank"], r["got"])) if r["rank"] else "not in top %d" % k
            print("%s  %s  ->  %s" % (mark, r["question"], where if r["status"] != "skipped" else "no PDF support"))
        print("\n%d/%d passed  hit@1 %.0f%%  hit@%d %.0f%%%s" % (
            len(passed), len(ran), 100 * summary["hit_at_1"], k, 100 * summary["hit_at_%d" % k],
            ("  (%d skipped)" % summary["skipped"]) if summary["skipped"] else ""))
    sys.exit(0 if len(passed) == len(ran) else 1)


if __name__ == "__main__":
    main()
