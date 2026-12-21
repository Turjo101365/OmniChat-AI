// Starts the Express app on a free port and checks the health and 404 routes.
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1';

const app = require('../app');

let server;
let base;

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => new Promise((resolve) => server.close(resolve)));

test('GET /api/health answers', async () => {
  const res = await fetch(`${base}/api/health`);
  const body = await res.json();
  assert.ok([200, 503].includes(res.status), `status ${res.status}`);
  assert.equal(typeof body, 'object');
});

test('an unknown API path returns a JSON 404', async () => {
  const res = await fetch(`${base}/api/does-not-exist`);
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.success, false);
});
