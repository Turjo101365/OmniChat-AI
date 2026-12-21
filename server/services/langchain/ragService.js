const { StringOutputParser } = require('@langchain/core/output_parsers');
const retrieverService = require('./retrieverService');
const ModelFactory = require('./modelFactory');
const PromptService = require('./promptService');
const MemoryService = require('./memoryService');
const DocumentService = require('./documentService');
const { verifyAnswer } = require('./verifyService');
const { ownedDocument } = require('../../utils/access');

const NO_CONTEXT = 'No relevant context could be found in the uploaded documents to answer your question.';

class RagService {
  /**
   * Finds the document, retrieves the best chunks and numbers them as sources.
   * Chunks from the same page share one number, so a page is listed once.
   */
  static async prepare({ userId = 1, documentId, conversationId, question, k = 4, mode }) {
    if (!question || !question.trim()) {
      throw new Error('A question is required for RAG document query.');
    }

    // If no documentId was specified, pick the most recent document for the conversation or user
    let targetDocId = documentId;
    if (targetDocId) {
      await ownedDocument(targetDocId, userId);
    } else {
      const docs = await DocumentService.listDocuments(userId, conversationId);
      if (docs.length === 0) {
        const err = new Error('No uploaded documents found. Please upload a PDF or text document first.');
        err.status = 400;
        throw err;
      }
      targetDocId = docs[0].id;
    }

    const relevantChunks = await retrieverService.searchSimilarChunks({
      documentId: targetDocId,
      query: question,
      k,
      mode,
    });

    const sources = [];
    const byPage = new Map();
    for (const chunk of relevantChunks) {
      const key = `${chunk.documentId}_p${chunk.page}`;
      let source = byPage.get(key);
      if (!source) {
        source = {
          n: sources.length + 1,
          document: chunk.document,
          documentId: chunk.documentId,
          page: chunk.page,
          ocr: chunk.ocr,
          retrieval: chunk.retrieval,
          content: chunk.content.trim(),
          snippet: chunk.content.slice(0, 160) + (chunk.content.length > 160 ? '...' : ''),
        };
        byPage.set(key, source);
        sources.push(source);
      } else {
        source.content += `\n...\n${chunk.content.trim()}`;
      }
    }

    const context = sources
      .map((s) => `[${s.n}] ${s.document}, page ${s.page}\n${s.content}`)
      .join('\n\n');

    return {
      documentId: targetDocId,
      sources,
      context,
      retrievalMode: relevantChunks[0]?.retrieval?.mode,
    };
  }

  static async buildChain({ provider, model, conversationId }) {
    const chatModel = ModelFactory.createModel({
      provider,
      model,
      temperature: 0.2, // low temperature for high precision grounding
    });
    const chain = PromptService.getRagPrompt().pipe(chatModel).pipe(new StringOutputParser());
    const history = conversationId ? await MemoryService.getConversationHistory(conversationId, 6) : [];
    return { chain, history };
  }

  static finish({ answer, prepared, provider, model }) {
    const text = (answer || '').trim();
    return {
      answer: text,
      sources: prepared.sources,
      verification: verifyAnswer(text, prepared.sources),
      documentId: prepared.documentId,
      retrievalMode: prepared.retrievalMode,
      provider,
      model,
    };
  }

  /**
   * Executes the complete RAG pipeline and returns the answer, numbered
   * sources and a citation check of the answer.
   */
  static async query({ userId = 1, provider = 'openrouter', model, documentId, conversationId, question, k = 4, mode, callbacks }) {
    const prepared = await RagService.prepare({ userId, documentId, conversationId, question, k, mode });
    if (prepared.sources.length === 0) {
      return { answer: NO_CONTEXT, sources: [], verification: verifyAnswer('', []), documentId: prepared.documentId };
    }
    const { chain, history } = await RagService.buildChain({ provider, model, conversationId });
    const answer = await chain.invoke({ context: prepared.context, question: question.trim(), history }, { callbacks });
    return RagService.finish({ answer, prepared, provider, model });
  }

  /**
   * Same as query(), but tells the caller about the sources before the model
   * starts and passes on each piece of the answer as it arrives.
   */
  static async stream({
    userId = 1,
    provider = 'openrouter',
    model,
    documentId,
    conversationId,
    question,
    k = 4,
    mode,
    onSources = () => {},
    onToken = () => {},
    signal,
    callbacks,
  }) {
    const prepared = await RagService.prepare({ userId, documentId, conversationId, question, k, mode });
    onSources(prepared.sources, prepared);
    if (prepared.sources.length === 0) {
      onToken(NO_CONTEXT);
      return { answer: NO_CONTEXT, sources: [], verification: verifyAnswer('', []), documentId: prepared.documentId };
    }
    const { chain, history } = await RagService.buildChain({ provider, model, conversationId });
    let answer = '';
    const stream = await chain.stream({ context: prepared.context, question: question.trim(), history }, { signal, callbacks });
    for await (const piece of stream) {
      if (!piece) continue;
      answer += piece;
      onToken(piece);
    }
    return RagService.finish({ answer, prepared, provider, model });
  }
}

RagService.NO_CONTEXT = NO_CONTEXT;

module.exports = RagService;
