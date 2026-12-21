// Answers that draw on several documents at once (scope "all" or a documentIds list).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const { startApp, guest, api } = require('./helpers');
const ModelFactory = require('../services/langchain/modelFactory');
const { FakeListChatModel } = require('@langchain/core/utils/testing');

const SAMPLES = path.resolve(__dirname, '../../skills/cited-doc-qa/assets/sample');
const PDF = path.join(SAMPLES, 'vendor-agreement.pdf');
const HANDBOOK = path.join(SAMPLES, 'handbook.md');

let ctx;
let alice;
let bob;
let docs;

test.before(async () => {
  ctx = await startApp();
  alice = api(ctx.base, (await guest(ctx.base)).token);
  bob = api(ctx.base, (await guest(ctx.base)).token);
  docs = {};
  for (const [name, file, type] of [['pdf', PDF, 'application/pdf'], ['md', HANDBOOK, 'text/markdown']]) {
    const res = await alice.upload(file, type);
    const body = await res.json();
    assert.equal(res.status, 201, JSON.stringify(body));
    docs[name] = body.data.documentId;
  }
  ModelFactory.createModel = () =>
    new FakeListChatModel({ responses: ['Overdue amounts carry 1.5% per month [1]. Staff get 18 days of leave [2].'] });
});
test.after(() => ctx.close());

async function ask(client, body) {
  const res = await client.post('/api/langchain/rag/query', { question: 'late payment interest and annual leave days', ...body });
  return { status: res.status, body: await res.json() };
}

test('scope "all" searches every document of the user and cites both', async () => {
  const { status, body } = await ask(alice, { scope: 'all', mode: 'keyword' });
  assert.equal(status, 200, JSON.stringify(body));
  const result = body.data;
  const files = new Set(result.sources.map((s) => s.document));
  assert.ok(files.has('vendor-agreement.pdf'), `sources: ${[...files].join(', ')}`);
  assert.ok(files.has('handbook.md'), `sources: ${[...files].join(', ')}`);
  assert.deepEqual([...result.documentIds].sort(), [docs.pdf, docs.md].sort());
  const pdfSource = result.sources.find((s) => s.document === 'vendor-agreement.pdf');
  assert.equal(pdfSource.page, 2);
});

test('a documentIds list limits the search to those documents', async () => {
  const { status, body } = await ask(alice, { documentIds: [docs.md], mode: 'keyword' });
  assert.equal(status, 200, JSON.stringify(body));
  assert.ok(body.data.sources.every((s) => s.document === 'handbook.md'));
});

test("another user's document in documentIds is refused", async () => {
  const { status } = await ask(bob, { documentIds: [docs.pdf, docs.md] });
  assert.equal(status, 404);
});

test('scope "all" with no documents explains what to do', async () => {
  const { status, body } = await ask(bob, { scope: 'all' });
  assert.equal(status, 400);
  assert.match(body.error, /upload/i);
});
