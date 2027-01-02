/**
 * Keeps uploaded files in MySQL, next to their chunks, so they outlive a restart
 * on hosts that wipe the disk (Render's free plan). A file is stored in parts of
 * 1 MB, which stays under the packet and row limits of hosted databases.
 */
const db = require('../../config/database');

const PART_SIZE = 1024 * 1024;

/** Stores the file. False when there is no database, so the copy on disk has to stay. */
async function save(documentId, buffer) {
  for (let part = 0; part * PART_SIZE < buffer.length; part++) {
    const data = buffer.subarray(part * PART_SIZE, (part + 1) * PART_SIZE);
    const result = await db.query('INSERT INTO document_files (document_id, part, data) VALUES (?, ?, ?)', [documentId, part, data]);
    if (!result.affectedRows) return false;
  }
  return buffer.length > 0;
}

/** The whole file as a Buffer, or null when the database does not have it */
async function read(documentId) {
  const parts = [];
  for (;;) {
    const rows = await db.query('SELECT data FROM document_files WHERE document_id = ? AND part = ?', [documentId, parts.length]);
    if (!rows.length) break;
    parts.push(rows[0].data);
    if (rows[0].data.length < PART_SIZE) break;
  }
  return parts.length ? Buffer.concat(parts) : null;
}

module.exports = { save, read, PART_SIZE };
