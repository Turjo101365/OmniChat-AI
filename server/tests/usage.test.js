// Token and cost tracking, and the usage summary behind the dashboard.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { startApp, guest, api } = require('./helpers');
const ModelFactory = require('../services/langchain/modelFactory');
const pricing = require('../services/usage/pricing');
const UsageTracker = require('../services/usage/usageTracker');
const { FakeListChatModel } = require('@langchain/core/utils/testing');

const PDF = path.resolve(__dirname, '../../skills/cited-doc-qa/assets/sample/vendor-agreement.pdf');

let ctx;
test.before(async () => {
  ctx = await startApp();
});
test.after(() => ctx.close());

test('prices: free models cost nothing, MODEL_PRICES and OpenRouter prices are used, others are unknown', () => {
  assert.equal(pricing.costFor({ model: 'meta/llama:free', inputTokens: 1000, outputTokens: 1000 }), 0);
  pricing.rememberOpenRouterPricing([{ id: 'openai/gpt-4o-mini', pricing: { prompt: '0.00000015', completion: '0.0000006' } }]);
  assert.equal(pricing.costFor({ model: 'openai/gpt-4o-mini', inputTokens: 1_000_000, outputTokens: 1_000_000 }), 0.75);
  process.env.MODEL_PRICES = JSON.stringify({ 'acme/model': [2, 8] });
  assert.equal(pricing.costFor({ model: 'acme/model', inputTokens: 500_000, outputTokens: 250_000 }), 3);
  delete process.env.MODEL_PRICES;
  assert.equal(pricing.costFor({ model: 'nobody/knows', inputTokens: 10, outputTokens: 10 }), null);
});

test('the tracker uses reported usage and estimates when there is none', () => {
  const reported = new UsageTracker();
  reported.handleLLMEnd({ llmOutput: { tokenUsage: { promptTokens: 120, completionTokens: 30 } }, generations: [] });
  assert.deepEqual(reported.totals(), { inputTokens: 120, outputTokens: 30, estimated: false });

  const fromMetadata = new UsageTracker();
  fromMetadata.handleLLMEnd({ generations: [[{ text: 'hi', message: { usage_metadata: { input_tokens: 9, output_tokens: 2 } } }]] });
  assert.deepEqual(fromMetadata.totals(), { inputTokens: 9, outputTokens: 2, estimated: false });

  const silent = new UsageTracker();
  assert.deepEqual(silent.totals({ inputText: 'x'.repeat(40), outputText: 'y'.repeat(8) }), { inputTokens: 10, outputTokens: 2, estimated: true });
});

test('each answer is recorded and the summary adds it up per day, model and task', async () => {
  ModelFactory.createModel = () => new FakeListChatModel({ responses: ['Invoices are due within 30 days of receipt [1].'] });
  const session = await guest(ctx.base);
  const client = api(ctx.base, session.token);
  const doc = (await client.upload(PDF, 'application/pdf').then((r) => r.json())).data;

  const chat = await client.post('/api/langchain/chat', { message: 'Say hello', model: 'meta/llama:free' }).then((r) => r.json());
  assert.ok(chat.data.assistantMessage, JSON.stringify(chat));
  const usage = typeof chat.data.assistantMessage.token_usage === 'string' ? JSON.parse(chat.data.assistantMessage.token_usage) : chat.data.assistantMessage.token_usage;
  assert.ok(usage.totalTokens > 0, 'the message carries its token count');
  assert.equal(usage.costUsd, 0);

  const stream = await client.post('/api/langchain/rag/stream', { message: 'When are invoices due?', documentId: doc.documentId, model: 'nobody/knows' });
  await stream.text();

  const res = await client.get('/api/usage?days=7');
  assert.equal(res.status, 200);
  const data = (await res.json()).data;
  assert.equal(data.days, 7);
  assert.equal(data.byDay.length, 7);
  assert.equal(data.totals.requests, 2);
  assert.equal(data.totals.unpricedRequests, 1);
  assert.equal(data.totals.estimatedRequests, 2, 'the fake model reports no usage, so both are estimates');
  assert.equal(data.byDay[6].requests, 2, 'today is the last day');
  assert.deepEqual(data.byTask.map((t) => t.task).sort(), ['chat', 'rag']);
  const unpriced = data.byModel.find((m) => m.model === 'nobody/knows');
  assert.equal(unpriced.costUsd, null);

  // Another user sees none of it
  const other = await api(ctx.base, (await guest(ctx.base)).token).get('/api/usage').then((r) => r.json());
  assert.equal(other.data.totals.requests, 0);
});

test('the usage summary needs a session', async () => {
  assert.equal((await api(ctx.base).get('/api/usage')).status, 401);
});
