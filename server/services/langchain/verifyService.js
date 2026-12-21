/**
 * Checks a document answer against the chunks it was given, the same way the
 * cited-doc-qa skill's `verify` command does:
 *   - every [n] citation must point at a source that was sent to the model
 *   - every quoted passage must appear word for word in a cited chunk
 *   - every sentence that states something must carry a citation
 * It also measures how many of a sentence's words appear in its cited chunks,
 * which catches a citation that points at the wrong place.
 *
 * This is a lexical check. It cannot prove an answer is true, only that it
 * points at text that exists and shares its wording.
 */
const { tokenize } = require('./hybridSearch');

const NOT_FOUND = 'I could not find the answer to that in the uploaded documents';
const NOT_FOUND_BN = 'প্রদত্ত নথিতে এই প্রশ্নের উত্তর খুঁজে পাইনি';
const CITE_RE = /\[(\d+(?:\s*,\s*\d+)*)\]/g;
const QUOTE_RE = /["\u201c]([^"\u201d]{8,}?)["\u201d]/g;
const MIN_SUPPORT = 0.35;

function squash(s) {
  return String(s || '')
    .normalize('NFKC')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function splitSentences(text) {
  const body = String(text || '').replace(/```[\s\S]*?```/g, ' ');
  const out = [];
  for (let line of body.split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith('#') || /^(\*\*)?sources/i.test(line)) continue;
    line = line.replace(/^([-*+]|\d+[.)])\s+/, '');
    for (const s of line.split(/(?<=[.!?\u0964])\s+(?=[A-Z0-9"\u201c(\[]|[^\x00-\x7f])/)) {
      if (s.trim()) out.push(s.trim());
    }
  }
  return out;
}

function citationsIn(sentence) {
  const ids = [];
  for (const m of sentence.matchAll(CITE_RE)) {
    for (const id of m[1].split(',')) ids.push(parseInt(id.trim(), 10));
  }
  return ids;
}

/**
 * @param {string} answer the model's answer
 * @param {{n:number, content:string}[]} sources numbered chunks the model was given
 * @returns {{status:'verified'|'warnings'|'unchecked', checkedSentences:number,
 *   supportedSentences:number, problems:{type:string, sentence:string, detail?:string}[],
 *   sentences:{text:string, citations:number[], support:number|null, ok:boolean}[], cited:number[]}}
 */
function verifyAnswer(answer, sources) {
  const byId = new Map(sources.map((s) => [s.n, s.content || '']));
  const problems = [];
  const sentences = [];
  const cited = new Set();

  for (const sentence of splitSentences(answer)) {
    const ids = citationsIn(sentence);
    const notFound = sentence.toLowerCase().includes(NOT_FOUND.toLowerCase()) || sentence.includes(NOT_FOUND_BN);
    const issues = [];

    for (const id of ids) {
      if (!byId.has(id)) issues.push({ type: 'unknown_citation', detail: `[${id}]` });
      else cited.add(id);
    }
    const pool = ids.filter((id) => byId.has(id)).map((id) => byId.get(id));

    const bare = sentence.replace(/\[[^\]]*\]/g, '');
    const words = tokenize(bare, { keepStopwords: true });
    const framing = /:\s*$/.test(sentence) && !/\d/.test(sentence);
    const isClaim = !notFound && words.length >= 6 && !framing;

    if (isClaim && ids.length === 0) issues.push({ type: 'uncited' });

    for (const m of sentence.matchAll(QUOTE_RE)) {
      const quote = m[1];
      if (!pool.length) issues.push({ type: 'quote_without_citation', detail: quote.slice(0, 100) });
      else if (!pool.some((p) => squash(p).includes(squash(quote)))) {
        issues.push({ type: 'quote_not_found', detail: quote.slice(0, 100) });
      }
    }

    let support = null;
    if (isClaim && pool.length) {
      const content = [...new Set(tokenize(bare))];
      const chunkTokens = new Set(tokenize(pool.join(' ')));
      support = content.length ? content.filter((t) => chunkTokens.has(t)).length / content.length : 1;
      support = Number(support.toFixed(2));
      if (support < MIN_SUPPORT) issues.push({ type: 'weak_support', detail: `${Math.round(support * 100)}% of words found` });
    }

    for (const issue of issues) problems.push({ ...issue, sentence: sentence.slice(0, 200) });
    if (isClaim || ids.length) {
      sentences.push({ text: sentence, citations: ids, support, ok: issues.length === 0 });
    }
  }

  const supported = sentences.filter((s) => s.ok).length;
  let status = 'verified';
  if (problems.length) status = 'warnings';
  else if (sentences.length === 0) status = 'unchecked';

  return {
    status,
    checkedSentences: sentences.length,
    supportedSentences: supported,
    problems,
    sentences,
    cited: [...cited].sort((a, b) => a - b),
  };
}

module.exports = { verifyAnswer, splitSentences, citationsIn, squash, NOT_FOUND };
