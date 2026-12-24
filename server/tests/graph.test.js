// The agent graph: what each run sends to the model, with a fake model.
const test = require('node:test');
const assert = require('node:assert/strict');

const { startApp, guest, api } = require('./helpers');
const ModelFactory = require('../services/langchain/modelFactory');

test('every turn of a conversation sends each message once', async (t) => {
  const app = await startApp();
  t.after(app.close);
  const seen = [];
  const original = ModelFactory.createModel;
  t.after(() => {
    ModelFactory.createModel = original;
  });
  ModelFactory.createModel = () => ({
    invoke: async (messages) => {
      seen.push(messages.slice(1).map((m) => m.content));
      return { content: `answer ${seen.length}` };
    },
  });

  const client = api(app.base, (await guest(app.base)).token);
  let conversationId = null;
  let last;
  for (const message of ['first', 'second', 'third']) {
    const res = await client.post('/api/langgraph/chat', { message, conversationId });
    assert.equal(res.status, 200);
    last = (await res.json()).data;
    conversationId = last.conversationId;
  }

  assert.deepEqual(seen, [
    ['first'],
    ['first', 'answer 1', 'second'],
    ['first', 'answer 1', 'second', 'answer 2', 'third'],
  ]);
  assert.deepEqual(last.steps.map((s) => s.node), ['classifier', 'generator', 'refiner']);
});
