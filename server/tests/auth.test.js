// Guest sessions, accounts, and that one user never sees another's data.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { startApp, guest, api } = require('./helpers');
const ModelFactory = require('../services/langchain/modelFactory');
const { FakeListChatModel } = require('@langchain/core/utils/testing');

const SAMPLES = path.resolve(__dirname, '../../skills/cited-doc-qa/assets/sample');
const PDF = path.join(SAMPLES, 'vendor-agreement.pdf');

let ctx;
test.before(async () => {
  ctx = await startApp();
  ModelFactory.createModel = () => new FakeListChatModel({ responses: ['Invoices are due within 30 days of receipt [1].'] });
});
test.after(() => ctx.close());

test('a request without a token is refused', async () => {
  const res = await api(ctx.base).get('/api/conversations');
  assert.equal(res.status, 401);
});

test('a bad token is refused', async () => {
  const res = await api(ctx.base, 'not-a-token').get('/api/conversations');
  assert.equal(res.status, 401);
});

test('a guest session works at once and says it is a guest', async () => {
  const { token, user } = await guest(ctx.base);
  assert.ok(token);
  assert.equal(user.guest, true);
  assert.equal(user.email, null);
  const me = await api(ctx.base, token).get('/api/auth/me').then((r) => r.json());
  assert.equal(me.data.id, user.id);
});

test('a guest who creates an account keeps their documents', async () => {
  const { token } = await guest(ctx.base);
  const client = api(ctx.base, token);
  const up = await client.upload(PDF, 'application/pdf').then((r) => r.json());
  const reg = await client.post('/api/auth/register', { name: 'Turjo', email: 'Turjo@Example.com', password: 'longenough1' });
  assert.equal(reg.status, 201);
  const account = (await reg.json()).data;
  assert.equal(account.user.guest, false);
  assert.equal(account.user.email, 'turjo@example.com');

  const docs = await api(ctx.base, account.token).get('/api/langchain/documents').then((r) => r.json());
  assert.ok(docs.data.some((d) => d.id === up.data.documentId), 'the upload moved with the account');

  const login = await api(ctx.base).post('/api/auth/login', { email: 'turjo@example.com', password: 'longenough1' });
  assert.equal(login.status, 200);
  assert.equal((await login.json()).data.user.id, account.user.id);
});

test('sign-in and sign-up refuse bad input', async () => {
  const anon = api(ctx.base);
  assert.equal((await anon.post('/api/auth/login', { email: 'turjo@example.com', password: 'wrong-password' })).status, 401);
  assert.equal((await anon.post('/api/auth/login', { email: 'nobody@example.com', password: 'whatever12' })).status, 401);
  assert.equal((await anon.post('/api/auth/register', { email: 'turjo@example.com', password: 'longenough1' })).status, 409);
  assert.equal((await anon.post('/api/auth/register', { email: 'new@example.com', password: 'short' })).status, 400);
  assert.equal((await anon.post('/api/auth/register', { email: 'not-an-email', password: 'longenough1' })).status, 400);
});

test("one user cannot see, read, ask about or delete another user's documents", async () => {
  const alice = api(ctx.base, (await guest(ctx.base)).token);
  const bob = api(ctx.base, (await guest(ctx.base)).token);
  const doc = (await alice.upload(PDF, 'application/pdf').then((r) => r.json())).data;

  const bobDocs = await bob.get('/api/langchain/documents').then((r) => r.json());
  assert.ok(!bobDocs.data.some((d) => d.id === doc.documentId), 'not listed');
  assert.equal((await bob.get(`/api/langchain/documents/${doc.documentId}/file`)).status, 404);
  assert.equal((await bob.del(`/api/langchain/documents/${doc.documentId}`)).status, 404);
  assert.equal((await bob.post('/api/langchain/rag/query', { question: 'When are invoices due?', documentId: doc.documentId })).status, 404);

  const stream = await bob.post('/api/langchain/rag/stream', { message: 'When are invoices due?', documentId: doc.documentId });
  assert.match(await stream.text(), /"type":"error"/);

  // Bob's default document is never Alice's
  const own = await bob.post('/api/langchain/rag/query', { question: 'When are invoices due?' });
  assert.equal(own.status, 400);
  assert.match((await own.json()).error, /No uploaded documents/);

  // Alice still has it
  assert.equal((await alice.get(`/api/langchain/documents/${doc.documentId}/file`)).status, 200);
});

test("one user cannot open, rename, search or delete another user's conversations", async () => {
  const alice = api(ctx.base, (await guest(ctx.base)).token);
  const bob = api(ctx.base, (await guest(ctx.base)).token);
  const created = await alice.post('/api/conversations', { title: 'Alice private budget' }).then((r) => r.json());
  const id = created.data.id;

  assert.equal((await bob.get(`/api/conversations/${id}`)).status, 404);
  assert.equal((await bob.get(`/api/conversations/${id}/messages`)).status, 404);
  assert.equal((await bob.patch(`/api/conversations/${id}`, { title: 'mine now' })).status, 404);
  assert.equal((await bob.del(`/api/conversations/${id}/messages/1`)).status, 404);
  assert.equal((await bob.del(`/api/conversations/${id}`)).status, 404);
  const listed = await bob.get('/api/conversations').then((r) => r.json());
  assert.ok(!listed.data.some((c) => c.id === id));
  const found = await bob.get('/api/conversations/search?q=budget').then((r) => r.json());
  assert.ok(!found.data.some((c) => c.id === id));
  // Writing into someone else's conversation is refused too
  assert.equal((await bob.post('/api/langchain/chat', { message: 'hi', conversationId: id })).status, 404);
  assert.equal((await bob.get(`/api/langgraph/state/thread-${id}`)).status, 404);

  assert.equal((await alice.get(`/api/conversations/${id}`)).status, 200);
});

test('AUTH_REQUIRED=false lets requests without a token act as the demo user', async () => {
  process.env.AUTH_REQUIRED = 'false';
  try {
    const res = await api(ctx.base).get('/api/conversations');
    assert.equal(res.status, 200);
  } finally {
    delete process.env.AUTH_REQUIRED;
  }
});
