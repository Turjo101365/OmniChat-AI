/**
 * A stand-in chat model for end-to-end tests, so the whole app can run in CI
 * with no provider keys. Turned on by E2E_FAKE_MODEL=true, and refused when
 * NODE_ENV is production.
 *
 * For a document question it answers with the first sentence of source [1]
 * and cites it; otherwise it repeats the question. Answers stream word by word.
 */
const { SimpleChatModel } = require('@langchain/core/language_models/chat_models');
const { AIMessageChunk } = require('@langchain/core/messages');
const { ChatGenerationChunk } = require('@langchain/core/outputs');

function textOf(message) {
  return typeof message.content === 'string' ? message.content : JSON.stringify(message.content);
}

class E2EFakeChatModel extends SimpleChatModel {
  _llmType() {
    return 'e2e-fake';
  }

  reply(messages) {
    const all = messages.slice(0, -1).map(textOf).join('\n');
    const context = all.includes('Context:') ? all.slice(all.lastIndexOf('Context:')) : '';
    const source = /(?:^|\n)\[1\] [^\n]*\n([\s\S]*?)(?:\n\n\[2\] |$)/.exec(context);
    const question = textOf(messages[messages.length - 1] || { content: '' });
    if (source) {
      // the sentence of source [1] that shares the most words with the question
      const words = (t) => new Set(t.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
      const asked = words(question);
      const sentences = source[1]
        .replace(/\s+/g, ' ')
        .split(/(?<=[.!?])\s+/)
        .map((x) => x.trim())
        .filter((x) => x.split(' ').length >= 4);
      let best = sentences[0] || source[1].slice(0, 120);
      let bestScore = -1;
      for (const sentence of sentences) {
        const score = [...words(sentence)].filter((w) => asked.has(w)).length;
        if (score > bestScore) {
          best = sentence;
          bestScore = score;
        }
      }
      return `${best.replace(/[.!?]$/, '')} [1].`;
    }
    return `Test reply: ${question.slice(0, 200)}`;
  }

  async _call(messages) {
    return this.reply(messages);
  }

  async *_streamResponseChunks(messages, options, runManager) {
    const words = this.reply(messages).split(/(?<= )/);
    for (const word of words) {
      await new Promise((r) => setTimeout(r, 15));
      const chunk = new ChatGenerationChunk({ text: word, message: new AIMessageChunk({ content: word }) });
      yield chunk;
      await runManager?.handleLLMNewToken(word);
    }
  }
}

function enabled() {
  return process.env.E2E_FAKE_MODEL === 'true' && process.env.NODE_ENV !== 'production';
}

module.exports = { E2EFakeChatModel, enabled };
