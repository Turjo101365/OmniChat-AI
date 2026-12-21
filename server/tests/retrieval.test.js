// Hybrid search, stored vectors and OCR. Runs without MySQL (in-memory store)
// and without network access (OCR language data ships with npm).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1';
process.env.EMBEDDING_PROVIDER = 'local';
process.env.OCR_LANGS = 'eng';

const db = require('../config/database');
const DocumentService = require('../services/langchain/documentService');
const retrieverService = require('../services/langchain/retrieverService');
const ocrService = require('../services/langchain/ocrService');
const { tokenize, Bm25Index, rank } = require('../services/langchain/hybridSearch');

const SAMPLES = path.resolve(__dirname, '../../skills/cited-doc-qa/assets/sample');
const FIXTURES = path.resolve(__dirname, 'fixtures');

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

test.after(async () => {
  await ocrService.terminate();
});

test('the tokenizer keeps Bangla words and drops English stopwords', () => {
  assert.deepEqual(tokenize('What is the ধানের দাম?'), ['ধানের', 'দাম']);
});

test('BM25 ranks the chunk with the rare exact term first', () => {
  const index = new Bm25Index([
    'The vendor provides support during business hours.',
    'Clause 7.4 sets the liability cap at twelve months of fees.',
    'Support tickets are answered within one business day.',
  ]);
  const scores = index.scores('clause 7.4 liability');
  assert.equal(scores.indexOf(Math.max(...scores)), 1);
  assert.equal(scores[0], 0);
});

test('hybrid ranking fuses keyword and vector ranks', () => {
  const texts = ['alpha beta beta beta', 'gamma delta', 'alpha gamma'];
  // vectors favour text 1, keywords favour texts 0 and 2
  const vectors = [[0, 1], [1, 0], [0.6, 0.8]];
  const hybrid = rank({ texts, vectors, queryVector: [1, 0], query: 'alpha', k: 3, mode: 'hybrid' });
  assert.equal(hybrid[0].index, 2, 'the chunk both methods like wins');
  const keyword = rank({ texts, vectors, queryVector: [1, 0], query: 'alpha', k: 3, mode: 'keyword' });
  assert.deepEqual(keyword.map((r) => r.index).sort(), [0, 2], 'keyword mode only returns keyword hits');
  const vector = rank({ texts, vectors, queryVector: [1, 0], query: 'alpha', k: 1, mode: 'vector' });
  assert.equal(vector[0].index, 1);
});

test('hybrid search finds an exact clause figure in a real document', async () => {
  const doc = await upload(path.join(SAMPLES, 'vendor-agreement.pdf'), 'application/pdf');
  const hits = await retrieverService.searchSimilarChunks({
    documentId: doc.documentId,
    query: 'How many days written notice for termination?',
    k: 2,
  });
  assert.equal(hits[0].page, 3);
  assert.match(hits[0].content, /60 days written notice/);
  assert.equal(hits[0].retrieval.mode, 'hybrid');
  assert.ok(hits[0].retrieval.keywordRank !== null);
});

test('vectors are saved with the chunks and reused after a restart', async () => {
  const doc = await upload(path.join(SAMPLES, 'handbook.md'), 'text/markdown');
  assert.equal(doc.embeddingModel, 'local-hash-384-v2');
  const saved = await DocumentService.getChunksByDocumentId(doc.documentId);
  assert.ok(saved.every((c) => Array.isArray(c.embedding) && c.embedding.length === 384));
  assert.ok(saved.every((c) => c.embedding_model === 'local-hash-384-v2'));

  retrieverService.clearAll(); // what a restart does to the in-process cache
  const before = { ...retrieverService.stats };
  await retrieverService.searchSimilarChunks({ documentId: doc.documentId, query: 'leave policy' });
  assert.equal(retrieverService.stats.embedded - before.embedded, 0, 'nothing was embedded again');
  assert.equal(retrieverService.stats.reused - before.reused, saved.length);
});

test('chunks saved without a vector are embedded once and written back', async () => {
  const doc = await upload(path.join(SAMPLES, 'krishi-nirdeshika-bn.md'), 'text/markdown');
  const chunks = await DocumentService.getChunksByDocumentId(doc.documentId);
  for (const c of chunks) {
    await db.query('UPDATE document_chunks SET embedding = ?, embedding_model = ? WHERE id = ?', [null, null, c.id]);
  }
  retrieverService.clearAll();
  const before = retrieverService.stats.embedded;
  await retrieverService.searchSimilarChunks({ documentId: doc.documentId, query: 'ধান' });
  assert.equal(retrieverService.stats.embedded - before, chunks.length);
  const after = await DocumentService.getChunksByDocumentId(doc.documentId);
  assert.ok(after.every((c) => Array.isArray(c.embedding)), 'vectors were written back');
});

test('a scanned PDF is read with OCR and keeps its page numbers', { timeout: 120000 }, async () => {
  const doc = await upload(path.join(FIXTURES, 'scanned-notice.pdf'), 'application/pdf');
  assert.deepEqual(doc.ocrPages, [1, 2]);
  const chunks = await DocumentService.getChunksByDocumentId(doc.documentId);
  const parking = chunks.find((c) => /90 minutes/.test(c.content));
  assert.ok(parking, `OCR text was ${chunks.map((c) => c.content).join(' | ')}`);
  assert.equal(parking.metadata.page, 2);
  assert.equal(parking.metadata.ocr, true);

  const hits = await retrieverService.searchSimilarChunks({
    documentId: doc.documentId,
    query: 'What are the visiting hours?',
    k: 1,
  });
  assert.equal(hits[0].page, 1);
  assert.equal(hits[0].ocr, true);
});

test('an image upload is read with OCR', { timeout: 120000 }, async () => {
  const doc = await upload(path.join(FIXTURES, 'receipt.png'), 'image/png');
  const chunks = await DocumentService.getChunksByDocumentId(doc.documentId);
  assert.match(chunks.map((c) => c.content).join(' '), /1,?250/);
});

test('a PDF with a text layer is not sent to OCR', async () => {
  const doc = await upload(path.join(SAMPLES, 'vendor-agreement.pdf'), 'application/pdf');
  assert.deepEqual(doc.ocrPages, []);
});
