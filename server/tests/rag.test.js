// Tests for the document answering pipeline. They run without MySQL (the
// database falls back to its in-memory store) and without provider keys
// (a fake chat model stands in for the provider).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1'; // nothing listens here, so the in-memory store is used
process.env.EMBEDDING_PROVIDER = 'local';

const db = require('../config/database');
const DocumentService = require('../services/langchain/documentService');
const RagService = require('../services/langchain/ragService');
const ModelFactory = require('../services/langchain/modelFactory');
const PromptService = require('../services/langchain/promptService');
const EmbeddingService = require('../services/langchain/embeddingService');
const { FakeListChatModel } = require('@langchain/core/utils/testing');

const SAMPLES = path.resolve(__dirname, '../../skills/cited-doc-qa/assets/sample');

let lastPrompt = '';
function useFakeModel(reply) {
  ModelFactory.createModel = () => {
    const model = new FakeListChatModel({ responses: [reply] });
    const invoke = model.invoke.bind(model);
    model.invoke = async (input, options) => {
      lastPrompt = JSON.stringify(input);
      return invoke(input, options);
    };
    return model;
  };
}

async function upload(file, mimeType) {
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'omnichat-')), path.basename(file));
  fs.copyFileSync(file, tmp);
  return DocumentService.processUploadedFile({
    filePath: tmp,
    originalFilename: path.basename(file),
    mimeType,
    fileSize: fs.statSync(tmp).size,
  });
}

test.before(async () => {
  await db.initializeDatabase();
});

test('local embeddings are deterministic, 384-dimensional and unit length', async () => {
  const emb = EmbeddingService.createEmbeddingModel();
  const a = await emb.embedQuery('Invoices are due within 30 days');
  const b = await emb.embedQuery('Invoices are due within 30 days');
  assert.equal(a.length, 384);
  assert.deepEqual(a, b);
  const norm = Math.sqrt(a.reduce((s, x) => s + x * x, 0));
  assert.ok(Math.abs(norm - 1) < 1e-9);
});

test('the RAG prompt tells the model to answer only from the context', async () => {
  const messages = await PromptService.getRagPrompt().formatMessages({
    context: 'CTX',
    question: 'Q',
    history: [],
  });
  const system = messages[0].content;
  assert.match(system, /exclusively the provided document context/);
  assert.match(system, /I could not find the answer to that in the uploaded documents\./);
  assert.match(system, /CTX/);
});

test('a PDF upload keeps real page numbers', async () => {
  const doc = await upload(path.join(SAMPLES, 'vendor-agreement.pdf'), 'application/pdf');
  assert.ok(doc.documentId > 0);
  const chunks = await DocumentService.getChunksByDocumentId(doc.documentId);
  const payment = chunks.find((c) => c.content.includes('1.5% per month'));
  assert.ok(payment, 'payment clause was indexed');
  assert.equal(payment.metadata.page, 2);
  const termination = chunks.find((c) => c.content.includes('60 days written notice'));
  assert.equal(termination.metadata.page, 3);
});

test('a document answer cites the file and page it came from', async () => {
  const doc = await upload(path.join(SAMPLES, 'vendor-agreement.pdf'), 'application/pdf');
  useFakeModel('Overdue amounts carry interest of 1.5% per month.');
  const result = await RagService.query({
    documentId: doc.documentId,
    question: 'What interest is charged on overdue payments?',
  });
  assert.equal(result.answer, 'Overdue amounts carry interest of 1.5% per month.');
  assert.ok(lastPrompt.includes('1.5% per month'), 'the retrieved chunk was sent as context');
  const pages = result.sources.map((s) => `${s.document} p${s.page}`);
  assert.ok(pages.includes('vendor-agreement.pdf p2'), `sources were ${pages.join(', ')}`);
  const keys = result.sources.map((s) => `${s.document}_p${s.page}`);
  assert.equal(new Set(keys).size, keys.length, 'sources are listed once each');
});

test('Markdown uploads are listed newest first and can be deleted', async () => {
  const doc = await upload(path.join(SAMPLES, 'handbook.md'), 'text/markdown');
  const listed = await DocumentService.listDocuments(1);
  assert.equal(listed[0].id, doc.documentId);
  assert.equal(await DocumentService.deleteDocument(doc.documentId), true);
  assert.deepEqual(await DocumentService.getChunksByDocumentId(doc.documentId), []);
});

test('an empty question is refused before any model call', async () => {
  await assert.rejects(RagService.query({ question: '   ' }), /A question is required/);
});
