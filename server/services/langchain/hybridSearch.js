/**
 * Hybrid retrieval: BM25 keyword scores fused with vector similarity using
 * Reciprocal Rank Fusion (RRF). Keyword search catches exact terms (clause
 * numbers, names, figures); vector search catches paraphrases. Fusing ranks
 * instead of raw scores means neither scale has to be calibrated.
 */

// Letters and digits in any script, so Bangla and other non-Latin text is
// tokenized too (\w only matches ASCII).
const TOKEN_RE = /[\p{L}\p{M}\p{N}]+/gu;

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'do', 'does', 'for', 'from', 'how', 'i', 'if', 'in',
  'is', 'it', 'its', 'me', 'my', 'of', 'on', 'or', 'our', 'so', 'than', 'that', 'the', 'their', 'then',
  'there', 'these', 'this', 'to', 'us', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'who',
  'why', 'will', 'with', 'you', 'your',
]);

function tokenize(text, { keepStopwords = false } = {}) {
  const tokens = (text || '').toLowerCase().normalize('NFC').match(TOKEN_RE) || [];
  return keepStopwords ? tokens : tokens.filter((t) => !STOPWORDS.has(t));
}

class Bm25Index {
  constructor(texts, { k1 = 1.5, b = 0.75 } = {}) {
    this.k1 = k1;
    this.b = b;
    this.docs = texts.map((t) => {
      const tf = new Map();
      const tokens = tokenize(t);
      for (const tok of tokens) tf.set(tok, (tf.get(tok) || 0) + 1);
      return { tf, length: tokens.length };
    });
    this.n = this.docs.length;
    this.avgLength = this.n ? this.docs.reduce((s, d) => s + d.length, 0) / this.n : 0;
    this.df = new Map();
    for (const d of this.docs) {
      for (const tok of d.tf.keys()) this.df.set(tok, (this.df.get(tok) || 0) + 1);
    }
  }

  idf(token) {
    const df = this.df.get(token) || 0;
    // BM25+ style idf that never goes negative
    return Math.log(1 + (this.n - df + 0.5) / (df + 0.5));
  }

  /** Returns one score per document, in document order. */
  scores(query) {
    const terms = [...new Set(tokenize(query))];
    return this.docs.map((d) => {
      let score = 0;
      for (const term of terms) {
        const f = d.tf.get(term);
        if (!f) continue;
        const norm = 1 - this.b + this.b * (d.length / (this.avgLength || 1));
        score += this.idf(term) * ((f * (this.k1 + 1)) / (f + this.k1 * norm));
      }
      return score;
    });
  }
}

function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

/** Ranks (0 = best) for the items whose score passes `keep`, others get null. */
function ranksOf(scores, keep = () => true) {
  const order = scores
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => keep(s))
    .sort((x, y) => y.s - x.s || x.i - y.i);
  const ranks = new Array(scores.length).fill(null);
  order.forEach(({ i }, r) => {
    ranks[i] = r;
  });
  return ranks;
}

const MODES = ['hybrid', 'vector', 'keyword'];

function normalizeMode(mode) {
  const m = String(mode || process.env.RETRIEVAL_MODE || 'hybrid').toLowerCase().trim();
  return MODES.includes(m) ? m : 'hybrid';
}

/**
 * Picks the top k chunks.
 * @param {object} args
 * @param {string[]} args.texts chunk texts
 * @param {number[][]} args.vectors chunk embeddings (same order as texts)
 * @param {number[]} args.queryVector embedding of the question
 * @param {string} args.query the question
 * @param {Bm25Index} [args.bm25] a prebuilt index for texts
 * @returns {{index:number, score:number, keywordScore:number, vectorScore:number, keywordRank:number|null, vectorRank:number|null}[]}
 */
function rank({ texts, vectors, queryVector, query, k = 4, mode, bm25, rrfK = 60 }) {
  const m = normalizeMode(mode);
  const index = bm25 || new Bm25Index(texts);
  const keywordScores = index.scores(query);
  const vectorScores = vectors.map((v) => (queryVector ? cosine(queryVector, v) : 0));

  const keywordRanks = ranksOf(keywordScores, (s) => s > 0);
  const vectorRanks = ranksOf(vectorScores);

  const fused = texts.map((_, i) => {
    let score = 0;
    if (m !== 'vector' && keywordRanks[i] !== null) score += 1 / (rrfK + keywordRanks[i] + 1);
    if (m !== 'keyword' && vectorRanks[i] !== null) score += 1 / (rrfK + vectorRanks[i] + 1);
    return {
      index: i,
      score,
      keywordScore: keywordScores[i],
      vectorScore: vectorScores[i],
      keywordRank: keywordRanks[i],
      vectorRank: vectorRanks[i],
    };
  });

  return fused
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score || x.index - y.index)
    .slice(0, k);
}

module.exports = { tokenize, Bm25Index, cosine, rank, normalizeMode, MODES };
