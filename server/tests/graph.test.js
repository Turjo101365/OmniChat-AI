// The agent graph: what each run sends to the model, with a fake model.
const test = require('node:test');
const assert = require('node:assert/strict');

const { startApp, guest, api } = require('./helpers');
const ModelFactory = require('../services/langchain/modelFactory');
const { inferTask } = require('../services/langgraph/nodes/classifier');
const { systemPrompt } = require('../services/langgraph/nodes/generator');
const refiner = require('../services/langgraph/nodes/refiner');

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

  // A message can be deleted once, and only that one goes
  const path = `/api/conversations/${conversationId}/messages`;
  assert.equal((await client.del(`${path}/${last.assistantMessage.id}`)).status, 200);
  assert.equal((await client.del(`${path}/${last.assistantMessage.id}`)).status, 404);
  assert.equal((await client.del(`${path}/none`)).status, 404);
  const left = (await (await client.get(path)).json()).data.map((m) => m.content);
  assert.deepEqual(left, ['first', 'answer 1', 'second', 'answer 2', 'third']);
});

test('a question without a chosen task gets the fitting one', () => {
  assert.equal(inferTask('Summarize this article'), 'summary');
  assert.equal(inferTask('Explain how DNS works'), 'reasoning');
  assert.equal(inferTask('What does the uploaded file say?'), 'rag');
  assert.equal(inferTask('Hello', 7), 'rag');
  assert.equal(inferTask('Hello'), 'chat');
});

test('the instructions follow the task', () => {
  assert.match(systemPrompt({ task: 'rag', context: 'page one' }), /DOCUMENT CONTEXT:\npage one/);
  assert.equal(systemPrompt({ task: 'chat', customSystemPrompt: 'Be brief.' }), 'Be brief.');
});

test('sources are listed once under a document answer', async () => {
  const sources = [{ document: 'a.pdf', page: 2, snippet: 'text' }];
  const { response } = await refiner({ response: 'Answer.', sources });
  assert.match(response, /\[1\] \*\*a\.pdf\*\* \(Page 2\)/);
  assert.equal((await refiner({ response, sources })).response, response);
});
