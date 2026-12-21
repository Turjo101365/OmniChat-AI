/**
 * Optical character recognition for scanned PDFs and images.
 *
 * Uses tesseract.js (Apache-2.0) with language data bundled from npm
 * (@tesseract.js-data/*), so OCR works offline and needs no API key.
 * Scanned PDF pages are rendered to PNG with pdf-parse's getScreenshot().
 *
 * Environment:
 *   OCR_ENABLED   true (default) | false
 *   OCR_LANGS     tesseract language codes joined by "+", default "eng".
 *                 "eng+ben" adds Bangla.
 *   OCR_MIN_CHARS a PDF page with fewer extracted characters than this is OCRed (default 25)
 *   OCR_MAX_PAGES most pages OCRed per upload (default 30)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const LANG_PACKAGES = {
  eng: '@tesseract.js-data/eng',
  ben: '@tesseract.js-data/ben',
};

function isEnabled() {
  return String(process.env.OCR_ENABLED || 'true').toLowerCase() !== 'false';
}

function settings() {
  const langs = String(process.env.OCR_LANGS || 'eng')
    .split('+')
    .map((l) => l.trim().toLowerCase())
    .filter((l) => LANG_PACKAGES[l]);
  return {
    langs: langs.length ? langs : ['eng'],
    minChars: parseInt(process.env.OCR_MIN_CHARS || '25', 10),
    maxPages: parseInt(process.env.OCR_MAX_PAGES || '30', 10),
  };
}

/**
 * tesseract.js reads every language from one folder, but each npm data package
 * has its own. Copy the gzipped files we need into one folder under the temp dir.
 */
function prepareLangDir(langs) {
  const dir = path.join(os.tmpdir(), 'omnichat-ocr-data');
  fs.mkdirSync(dir, { recursive: true });
  for (const lang of langs) {
    const pkg = require(LANG_PACKAGES[lang]);
    const file = `${lang}.traineddata${pkg.gzip ? '.gz' : ''}`;
    const target = path.join(dir, file);
    if (!fs.existsSync(target)) fs.copyFileSync(path.join(pkg.langPath, file), target);
  }
  return dir;
}

let workerPromise = null;
let workerLangs = '';
// One recognition at a time per worker; tesseract workers are not reentrant.
let queue = Promise.resolve();

async function getWorker() {
  const { langs } = settings();
  const key = langs.join('+');
  if (workerPromise && workerLangs === key) return workerPromise;
  if (workerPromise) await terminate();
  const { createWorker } = require('tesseract.js');
  const langPath = prepareLangDir(langs);
  workerLangs = key;
  workerPromise = createWorker(key, 1, {
    langPath,
    gzip: true,
    cachePath: path.join(os.tmpdir(), 'omnichat-ocr-cache'),
  }).catch((err) => {
    workerPromise = null;
    throw err;
  });
  return workerPromise;
}

/** Recognizes text in one image (Buffer, Uint8Array or file path). */
async function recognize(image) {
  const run = queue.then(async () => {
    const worker = await getWorker();
    const input = image instanceof Uint8Array && !Buffer.isBuffer(image) ? Buffer.from(image) : image;
    const { data } = await worker.recognize(input);
    return { text: (data.text || '').trim(), confidence: data.confidence };
  });
  queue = run.catch(() => {});
  return run;
}

/**
 * Fills in text for PDF pages that have little or none (scanned pages).
 * @param {Buffer} buffer the PDF
 * @param {string[]} pageTexts text per page from the text layer
 * @returns {Promise<{pageTexts: string[], ocrPages: number[]}>}
 */
async function ocrPdfPages(buffer, pageTexts) {
  if (!isEnabled()) return { pageTexts, ocrPages: [] };
  const { minChars, maxPages } = settings();
  const needed = [];
  pageTexts.forEach((t, i) => {
    if ((t || '').replace(/\s+/g, '').length < minChars) needed.push(i + 1);
  });
  if (needed.length === 0) return { pageTexts, ocrPages: [] };

  const pages = needed.slice(0, maxPages);
  const { PDFParse } = require('pdf-parse');
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  const out = pageTexts.slice();
  const ocrPages = [];
  try {
    const shots = await parser.getScreenshot({ partial: pages, scale: 2, imageBuffer: true, imageDataUrl: false });
    for (const shot of shots.pages || []) {
      const { text } = await recognize(shot.data);
      if (text.replace(/\s+/g, '').length > (out[shot.pageNumber - 1] || '').replace(/\s+/g, '').length) {
        out[shot.pageNumber - 1] = text;
        ocrPages.push(shot.pageNumber);
      }
    }
  } finally {
    await parser.destroy();
  }
  return { pageTexts: out, ocrPages: ocrPages.sort((a, b) => a - b) };
}

async function terminate() {
  const pending = workerPromise;
  workerPromise = null;
  workerLangs = '';
  if (pending) {
    try {
      await (await pending).terminate();
    } catch (e) {
      // already gone
    }
  }
}

const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.bmp'];

module.exports = { isEnabled, settings, recognize, ocrPdfPages, terminate, IMAGE_EXTENSIONS };
