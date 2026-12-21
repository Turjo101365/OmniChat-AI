const { BaseCallbackHandler } = require('@langchain/core/callbacks/base');

/**
 * A LangChain callback that adds up the tokens a request used. Pass it in a
 * chain's or graph's config ({ callbacks: [tracker] }); every model call inside
 * reports to it. When a provider reports no usage, the tracker estimates it
 * from the text (about four characters per token) and says so.
 */
class UsageTracker extends BaseCallbackHandler {
  constructor() {
    super();
    this.name = 'omnichat_usage_tracker';
    this.awaitHandlers = true;
    this.inputTokens = 0;
    this.outputTokens = 0;
    this.reported = false;
    this.promptChars = 0;
    this.outputChars = 0;
    this.calls = 0;
  }

  handleChatModelStart(llm, messages) {
    for (const batch of messages || []) {
      for (const m of batch || []) {
        this.promptChars += typeof m.content === 'string' ? m.content.length : JSON.stringify(m.content || '').length;
      }
    }
  }

  handleLLMStart(llm, prompts) {
    for (const p of prompts || []) this.promptChars += String(p).length;
  }

  handleLLMEnd(output) {
    this.calls += 1;
    const fromLlm = output?.llmOutput?.tokenUsage || output?.llmOutput?.usage;
    let input = fromLlm?.promptTokens ?? fromLlm?.input_tokens;
    let out = fromLlm?.completionTokens ?? fromLlm?.output_tokens;
    for (const gens of output?.generations || []) {
      for (const g of gens || []) {
        this.outputChars += String(g?.text || '').length;
        const meta = g?.message?.usage_metadata;
        if (meta && input === undefined) {
          input = meta.input_tokens;
          out = meta.output_tokens;
        }
      }
    }
    if (Number.isFinite(input) || Number.isFinite(out)) {
      this.inputTokens += input || 0;
      this.outputTokens += out || 0;
      this.reported = true;
    }
  }

  /** Totals, with an estimate when no provider reported its usage. */
  totals({ inputText = '', outputText = '' } = {}) {
    if (this.reported) {
      return { inputTokens: this.inputTokens, outputTokens: this.outputTokens, estimated: false };
    }
    const promptChars = this.promptChars || String(inputText).length;
    const outputChars = this.outputChars || String(outputText).length;
    return {
      inputTokens: Math.ceil(promptChars / 4),
      outputTokens: Math.ceil(outputChars / 4),
      estimated: true,
    };
  }
}

module.exports = UsageTracker;
