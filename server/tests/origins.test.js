// Which websites may call the API from a browser
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.CLIENT_URL = 'https://app.example.com/, https://other.example.com';
process.env.NODE_ENV = 'production';

const { startApp } = require('./helpers');
const { isAllowedOrigin } = require('../config/origins');

let app;
test.before(async () => {
  app = await startApp();
});
test.after(() => app.close());

const call = (origin, options = {}) =>
  fetch(`${app.base}/api/health`, { ...options, headers: { ...(origin && { Origin: origin }), ...options.headers } });

test('the sites in CLIENT_URL and the app itself may call the API', async () => {
  for (const origin of ['https://app.example.com', 'https://other.example.com', app.base]) {
    const res = await call(origin);
    assert.equal(res.status, 200, origin);
    assert.equal(res.headers.get('access-control-allow-origin'), origin);
  }
  assert.equal((await call(null)).status, 200, 'no Origin header');
});

test('a preflight from an allowed site is answered', async () => {
  const res = await call('https://app.example.com', { method: 'OPTIONS', headers: { 'Access-Control-Request-Method': 'DELETE' } });
  assert.equal(res.status, 204);
  assert.match(res.headers.get('access-control-allow-methods'), /DELETE/);
});

test('other websites are refused, before and after the preflight', async () => {
  for (const origin of ['https://evil.example', 'https://app.example.com.evil.example', 'http://localhost:5173', 'null']) {
    for (const method of ['GET', 'OPTIONS']) {
      const res = await call(origin, { method });
      assert.equal(res.status, 403, `${method} ${origin}`);
      assert.equal(res.headers.get('access-control-allow-origin'), null);
    }
  }
});

test('another port on the same machine is another website', () => {
  assert.equal(isAllowedOrigin('http://192.168.1.5:5002', '192.168.1.5:5002'), true);
  assert.equal(isAllowedOrigin('http://192.168.1.5:8080', '192.168.1.5:5002'), false);
});
