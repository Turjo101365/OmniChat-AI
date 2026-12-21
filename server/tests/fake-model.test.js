// The end-to-end stand-in model can never be turned on in production.
const test = require('node:test');
const assert = require('node:assert/strict');
const fake = require('../services/langchain/fakeModel');

test('the stand-in model needs E2E_FAKE_MODEL and is refused in production', () => {
  const saved = { flag: process.env.E2E_FAKE_MODEL, env: process.env.NODE_ENV };
  try {
    delete process.env.E2E_FAKE_MODEL;
    assert.equal(fake.enabled(), false);
    process.env.E2E_FAKE_MODEL = 'true';
    process.env.NODE_ENV = 'test';
    assert.equal(fake.enabled(), true);
    process.env.NODE_ENV = 'production';
    assert.equal(fake.enabled(), false);
  } finally {
    if (saved.flag === undefined) delete process.env.E2E_FAKE_MODEL;
    else process.env.E2E_FAKE_MODEL = saved.flag;
    if (saved.env === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = saved.env;
  }
});

test('it answers a document question by citing source 1', async () => {
  const { HumanMessage, SystemMessage } = require('@langchain/core/messages');
  const model = new fake.E2EFakeChatModel({});
  const reply = await model.invoke([
    new SystemMessage('Rules [1] and [2].\nContext:\n[1] a.pdf, page 2\n4. Payment terms.\nInvoices are due within 30 days of receipt.'),
    new HumanMessage('When are invoices due?'),
  ]);
  assert.equal(reply.content, 'Invoices are due within 30 days of receipt [1].');
});
