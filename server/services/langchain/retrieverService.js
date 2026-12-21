const EmbeddingService = require('./embeddingService');
const DocumentService = require('./documentService');
const { Bm25Index, rank, normalizeMode } = require('./hybridSearch');

/**
 * Finds the chunks of a document that best answer a question.
 *
 * Vectors are stored with the chunks in the database, so after a restart the
 * index is rebuilt from what is saved instead of embedding every chunk again.
 * Chunks saved by an older version (no vector, or a vector from another
 * embedding model) are embedded once and the vector is written back.
 */
class RetrieverService {
  constructor() {
    this.cache = new Map();
    this.stats = { embedded: 0, reused: 0 };
  }

  async getIndexForDocument(documentId) {
    const cacheKey = `doc_${documentId}`;
    const embeddings = EmbeddingService.createEmbeddingModel();
    const modelId = embeddings.modelId || 'unknown';
    const cached = this.cache.get(cacheKey);
    if (cached && cached.modelId === modelId) return cached;

    const chunks = await DocumentService.getChunksByDocumentId(documentId);
    if (!chunks || chunks.length === 0) {
      throw new Error(`No document chunks found in database for Document ID ${documentId}.`);
    }

    const stale = chunks.filter((c) => !c.embedding || c.embedding_model !== modelId);
    if (stale.length > 0) {
      const fresh = await embeddings.embedDocuments(stale.map((c) => c.content));
      for (let i = 0; i < stale.length; i++) {
        stale[i].embedding = fresh[i];
        stale[i].embedding_model = modelId;
        try {
          await DocumentService.saveChunkEmbedding(stale[i].id, fresh[i], modelId);
        } catch (e) {
          // a read-only database still answers, it just embeds again next time
        }
      }
    }
    this.stats.embedded += stale.length;
    this.stats.reused += chunks.length - stale.length;

    const index = {
      modelId,
      embeddings,
      chunks,
      vectors: chunks.map((c) => c.embedding),
      bm25: new Bm25Index(chunks.map((c) => c.content)),
    };
    this.cache.set(cacheKey, index);
    return index;
  }

  /**
   * @param {object} args
   * @param {number} args.documentId
   * @param {string} args.query
   * @param {number} [args.k=4]
   * @param {'hybrid'|'vector'|'keyword'} [args.mode] defaults to RETRIEVAL_MODE or hybrid
   */
  async searchSimilarChunks({ documentId, query, k = 4, mode }) {
    const index = await this.getIndexForDocument(documentId);
    return this.rankIndex({ index, query, k, mode });
  }

  /**
   * Searches several documents as one pool, so their chunks compete on equal
   * terms (one BM25 index and one vector ranking over all of them).
   * @param {object} args
   * @param {number[]} args.documentIds
   * @param {string} args.query
   * @param {number} [args.k=6]
   * @param {'hybrid'|'vector'|'keyword'} [args.mode]
   */
  async searchAcrossDocuments({ documentIds, query, k = 6, mode }) {
    const ids = [...new Set((documentIds || []).filter(Boolean))];
    if (ids.length === 1) return this.searchSimilarChunks({ documentId: ids[0], query, k, mode });
    const indexes = [];
    for (const id of ids) {
      try {
        indexes.push(await this.getIndexForDocument(id));
      } catch (e) {
        // a document with no readable chunks is skipped, the rest still answer
      }
    }
    if (indexes.length === 0) return [];
    const chunks = indexes.flatMap((ix) => ix.chunks);
    const pooled = {
      embeddings: indexes[0].embeddings,
      chunks,
      vectors: indexes.flatMap((ix) => ix.vectors),
      bm25: new Bm25Index(chunks.map((c) => c.content)),
    };
    return this.rankIndex({ index: pooled, query, k, mode });
  }

  async rankIndex({ index, query, k, mode }) {
    const retrievalMode = normalizeMode(mode);
    const queryVector = retrievalMode === 'keyword' ? null : await index.embeddings.embedQuery(query);

    const ranked = rank({
      texts: index.chunks.map((c) => c.content),
      vectors: index.vectors,
      queryVector,
      query,
      k,
      mode: retrievalMode,
      bm25: index.bm25,
    });

    return ranked.map((r, idx) => {
      const chunk = index.chunks[r.index];
      const metadata = chunk.metadata || {};
      return {
        index: idx,
        chunkId: chunk.id,
        chunkIndex: chunk.chunk_index,
        content: chunk.content,
        metadata,
        document: metadata.document || 'Document',
        documentId: chunk.document_id,
        page: metadata.page || 1,
        ocr: Boolean(metadata.ocr),
        retrieval: {
          mode: retrievalMode,
          score: Number(r.score.toFixed(6)),
          keywordScore: Number(r.keywordScore.toFixed(4)),
          vectorScore: Number(r.vectorScore.toFixed(4)),
          keywordRank: r.keywordRank,
          vectorRank: r.vectorRank,
        },
      };
    });
  }

  clearCache(documentId) {
    this.cache.delete(`doc_${documentId}`);
  }

  clearAll() {
    this.cache.clear();
  }
}

module.exports = new RetrieverService();
