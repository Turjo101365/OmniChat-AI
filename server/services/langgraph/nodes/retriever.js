const retrieverService = require('../../langchain/retrieverService');
const DocumentService = require('../../langchain/documentService');

/** Retrieves document chunks from vector store when task is RAG. */
async function retriever(state) {
  let sources = [];
  let contextText = '';

  try {
    let targetDocId = state.documentId;
    if (!targetDocId) {
      const docs = await DocumentService.listDocuments(state.userId || 0, state.conversationId);
      if (docs.length > 0) {
        targetDocId = docs[0].id;
      }
    }

    if (targetDocId) {
      const chunks = await retrieverService.searchSimilarChunks({
        documentId: targetDocId,
        query: state.input,
        k: 4,
      });

      if (chunks.length > 0) {
        contextText = chunks
          .map((c) => `--- SOURCE: ${c.document} (Page ${c.page}) ---\n${c.content.trim()}`)
          .join('\n\n');

        const seen = new Set();
        for (const c of chunks) {
          const key = `${c.document}_p${c.page}`;
          if (!seen.has(key)) {
            seen.add(key);
            sources.push({
              document: c.document,
              page: c.page,
              snippet: c.content.slice(0, 160) + (c.content.length > 160 ? '...' : ''),
            });
          }
        }
      }
    }
  } catch (err) {
    console.warn('LangGraph retriever warning:', err.message);
  }

  return {
    context: contextText,
    sources,
    steps: [{ node: 'retriever', chunksFound: sources.length, timestamp: Date.now() }],
  };
}

module.exports = retriever;
