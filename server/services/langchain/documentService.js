const fs = require('fs');
const path = require('path');
const { PDFParse } = require('pdf-parse');
const { RecursiveCharacterTextSplitter } = require('@langchain/textsplitters');
const db = require('../../config/database');
const EmbeddingService = require('./embeddingService');
const ocrService = require('./ocrService');
const fileStore = require('./fileStore');

const IMAGE_MIME = /^image\/(png|jpe?g|webp|bmp)$/;

function parseEmbedding(value) {
  if (!value) return null;
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}

class DocumentService {
  /**
   * Returns the text of each PDF page in order (pdf-parse v2 API)
   */
  static async extractPdfPages(buffer) {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      return (result.pages || [])
        .slice()
        .sort((a, b) => a.num - b.num)
        .map((p) => p.text || '');
    } finally {
      await parser.destroy();
    }
  }

  /**
   * Parses uploaded file into text chunks with page & offset metadata
   */
  static async processUploadedFile({
    userId = 1,
    conversationId = null,
    filePath,
    originalFilename,
    mimeType,
    fileSize,
  }) {
    const filename = path.basename(filePath);

    // 1. Text extraction based on file type; PDFs keep one entry per real page.
    //    Pages without a text layer (scans) and image uploads go through OCR.
    let pageTexts = [];
    let ocrPages = [];
    const ext = path.extname(originalFilename).toLowerCase();
    if (mimeType === 'application/pdf' || ext === '.pdf') {
      const buffer = fs.readFileSync(filePath);
      pageTexts = await DocumentService.extractPdfPages(buffer);
      ({ pageTexts, ocrPages } = await ocrService.ocrPdfPages(buffer, pageTexts));
    } else if (IMAGE_MIME.test(mimeType || '') || ocrService.IMAGE_EXTENSIONS.includes(ext)) {
      if (!ocrService.isEnabled()) {
        throw new Error('Image uploads need OCR, which is turned off (OCR_ENABLED=false).');
      }
      const { text } = await ocrService.recognize(fs.readFileSync(filePath));
      pageTexts = [text];
      ocrPages = text ? [1] : [];
    } else {
      // Text / Markdown / CSV / JSON
      pageTexts = [fs.readFileSync(filePath, 'utf-8')];
    }
    const extractedText = pageTexts.join('\n\n');

    if (!extractedText.trim()) {
      throw new Error('Could not extract any readable text from the uploaded document.');
    }

    // 2. Text splitting with LangChain RecursiveCharacterTextSplitter, page by page,
    //    so a chunk never spans two pages and its page number is exact
    const chunkSize = parseInt(process.env.CHUNK_SIZE || '1000', 10);
    const chunkOverlap = parseInt(process.env.CHUNK_OVERLAP || '200', 10);

    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize,
      chunkOverlap,
      separators: ['\n\n', '\n', '. ', ' ', ''],
    });

    const rawChunks = [];
    for (let p = 0; p < pageTexts.length; p++) {
      if (!pageTexts[p].trim()) continue;
      const pieces = await splitter.splitText(pageTexts[p]);
      for (const text of pieces) rawChunks.push({ text, page: p + 1 });
    }

    // 3. Save Document in MySQL
    const docResult = await db.query(
      `INSERT INTO documents (user_id, conversation_id, filename, original_filename, mime_type, file_path, file_size, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'processed')`,
      [userId, conversationId, filename, originalFilename, mimeType, filePath, fileSize]
    );
    const documentId = docResult.insertId;

    try {
      const result = await DocumentService.saveContents({ documentId, filePath, rawChunks, originalFilename, ocrPages });
      // The file is in the database now. Without one, the copy on disk is the only one.
      if (result.fileSaved) fs.rmSync(filePath, { force: true });
      return {
        documentId,
        filename,
        originalFilename,
        chunkCount: rawChunks.length,
        totalLength: extractedText.length,
        pageCount: pageTexts.length,
        ocrPages,
        embeddingModel: result.embeddingModel,
      };
    } catch (err) {
      // Half a document would give half answers, so take it out again
      await db.query('DELETE FROM documents WHERE id = ?', [documentId]).catch(() => {});
      throw err;
    }
  }

  /**
   * Saves the file itself, then its chunks with their vectors
   */
  static async saveContents({ documentId, filePath, rawChunks, originalFilename, ocrPages }) {
    const fileSaved = await fileStore.save(documentId, fs.readFileSync(filePath));

    // 4. Embed every chunk once and store the vectors with the chunks, so a
    //    restart does not have to embed the document again
    const embeddings = EmbeddingService.createEmbeddingModel();
    const embeddingModel = embeddings.modelId || 'unknown';
    const vectors = rawChunks.length ? await embeddings.embedDocuments(rawChunks.map((c) => c.text)) : [];

    // 5. Save Chunks with accurate Page references in MySQL
    const ocrSet = new Set(ocrPages);
    for (let i = 0; i < rawChunks.length; i++) {
      const chunkText = rawChunks[i].text;
      const pageNumber = rawChunks[i].page;

      const meta = {
        documentId,
        document: originalFilename,
        page: pageNumber,
        chunkIndex: i,
        length: chunkText.length,
      };
      if (ocrSet.has(pageNumber)) meta.ocr = true;

      await db.query(
        `INSERT INTO document_chunks (document_id, chunk_index, content, metadata, embedding, embedding_model)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [documentId, i, chunkText, JSON.stringify(meta), JSON.stringify(vectors[i]), embeddingModel]
      );
    }

    return { fileSaved, embeddingModel };
  }

  /**
   * The uploaded file as a Buffer, or null when it is gone. Files uploaded
   * before 1.2.0, or without a database, are on disk.
   */
  static async readFile(doc) {
    const stored = await fileStore.read(doc.id);
    if (stored) return stored;
    return doc.file_path && fs.existsSync(doc.file_path) ? fs.readFileSync(doc.file_path) : null;
  }

  /**
   * One document's row, or null
   */
  static async getDocument(id) {
    const rows = await db.query(
      'SELECT id, user_id, conversation_id, filename, original_filename, mime_type, file_path, file_size, status, created_at FROM documents WHERE id = ? LIMIT 1',
      [id]
    );
    return rows[0] || null;
  }

  /**
   * Retrieves all chunks for a document or conversation
   */
  static async getChunksByDocumentId(documentId) {
    const rows = await db.query(
      'SELECT id, document_id, chunk_index, content, metadata, embedding, embedding_model FROM document_chunks WHERE document_id = ? ORDER BY chunk_index ASC',
      [documentId]
    );

    return rows.map((r) => ({
      ...r,
      metadata: typeof r.metadata === 'string' ? JSON.parse(r.metadata) : r.metadata || {},
      embedding: parseEmbedding(r.embedding),
    }));
  }

  /**
   * Stores a chunk's vector (used to backfill chunks saved before vectors were kept)
   */
  static async saveChunkEmbedding(chunkId, vector, embeddingModel) {
    await db.query('UPDATE document_chunks SET embedding = ?, embedding_model = ? WHERE id = ?', [
      JSON.stringify(vector),
      embeddingModel,
      chunkId,
    ]);
  }

  /**
   * Lists all documents for a user or conversation
   */
  static async listDocuments(userId = 1, conversationId = null) {
    let sql = 'SELECT id, user_id, conversation_id, filename, original_filename, mime_type, file_size, status, created_at FROM documents WHERE user_id = ?';
    const params = [userId];

    if (conversationId) {
      sql += ' AND (conversation_id = ? OR conversation_id IS NULL)';
      params.push(conversationId);
    }
    sql += ' ORDER BY created_at DESC';

    const rows = await db.query(sql, params);
    return rows;
  }

  /**
   * Deletes a document and its stored chunks
   */
  static async deleteDocument(id) {
    const rows = await db.query('SELECT file_path FROM documents WHERE id = ? LIMIT 1', [id]);
    if (rows[0]?.file_path && fs.existsSync(rows[0].file_path)) {
      try {
        fs.unlinkSync(rows[0].file_path);
      } catch (e) {
        // ignore file unlink errors
      }
    }
    const result = await db.query('DELETE FROM documents WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }
}

module.exports = DocumentService;
