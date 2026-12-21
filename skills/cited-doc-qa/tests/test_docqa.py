"""Unit tests for scripts/docqa.py. Standard library only.

Run from the skill folder:  python3 -m unittest discover -s tests -v
"""
import importlib.util
import io
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from contextlib import redirect_stdout

SKILL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPT = os.path.join(SKILL, "scripts", "docqa.py")
SAMPLES = os.path.join(SKILL, "assets", "sample")

spec = importlib.util.spec_from_file_location("docqa", SCRIPT)
docqa = importlib.util.module_from_spec(spec)
spec.loader.exec_module(docqa)

HAS_PDF = importlib.util.find_spec("pypdf") is not None or shutil.which("pdftotext") is not None


def run(*args, index, check=True, stdin=None):
    """Run the CLI and return (exit code, stdout)."""
    proc = subprocess.run(
        [sys.executable, SCRIPT, "--index", index] + list(args),
        input=stdin, capture_output=True, text=True, encoding="utf-8",
    )
    if check and proc.returncode != 0:
        raise AssertionError("exit %d\n%s\n%s" % (proc.returncode, proc.stdout, proc.stderr))
    return proc.returncode, proc.stdout


class ChunkingTest(unittest.TestCase):
    def test_chunks_respect_size_and_cover_all_text(self):
        rnd = random.Random(7)
        words = ["alpha", "beta", "gamma", "ধান", "ইউরিয়া", "delta"]
        text = "\n\n".join(
            "\n".join(". ".join(" ".join(rnd.choice(words) for _ in range(rnd.randint(3, 30)))
                                for _ in range(rnd.randint(1, 6))) for _ in range(rnd.randint(1, 3)))
            for _ in range(60)) + " " + "x" * 2500
        for size, overlap in ((1000, 200), (300, 50), (1500, 0)):
            spans = docqa.chunk_text(text, size, overlap)
            self.assertTrue(all(e - s <= size for s, e in spans))
            covered = set()
            for s, e in spans:
                covered.update(range(s, e))
            missing = [i for i, ch in enumerate(text) if i not in covered and not ch.isspace()]
            self.assertEqual(missing, [], "size %d lost text" % size)

    def test_short_text_is_one_chunk(self):
        self.assertEqual(docqa.chunk_text("Hello world.", 1000, 200), [(0, 12)])


class TokenTest(unittest.TestCase):
    def test_bangla_words_stay_whole(self):
        self.assertEqual(docqa.tokens("প্রতি একরে ইউরিয়া লাগে।"), ["প্রতি", "একরে", "ইউরিয়া", "লাগে"])

    def test_plural_matches_singular(self):
        self.assertEqual(docqa.tokens("payments"), docqa.tokens("payment"))


class CliTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.index = os.path.join(self.tmp, "index.json")
        files = [f for f in sorted(os.listdir(SAMPLES)) if HAS_PDF or not f.endswith(".pdf")]
        run("ingest", *[os.path.join(SAMPLES, f) for f in files], index=self.index)
        with open(self.index, encoding="utf-8") as fh:
            self.idx = json.load(fh)

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def top(self, *questions, file=None):
        args = ["search", *questions, "--json", "-k", "3"] + (["--file", file] if file else [])
        return json.loads(run(*args, index=self.index)[1])

    def answer(self, text):
        path = os.path.join(self.tmp, "answer.md")
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text)
        return run("verify", path, "--json", index=self.index, check=False)

    def test_unchanged_files_are_skipped(self):
        _, out = run("ingest", SAMPLES, index=self.index)
        self.assertIn("0 file(s) indexed", out)

    @unittest.skipUnless(HAS_PDF, "needs pypdf or pdftotext")
    def test_pdf_answer_has_real_page(self):
        hit = self.top("late payment interest")[0]
        self.assertIn("1.5% per month", hit["text"])
        self.assertTrue(hit["source"].endswith("vendor-agreement.pdf, page 2"), hit["source"])

    def test_markdown_answer_has_line_numbers(self):
        hit = self.top("annual leave carry over", file="handbook")[0]
        self.assertRegex(hit["source"], r"handbook\.md, lines? \d+")

    def test_word_file(self):
        hit = self.top("hotel reimbursed per night")[0]
        self.assertIn("USD 120 per night", hit["text"])
        self.assertIn("travel-policy.docx", hit["source"])

    def test_slides_are_cited_by_slide(self):
        hit = self.top("when is the public launch")[0]
        self.assertIn("14 April", hit["text"])
        self.assertTrue(hit["source"].endswith("launch-plan.pptx, slide 2"), hit["source"])

    def test_bangla_question(self):
        hit = self.top("ইউরিয়া কত কেজি")[0]
        self.assertIn("৩০ কেজি", hit["text"])

    def test_several_wordings_are_fused(self):
        hits = self.top("termination notice", "cancel the agreement", "end the contract")
        self.assertTrue(any("60 days written notice" in h["text"] for h in hits) or not HAS_PDF)

    def test_no_match(self):
        _, out = run("search", "zzqx wibble", index=self.index)
        self.assertIn("NO_MATCH", out)

    def test_show_around_adds_neighbours(self):
        first = self.idx["files"][sorted(self.idx["files"])[0]]["chunk_ids"][0]
        _, out = run("show", first, "--around", "1", index=self.index)
        self.assertIn("[%s]" % first, out)

    def test_verify_accepts_good_answer(self):
        hit = self.top("hotel reimbursed per night")[0]
        code, out = self.answer('Hotels are paid back up to "USD 120 per night" [%s].' % hit["id"])
        result = json.loads(out)
        self.assertEqual(code, 0, result)
        self.assertTrue(result["passed"])
        self.assertIn("travel-policy.docx", result["sources"][0]["source"])

    def test_verify_rejects_wrong_quote_uncited_claim_and_unknown_id(self):
        hit = self.top("hotel reimbursed per night")[0]
        code, out = self.answer(
            'Hotels are paid back up to "USD 200 per night" [%s]. '
            "Taxis are always free for every member of staff. "
            "Meals are covered [C9999]." % hit["id"])
        result = json.loads(out)
        self.assertEqual(code, 1)
        kinds = " ".join(result["problems"])
        self.assertIn("quote not found", kinds)
        self.assertIn("uncited claim", kinds)
        self.assertIn("unknown citation", kinds)

    def test_verify_allows_not_found_answers(self):
        for text in (docqa.NOT_FOUND, docqa.NOT_FOUND_BN):
            code, _ = self.answer(text)
            self.assertEqual(code, 0, text)

    def test_remove(self):
        key = [k for k in self.idx["files"] if k.endswith("handbook.md")][0]
        run("remove", os.path.join(SAMPLES, "handbook.md"), index=self.index)
        _, out = run("list", index=self.index)
        self.assertNotIn(key, out)

    def test_doctor(self):
        code, out = run("doctor", index=self.index, check=False)
        self.assertEqual(code, 0, out)
        self.assertIn("ready", out)


class SpreadsheetTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.index = os.path.join(self.tmp, "index.json")

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_sample_sheets_are_cited_by_sheet_and_cells(self):
        run("ingest", os.path.join(SAMPLES, "farm-inputs.xlsx"), index=self.index)
        _, out = run("search", "price of a bag of urea fertilizer", index=self.index)
        self.assertIn("farm-inputs.xlsx, sheet Prices, A1:D6", out)
        self.assertIn("Item = Urea fertilizer | Unit = 50 kg bag | Price (BDT) = 1350", out)

    def test_dates_are_shown_as_dates(self):
        sheets = dict((name, text) for name, text, _, _ in docqa.read_xlsx(os.path.join(SAMPLES, "farm-inputs.xlsx")))
        self.assertIn("Sowing date = 2026-07-15", sheets["Schedule"])
        self.assertIn("আমন মৌসুম", sheets["Schedule"])

    def test_shared_strings_cached_formulas_and_cell_ranges(self):
        path = os.path.join(self.tmp, "ledger.xlsx")
        ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
        rel = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
        rows = ['<row r="3"><c r="B3" t="s"><v>0</v></c><c r="C3" t="s"><v>1</v></c></row>']
        for r in range(4, 64):
            rows.append('<row r="%d"><c r="B%d" t="s"><v>2</v></c><c r="C%d"><v>%d</v></c></row>' % (r, r, r, r * 10))
        rows.append('<row r="64"><c r="B64" t="s"><v>3</v></c><c r="C64"><f>SUM(C4:C63)</f><v>20070</v></c></row>')
        with zipfile.ZipFile(path, "w") as z:
            z.writestr("xl/workbook.xml", '<workbook %s %s><sheets><sheet name="Ledger" sheetId="1" r:id="rId1"/></sheets></workbook>' % (ns, rel))
            z.writestr("xl/_rels/workbook.xml.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>')
            z.writestr("xl/sharedStrings.xml", '<sst %s><si><t>Entry</t></si><si><t>Amount</t></si><si><r><t>Monthly </t></r><r><t>fee</t></r></si><si><t>Grand total</t></si></sst>' % ns)
            z.writestr("xl/worksheets/sheet1.xml", '<worksheet %s><sheetData>%s</sheetData></worksheet>' % (ns, "".join(rows)))
        run("ingest", path, "--chunk-size", "400", "--overlap", "0", index=self.index)
        idx = json.load(open(self.index, encoding="utf-8"))
        chunks = list(idx["chunks"].values())
        self.assertGreater(len(chunks), 1, "a long sheet is split into several chunks")
        self.assertTrue(all(c["sheet"] == "Ledger" for c in chunks))
        last = [c for c in chunks if "Grand total" in c["text"]][0]
        self.assertIn("Entry = Grand total | Amount = 20070", last["text"])
        self.assertTrue(last["cells"].endswith("C64"), last["cells"])
        self.assertIn("Entry = Monthly fee | Amount = 40", chunks[0]["text"])
        self.assertTrue(chunks[0]["cells"].startswith("A3:"), chunks[0]["cells"])
        # every row line in a chunk lies inside the chunk's cell range
        for c in chunks:
            first, last_row = [int(x[1:]) for x in c["cells"].split(":")]
            for n in re.findall(r"Row (\d+):", c["text"]):
                self.assertTrue(first <= int(n) <= last_row, (n, c["cells"]))

    def test_verify_accepts_a_quote_from_a_sheet(self):
        run("ingest", os.path.join(SAMPLES, "farm-inputs.xlsx"), index=self.index)
        idx = json.load(open(self.index, encoding="utf-8"))
        cid = [k for k, c in idx["chunks"].items() if c.get("sheet") == "Prices"][0]
        answer = 'Tractor hire costs "Price (BDT) = 2200" per acre [%s].' % cid
        code, out = run("verify", "-", index=self.index, stdin=answer, check=False)
        self.assertEqual(code, 0, out)


if __name__ == "__main__":
    unittest.main()
