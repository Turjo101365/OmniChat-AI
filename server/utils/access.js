/**
 * Ownership checks: a signed-in user (or guest) only ever sees their own
 * conversations and documents. Someone else's item answers 404, the same as an
 * item that does not exist, so ids cannot be probed.
 */
const Conversation = require('../models/Conversation');

function notFound(what) {
  const err = new Error(`${what} not found.`);
  err.status = 404;
  return err;
}

function sameUser(row, userId) {
  return row && Number(row.user_id) === Number(userId);
}

async function ownedConversation(id, userId) {
  const conv = id ? await Conversation.findById(id) : null;
  if (!sameUser(conv, userId)) throw notFound('Conversation');
  return conv;
}

async function ownedDocument(id, userId) {
  // required here to avoid a load-order cycle with the document service
  const DocumentService = require('../services/langchain/documentService');
  const doc = id ? await DocumentService.getDocument(id) : null;
  if (!sameUser(doc, userId)) throw notFound('Document');
  return doc;
}

module.exports = { ownedConversation, ownedDocument, notFound, sameUser };
