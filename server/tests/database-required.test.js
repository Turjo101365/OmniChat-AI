// With DATABASE_URL set, data must never go to memory while the database is away
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DATABASE_URL = 'mysql://user:secret-word@127.0.0.1:1/omnichat?ssl={"rejectUnauthorized":true}';

const { startApp } = require('./helpers');
const config = require('../config/env');
const db = require('../config/database');

let app;
test.before(async () => {
  app = await startApp();
});
test.after(async () => {
  await db.getPool().end(); // stops the timer that closes idle connections
  await app.close();
});

test('the API answers 503 instead of saving to memory', async () => {
  const res = await fetch(`${app.base}/api/auth/guest`, { method: 'POST' });
  assert.equal(res.status, 503);
  const body = await res.text();
  assert.match(body, /database cannot be reached/);
  assert.doesNotMatch(body, /secret-word|127\.0\.0\.1/);
  await assert.rejects(db.query('SELECT 1'), { status: 503 });
});

test('the health check still answers, and says so', async () => {
  const res = await fetch(`${app.base}/api/health`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).database, 'unavailable');
});

test('the address decides whether the certificate is checked', () => {
  assert.deepEqual(config.db.ssl, { rejectUnauthorized: true });
});
