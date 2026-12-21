// The OpenAPI description matches the routes Express actually serves.
const test = require('node:test');
const assert = require('node:assert/strict');

const { startApp } = require('./helpers');
const app = require('../app');
const { spec } = require('../docs/openapi');

function mountPath(layer) {
  // Express 4 keeps the mount path in the layer's regexp, e.g. /^\/api\/auth\/?(?=\/|$)/i
  const src = layer.regexp && layer.regexp.source;
  if (!src || src === '^\\/?$' || layer.regexp.fast_slash) return '';
  return src.replace('^', '').replace('\\/?(?=\\/|$)', '').replace(/\\\//g, '/');
}

function expressRoutes() {
  const out = new Set();
  const stack = (app._router || app.router).stack;
  for (const layer of stack) {
    if (layer.route) {
      for (const m of Object.keys(layer.route.methods)) out.add(`${m.toUpperCase()} ${layer.route.path}`);
    } else if (layer.name === 'router' && layer.handle.stack) {
      const base = mountPath(layer);
      for (const sub of layer.handle.stack) {
        if (!sub.route) continue;
        const p = sub.route.path === '/' ? base : base + sub.route.path;
        for (const m of Object.keys(sub.route.methods)) out.add(`${m.toUpperCase()} ${p}`);
      }
    }
  }
  return [...out]
    .filter((r) => r.includes(' /api/') && !r.includes('*'))
    .filter((r) => !/ \/api\/(openapi\.json|docs)$/.test(r))
    .map((r) => r.replace(/:(\w+)/g, '{$1}'))
    .sort();
}

function specRoutes() {
  const out = [];
  for (const [p, item] of Object.entries(spec.paths)) {
    for (const m of ['get', 'post', 'patch', 'put', 'delete']) if (item[m]) out.push(`${m.toUpperCase()} ${p}`);
  }
  return out.sort();
}

test('every Express API route is described, and nothing else', () => {
  assert.deepEqual(specRoutes(), expressRoutes());
});

test('every $ref points at a defined component', () => {
  const refs = JSON.stringify(spec).match(/"#\/components\/[^"]+"/g) || [];
  for (const ref of refs) {
    const parts = JSON.parse(ref).slice(2).split('/');
    let node = spec;
    for (const part of parts) node = node && node[part];
    assert.ok(node, `missing ${ref}`);
  }
});

test('the spec and the docs page are served', async () => {
  const ctx = await startApp();
  try {
    const res = await fetch(`${ctx.base}/api/openapi.json`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.openapi, '3.1.0');
    const docs = await fetch(`${ctx.base}/api/docs`);
    assert.equal(docs.status, 200);
    assert.match(await docs.text(), /SwaggerUIBundle\(\{ url: '\/api\/openapi\.json'/);
  } finally {
    await ctx.close();
  }
});
