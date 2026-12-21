"""Talks to scripts/mcp_server.py over stdio the way an MCP client does."""
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

SKILL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVER = os.path.join(SKILL, "scripts", "mcp_server.py")
SAMPLES = os.path.join(SKILL, "assets", "sample")
HAS_PDF = importlib.util.find_spec("pypdf") is not None or shutil.which("pdftotext") is not None


class McpServerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        env = dict(os.environ, DOCQA_INDEX=os.path.join(self.tmp, "index.json"))
        self.proc = subprocess.Popen(
            [sys.executable, SERVER], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            text=True, encoding="utf-8", env=env, cwd=self.tmp)
        self.next_id = 0

    def tearDown(self):
        self.proc.stdin.close()
        self.proc.wait(timeout=10)
        self.proc.stdout.close()
        shutil.rmtree(self.tmp)

    def send(self, method, params=None, notify=False):
        msg = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            msg["params"] = params
        if not notify:
            self.next_id += 1
            msg["id"] = self.next_id
        self.proc.stdin.write(json.dumps(msg) + "\n")
        self.proc.stdin.flush()
        if notify:
            return None
        reply = json.loads(self.proc.stdout.readline())
        self.assertEqual(reply["id"], self.next_id)
        return reply

    def call(self, name, **arguments):
        reply = self.send("tools/call", {"name": name, "arguments": arguments})
        result = reply["result"]
        return result["isError"], result["content"][0]["text"]

    def handshake(self):
        reply = self.send("initialize", {"protocolVersion": "2025-06-18", "capabilities": {},
                                          "clientInfo": {"name": "test", "version": "0"}})
        self.send("notifications/initialized", notify=True)
        return reply["result"]

    def test_initialize_and_list_tools(self):
        info = self.handshake()
        self.assertEqual(info["protocolVersion"], "2025-06-18")
        self.assertEqual(info["serverInfo"]["name"], "cited-doc-qa")
        self.assertIn("tools", info["capabilities"])
        self.assertIn("[C12]", info["instructions"])
        names = {t["name"] for t in self.send("tools/list")["result"]["tools"]}
        self.assertEqual(names, {"ingest", "search", "show", "verify", "list_documents", "remove", "doctor"})

    def test_unknown_protocol_version_gets_a_supported_one(self):
        reply = self.send("initialize", {"protocolVersion": "1999-01-01", "capabilities": {}})
        self.assertEqual(reply["result"]["protocolVersion"], "2025-06-18")

    def test_ingest_search_show_and_verify(self):
        self.handshake()
        err, text = self.call("ingest", paths=[SAMPLES])
        self.assertFalse(err, text)
        self.assertIn("file(s) indexed", text)

        err, text = self.call("search", questions=["hotel reimbursed per night", "hotel limit"], k=2)
        self.assertFalse(err, text)
        self.assertIn("USD 120 per night", text)
        cid = text.split("[", 1)[1].split("]", 1)[0]

        err, text = self.call("show", ids=[cid])
        self.assertFalse(err)
        self.assertIn("travel-policy.docx", text)

        err, text = self.call("verify", answer='Hotels are paid back up to "USD 120 per night" [%s].' % cid)
        self.assertFalse(err, text)
        self.assertTrue(json.loads(text)["passed"])

        err, text = self.call("verify", answer='Hotels are paid back up to "USD 500 per night" [%s].' % cid)
        self.assertFalse(err, "a failed check is a result, not a tool error")
        result = json.loads(text)
        self.assertFalse(result["passed"])
        self.assertIn("quote not found", " ".join(result["problems"]))

    @unittest.skipUnless(HAS_PDF, "needs pypdf or pdftotext")
    def test_pdf_page_citation(self):
        self.handshake()
        self.call("ingest", paths=[os.path.join(SAMPLES, "vendor-agreement.pdf")])
        err, text = self.call("search", questions=["late payment interest"], k=1)
        self.assertIn("vendor-agreement.pdf, page 2", text)

    def test_errors(self):
        self.handshake()
        self.assertEqual(self.send("tools/call", {"name": "nope", "arguments": {}})["error"]["code"], -32602)
        self.assertEqual(self.send("no/such/method")["error"]["code"], -32601)
        err, text = self.call("search", questions=["anything"])
        self.assertTrue(err)
        self.assertIn("index is empty", text)
        err, text = self.call("search")
        self.assertTrue(err)
        self.assertIn("Invalid arguments", text)

    def test_ping(self):
        self.assertEqual(self.send("ping")["result"], {})


if __name__ == "__main__":
    unittest.main()
