// Shared test setup: an app on a free port and guest sessions to call it with.
const fs = require('fs');
const path = require('path');

process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1'; // nothing listens here, so the in-memory store is used
process.env.EMBEDDING_PROVIDER = 'local';
process.env.AUTH_RATE_LIMIT = '1000';

const db = require('../config/database');
const app = require('../app');

async function startApp() {
  await db.initializeDatabase();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  return { server, base, close: () => new Promise((resolve) => server.close(resolve)) };
}

async function guest(base) {
  const res = await fetch(`${base}/api/auth/guest`, { method: 'POST' });
  const body = await res.json();
  return body.data; // { token, user }
}

function api(base, token) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  return {
    get: (p) => fetch(`${base}${p}`, { headers }),
    del: (p) => fetch(`${base}${p}`, { method: 'DELETE', headers }),
    post: (p, body) =>
      fetch(`${base}${p}`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}),
      }),
    patch: (p, body) =>
      fetch(`${base}${p}`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}),
      }),
    upload: (file, mimeType) => {
      const form = new FormData();
      form.append('document', new Blob([fs.readFileSync(file)], { type: mimeType }), path.basename(file));
      return fetch(`${base}/api/langchain/documents/upload`, { method: 'POST', headers, body: form });
    },
  };
}

module.exports = { startApp, guest, api };
