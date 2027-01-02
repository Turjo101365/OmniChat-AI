// Runs the real server against a real database, stops it, wipes the uploads
// folder as Render does, and starts it again: everything must still be there.
//   DATABASE_URL=mysql://root:password@127.0.0.1:3306/omnichat npm run test:mysql
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { api, guest } = require('../helpers');

const SERVER = path.resolve(__dirname, '../..');
const UPLOADS = path.join(SERVER, 'uploads');
const PDF = path.resolve(SERVER, '../skills/cited-doc-qa/assets/sample/vendor-agreement.pdf');
const PORT = 5056;
const base = `http://127.0.0.1:${PORT}`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const uploadsLeft = () => fs.readdirSync(UPLOADS).filter((name) => name !== '.gitkeep');

let child;

async function start() {
  child = spawn(process.execPath, ['server.js'], {
    cwd: SERVER,
    stdio: 'inherit',
    env: { ...process.env, PORT, NODE_ENV: 'test', E2E_FAKE_MODEL: 'true', JWT_SECRET: 'test-only', OCR_ENABLED: 'false' },
  });
  // The database may still be starting, which the server has to sit out
  for (let i = 0; i < 120; i++) {
    const health = await fetch(`${base}/api/health`).then((r) => r.json(), () => null);
    if (health?.database === 'connected') return;
    await wait(1000);
  }
  throw new Error('The server did not reach the database.');
}

async function stop() {
  if (!child || child.exitCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
  await exited;
  clearTimeout(timer);
}

async function json(response, status = 200) {
  const res = await response;
  const text = await res.text();
  assert.equal(res.status, status, text);
  return JSON.parse(text).data;
}

test('accounts, chats and files survive a restart', { timeout: 300_000 }, async (t) => {
  assert.ok(process.env.DATABASE_URL, 'set DATABASE_URL to an empty test database');
  t.after(stop);
  await start();

  const session = await guest(base);
  let call = api(base, session.token);
  const doc = await json(call.upload(PDF, 'application/pdf'), 201);
  assert.deepEqual(uploadsLeft(), [], 'the file is in the database, not on disk');

  // Larger than one part
  const big = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'omnichat-')), 'big.txt');
  fs.writeFileSync(big, 'One more line of a long file that needs two parts.\n'.repeat(24_000));
  const bigDoc = await json(call.upload(big, 'text/plain'), 201);

  const answer = await json(
    call.post('/api/langchain/chat', { message: 'When are invoices due?', task: 'rag', documentId: doc.documentId })
  );
  const email = `restart-${Date.now()}@example.com`;
  await json(call.post('/api/auth/register', { name: 'Restart', email, password: 'a-long-password' }), 201);

  await stop();
  for (const name of uploadsLeft()) fs.rmSync(path.join(UPLOADS, name));
  await start();

  const login = await json(api(base).post('/api/auth/login', { email, password: 'a-long-password' }));
  assert.equal(login.user.id, session.user.id);
  call = api(base, login.token);

  const documents = await json(call.get('/api/langchain/documents'));
  assert.deepEqual(documents.map((d) => d.id).sort(), [doc.documentId, bigDoc.documentId].sort());
  for (const [id, file] of [[doc.documentId, PDF], [bigDoc.documentId, big]]) {
    const res = await call.get(`/api/langchain/documents/${id}/file`);
    assert.equal(res.status, 200);
    assert.ok(Buffer.from(await res.arrayBuffer()).equals(fs.readFileSync(file)), `${path.basename(file)} is unchanged`);
  }

  const messages = await json(call.get(`/api/conversations/${answer.conversationId}/messages`));
  assert.equal(messages.length, 2);
  assert.match(messages[1].content, /30 days/);
  const again = await json(
    call.post('/api/langchain/chat', { message: 'When are invoices due?', task: 'rag', documentId: doc.documentId })
  );
  assert.ok(again.sources.length > 0, 'the document can still be asked about');
  const usage = await json(call.get('/api/usage'));
  assert.equal(usage.totals.requests, 2);

  assert.equal((await call.del(`/api/langchain/documents/${doc.documentId}`)).status, 200);
  assert.equal((await call.get(`/api/langchain/documents/${doc.documentId}/file`)).status, 404);
  const db = require('../../config/database');
  const [left] = await db.getPool().query('SELECT COUNT(*) AS n FROM document_files WHERE document_id = ?', [doc.documentId]);
  await db.getPool().end();
  assert.equal(Number(left[0].n), 0, 'deleting a document deletes its file');
});
