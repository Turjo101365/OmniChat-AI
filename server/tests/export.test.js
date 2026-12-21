// Conversation export as Markdown and JSON, with sources and the citation check.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const { startApp, guest, api } = require('./helpers');
const ModelFactory = require('../services/langchain/modelFactory');
const { FakeListChatModel } = require('@langchain/core/utils/testing');

const PDF = path.resolve(__dirname, '../../skills/cited-doc-qa/assets/sample/vendor-agreement.pdf');

let ctx;
let alice;
let bob;
let conversationId;

test.before(async () => {
  ctx = await startApp();
  alice = api(ctx.base, (await guest(ctx.base)).token);
  bob = api(ctx.base, (await guest(ctx.base)).token);
  const up = await alice.upload(PDF, 'application/pdf');
  const doc = (await up.json()).data;
  ModelFactory.createModel = () =>
    new FakeListChatModel({ responses: ['Overdue amounts carry interest of "1.5% per month" [1].'] });
  const res = await alice.post('/api/langchain/chat', {
    message: 'What interest is charged on late payments?',
    task: 'rag',
    documentId: doc.documentId,
    mode: 'keyword',
  });
  const body = await res.json();
  assert.equal(res.status, 200, JSON.stringify(body));
  conversationId = body.data.conversationId;
  assert.ok(conversationId, JSON.stringify(body.data));
});
test.after(() => ctx.close());

test('Markdown export has the question, the answer and its sources with pages', async () => {
  const res = await alice.get(`/api/conversations/${conversationId}/export`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/markdown/);
  assert.match(res.headers.get('content-disposition'), /attachment; filename=".+\.md"/);
  const md = await res.text();
  assert.match(md, /## You\n\nWhat interest is charged on late payments\?/);
  assert.match(md, /## OmniChat AI\n\nOverdue amounts carry interest of "1\.5% per month" \[1\]\./);
  assert.match(md, /\*\*Sources\*\*\n\n- \[1\] vendor-agreement\.pdf, page 2/);
  assert.match(md, /_Citation check: verified_/);
});

test('JSON export is structured and keeps the citation check', async () => {
  const res = await alice.get(`/api/conversations/${conversationId}/export?format=json`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.format, 'omnichat-conversation');
  const answer = data.messages.find((m) => m.role === 'assistant');
  assert.equal(answer.sources[0].page, 2);
  assert.equal(answer.citationCheck, 'verified');
});

test('an unknown format is refused and another user gets 404', async () => {
  assert.equal((await alice.get(`/api/conversations/${conversationId}/export?format=pdf`)).status, 400);
  assert.equal((await bob.get(`/api/conversations/${conversationId}/export`)).status, 404);
});
