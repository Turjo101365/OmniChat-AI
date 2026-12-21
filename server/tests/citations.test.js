// Citation check and streamed document answers, with a fake model.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1';
process.env.EMBEDDING_PROVIDER = 'local';

const db = require('../config/database');
const app = require('../app');
const DocumentService = require('../services/langchain/documentService');
const RagService = require('../services/langchain/ragService');
const ModelFactory = require('../services/langchain/modelFactory');
const { verifyAnswer, splitSentences } = require('../services/langchain/verifyService');
const { FakeListChatModel } = require('@langchain/core/utils/testing');

const SAMPLES = path.resolve(__dirname, '../../skills/cited-doc-qa/assets/sample');

function useFakeModel(reply) {
  ModelFactory.createModel = () => new FakeListChatModel({ responses: [reply] });
}

async function upload(file, mimeType) {
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'omnichat-')), path.basename(file));
  fs.copyFileSync(file, tmp);
  return DocumentService.processUploadedFile({
    filePath: tmp,
    originalFilename: path.basename(file),
    mimeType,
    fileSize: fs.statSync(tmp).size,
  });
}

const SOURCES = [
  { n: 1, content: 'Invoices are due within 30 days of receipt. Overdue amounts carry interest of 1.5% per month.' },
  { n: 2, content: 'Either party may terminate with 60 days written notice.' },
];

let server;
let base;
test.before(async () => {
  await db.initializeDatabase();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((resolve) => server.close(resolve)));

test('sentences split on full stops and the Bangla danda, skipping headings and bullets', () => {
  assert.deepEqual(splitSentences('# Answer\n- Invoices are due in 30 days [1]. Late fees apply [1].\nধান কাটা হয়। Done.'), [
    'Invoices are due in 30 days [1].',
    'Late fees apply [1].',
    'ধান কাটা হয়।',
    'Done.',
  ]);
});

test('a fully cited answer with an exact quote is verified', () => {
  const v = verifyAnswer(
    'Invoices must be paid within 30 days of receipt [1]. The contract says "60 days written notice" is needed to terminate it [2].',
    SOURCES
  );
  assert.equal(v.status, 'verified', JSON.stringify(v.problems));
  assert.equal(v.checkedSentences, 2);
  assert.equal(v.supportedSentences, 2);
  assert.deepEqual(v.cited, [1, 2]);
});

test('unknown citations, missing citations, wrong quotes and weak support are reported', () => {
  const v = verifyAnswer(
    [
      'Invoices are due within 30 days of receipt [3].',
      'The vendor must also provide a dedicated support engineer on site.',
      'Termination needs "90 days written notice" from either side [2].',
      'Employees receive free parking and gym membership every year [1].',
    ].join(' '),
    SOURCES
  );
  const types = v.problems.map((p) => p.type).sort();
  assert.deepEqual(types, ['quote_not_found', 'uncited', 'unknown_citation', 'weak_support']);
  assert.equal(v.status, 'warnings');
});

test('the "not found" answer needs no citation', () => {
  const v = verifyAnswer('I could not find the answer to that in the uploaded documents.', SOURCES);
  assert.equal(v.problems.length, 0);
});

test('a document answer carries numbered sources and a citation check', async () => {
  const doc = await upload(path.join(SAMPLES, 'vendor-agreement.pdf'), 'application/pdf');
  useFakeModel('Overdue amounts carry interest of 1.5% per month [1].');
  const result = await RagService.query({ documentId: doc.documentId, question: 'What interest is charged on overdue payments?' });
  assert.equal(result.sources[0].n, 1);
  assert.equal(result.sources[0].page, 2);
  assert.equal(result.verification.status, 'verified', JSON.stringify(result.verification.problems));
});

async function readEvents(res) {
  const text = await res.text();
  return text
    .split('\n\n')
    .filter((block) => block.startsWith('data: '))
    .map((block) => JSON.parse(block.slice(6)));
}

test('the streaming endpoint sends sources first, then tokens, then the saved answer', async () => {
  const doc = await upload(path.join(SAMPLES, 'vendor-agreement.pdf'), 'application/pdf');
  const reply = 'Either party may end the agreement with 60 days written notice [1].';
  useFakeModel(reply);
  const res = await fetch(`${base}/api/langchain/rag/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'How much notice is needed to terminate?', documentId: doc.documentId }),
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);
  const events = await readEvents(res);
  assert.equal(events[0].type, 'sources');
  assert.equal(events[0].sources[0].page, 3);
  assert.ok(events[0].conversationId > 0);
  const tokens = events.filter((e) => e.type === 'token');
  assert.ok(tokens.length > 1, 'the answer arrived in pieces');
  assert.equal(tokens.map((t) => t.token).join(''), reply);
  const done = events[events.length - 1];
  assert.equal(done.type, 'done');
  assert.equal(done.data.assistantMessage.content, reply);
  assert.equal(done.data.verification.status, 'verified');

  const saved = await fetch(`${base}/api/conversations/${done.data.conversationId}/messages`).then((r) => r.json());
  const assistant = saved.data.find((m) => m.role === 'assistant');
  const usage = typeof assistant.token_usage === 'string' ? JSON.parse(assistant.token_usage) : assistant.token_usage;
  assert.equal(usage.sources[0].page, 3, 'sources are saved with the message');
});

test('a stream error is sent as an event', async () => {
  const res = await fetch(`${base}/api/langchain/rag/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'anything', documentId: 999999 }),
  });
  const events = await readEvents(res);
  assert.equal(events[events.length - 1].type, 'error');
});

test('the uploaded file can be fetched to open at a page', async () => {
  const doc = await upload(path.join(SAMPLES, 'vendor-agreement.pdf'), 'application/pdf');
  const res = await fetch(`${base}/api/langchain/documents/${doc.documentId}/file`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/pdf');
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  const missing = await fetch(`${base}/api/langchain/documents/999999/file`);
  assert.equal(missing.status, 404);
});
