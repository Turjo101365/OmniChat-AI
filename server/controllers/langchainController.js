const LangChainService = require('../services/langchain/langchainService');
const DocumentService = require('../services/langchain/documentService');
const RagService = require('../services/langchain/ragService');
const retrieverService = require('../services/langchain/retrieverService');
const fs = require('fs');
const { ownedDocument, ownedConversation } = require('../utils/access');

class LangChainController {
  /**
   * Synchronous LangChain chat
   */
  static async chat(req, res, next) {
    try {
      const {
        provider = 'openrouter',
        model,
        conversationId,
        message,
        task = 'chat',
        documentId,
        customSystemPrompt,
      } = req.body;
      const userId = req.user?.id || 1;

      if (!message || typeof message !== 'string') {
        return res.status(400).json({
          success: false,
          error: 'Message is required and must be a string.',
        });
      }

      const result = await LangChainService.processChat({
        userId,
        conversationId: conversationId ? parseInt(conversationId, 10) : null,
        provider,
        model,
        message,
        task,
        documentId: documentId ? parseInt(documentId, 10) : null,
        documentIds: req.body.documentIds,
        scope: req.body.scope,
        customSystemPrompt,
        retrievalMode: req.body.mode,
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Server-Sent Events (SSE) Streaming LangChain chat
   */
  static async stream(req, res, next) {
    try {
      const {
        provider = 'openrouter',
        model,
        conversationId,
        message,
        customSystemPrompt,
      } = req.body;
      const userId = req.user?.id || 1;

      if (!message) {
        return res.status(400).json({ success: false, error: 'Message is required.' });
      }

      // Configure SSE response headers
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const result = await LangChainService.streamChat({
        userId,
        conversationId: conversationId ? parseInt(conversationId, 10) : null,
        provider,
        model,
        message,
        customSystemPrompt,
        onToken: (token) => {
          res.write(`data: ${JSON.stringify({ token })}\n\n`);
        },
      });

      // Send end of stream event
      res.write(`data: ${JSON.stringify({ done: true, data: result })}\n\n`);
      res.end();
    } catch (error) {
      if (!res.headersSent) {
        next(error);
      } else {
        res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
        res.end();
      }
    }
  }

  /**
   * Multipart document upload handler
   */
  static async uploadDocument(req, res, next) {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: 'No document file uploaded. Please upload a PDF, image, TXT, MD, JSON or CSV file.',
        });
      }

      const userId = req.user?.id || 1;
      const conversationId = req.body.conversationId ? parseInt(req.body.conversationId, 10) : null;
      if (conversationId) await ownedConversation(conversationId, userId);

      const processed = await DocumentService.processUploadedFile({
        userId,
        conversationId,
        filePath: req.file.path,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
      });

      res.status(201).json({
        success: true,
        message: 'Document successfully processed and indexed for RAG vector search.',
        data: processed,
      });
    } catch (error) {
      if (req.file) fs.rm(req.file.path, { force: true }, () => {});
      next(error);
    }
  }

  /**
   * List uploaded documents
   */
  static async listDocuments(req, res, next) {
    try {
      const userId = req.user?.id || 1;
      const conversationId = req.query.conversationId ? parseInt(req.query.conversationId, 10) : null;
      const docs = await DocumentService.listDocuments(userId, conversationId);

      res.status(200).json({
        success: true,
        data: docs,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete uploaded document
   */
  static async deleteDocument(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      await ownedDocument(id, req.user.id);
      await DocumentService.deleteDocument(id);
      retrieverService.clearCache(id);

      res.status(200).json({
        success: true,
        message: 'Document and its vector chunks deleted successfully.',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Server-Sent Events stream of a document answer. Events, one JSON object per
   * `data:` line:
   *   { type: 'sources', sources, conversationId, userMessage }  before the model starts
   *   { type: 'token', token }                                    each piece of the answer
   *   { type: 'done', data }                                      saved messages and the citation check
   *   { type: 'error', error }
   */
  static async streamRag(req, res, next) {
    const { provider = 'openrouter', model, conversationId, message, documentId, mode } = req.body;
    const userId = req.user?.id || 1;
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, error: 'Message is required.' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const send = (payload) => res.write(`data: ${JSON.stringify(payload)}\n\n`);
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const result = await LangChainService.streamRag({
        userId,
        conversationId: conversationId ? parseInt(conversationId, 10) : null,
        provider,
        model,
        message,
        documentId: documentId ? parseInt(documentId, 10) : null,
        documentIds: req.body.documentIds,
        scope: req.body.scope,
        retrievalMode: mode,
        signal: controller.signal,
        onSources: (sources, meta) => send({ type: 'sources', sources, ...meta }),
        onToken: (token) => send({ type: 'token', token }),
      });
      send({ type: 'done', data: result });
    } catch (error) {
      if (!controller.signal.aborted) send({ type: 'error', error: error.message });
    } finally {
      res.end();
    }
  }

  /**
   * Sends the uploaded file itself, so the app can open a PDF at a cited page
   */
  static async getDocumentFile(req, res, next) {
    try {
      const id = parseInt(req.params.id, 10);
      const doc = await ownedDocument(id, req.user.id);
      const file = await DocumentService.readFile(doc);
      if (!file) {
        return res.status(404).json({
          success: false,
          error: 'The original file is no longer on the server. Upload it again to open it.',
        });
      }
      res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `inline; filename*=UTF-8''${encodeURIComponent(doc.original_filename || doc.filename)}`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(file);
    } catch (error) {
      next(error);
    }
  }

  /**
   * RAG Query endpoint with source citations
   */
  static async queryRag(req, res, next) {
    try {
      const {
        provider = 'openrouter',
        model,
        documentId,
        conversationId,
        question,
        mode,
      } = req.body;

      if (!question) {
        return res.status(400).json({
          success: false,
          error: 'Question is required for RAG query.',
        });
      }

      const ragResult = await RagService.query({
        userId: req.user?.id || 1,
        provider,
        model,
        documentId: documentId ? parseInt(documentId, 10) : null,
        documentIds: req.body.documentIds,
        scope: req.body.scope,
        conversationId: conversationId ? parseInt(conversationId, 10) : null,
        question,
        mode,
      });

      res.status(200).json({
        success: true,
        data: ragResult,
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = LangChainController;
