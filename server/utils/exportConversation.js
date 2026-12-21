/**
 * Turns a conversation and its messages into a portable export:
 * Markdown for people, JSON for tools. Document answers keep their numbered
 * sources (file and page) and the result of their citation check.
 */

const ROLE_LABEL = { user: 'You', assistant: 'OmniChat AI', system: 'System' };

function sourceLine(s) {
  const where = s.page ? `, page ${s.page}` : '';
  const ocr = s.ocr ? ' (read with OCR)' : '';
  return `${s.n ? `[${s.n}] ` : '- '}${s.document || 'Document'}${where}${ocr}`;
}

function iso(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
}

function toJson(conversation, messages) {
  return {
    format: 'omnichat-conversation',
    version: 1,
    exportedAt: new Date().toISOString(),
    conversation: {
      id: conversation.id,
      title: conversation.title,
      provider: conversation.provider,
      model: conversation.model,
      createdAt: iso(conversation.created_at),
      updatedAt: iso(conversation.updated_at),
    },
    messages: messages.map((m) => {
      const meta = m.token_usage || {};
      return {
        id: m.id,
        role: m.role,
        content: m.content,
        provider: m.provider,
        model: m.model,
        createdAt: iso(m.created_at),
        sources: Array.isArray(meta.sources)
          ? meta.sources.map(({ n, document, documentId, page, ocr, snippet }) => ({ n, document, documentId, page, ocr: Boolean(ocr), snippet }))
          : [],
        citationCheck: meta.verification ? meta.verification.status : null,
        tokens: meta.totalTokens || meta.total_tokens || null,
      };
    }),
  };
}

function toMarkdown(conversation, messages) {
  const data = toJson(conversation, messages);
  const out = [`# ${data.conversation.title || 'Conversation'}`, ''];
  const meta = [];
  if (data.conversation.model) meta.push(`Model: ${data.conversation.model}`);
  if (data.conversation.createdAt) meta.push(`Started: ${data.conversation.createdAt.slice(0, 10)}`);
  meta.push(`Exported: ${data.exportedAt.slice(0, 10)}`);
  out.push(`_${meta.join(' · ')}_`, '');
  for (const m of data.messages) {
    out.push(`## ${ROLE_LABEL[m.role] || m.role}`, '', (m.content || '').trim(), '');
    if (m.sources.length > 0) {
      out.push('**Sources**', '');
      for (const s of m.sources) out.push(`- ${sourceLine(s)}`);
      out.push('');
    }
    if (m.citationCheck) out.push(`_Citation check: ${m.citationCheck}_`, '');
  }
  out.push('---', '', '_Exported from OmniChat AI_', '');
  return out.join('\n');
}

function safeFilename(title, ext) {
  const base = (title || 'conversation')
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60)
    .toLowerCase();
  return `${base || 'conversation'}.${ext}`;
}

module.exports = { toJson, toMarkdown, safeFilename };
