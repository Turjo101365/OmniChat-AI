const { HumanMessage, SystemMessage } = require('@langchain/core/messages');
const ModelFactory = require('../../langchain/modelFactory');

/** The instructions for the model, depending on the task. */
function systemPrompt(state) {
  if (state.task === 'rag' && state.context) {
    return (
      'You are an expert AI researcher. Answer the question using ONLY the provided document context below.\n' +
      'Cite sources clearly. If the answer cannot be found in the context, politely state that.\n\n' +
      `DOCUMENT CONTEXT:\n${state.context}`
    );
  }
  if (state.task === 'reasoning') {
    return (
      'You are an analytical AI reasoning engine. Provide a structured, step-by-step breakdown of your thinking ' +
      'before presenting your final comprehensive answer.'
    );
  }
  if (state.task === 'summary') {
    return 'You are an executive summarizer. Synthesize the core ideas into concise bullet points followed by actionable takeaways.';
  }
  return state.customSystemPrompt || 'You are an advanced, helpful AI assistant.';
}

/** Asks the model, with the conversation so far. */
async function generator(state) {
  const provider = state.provider || 'openrouter';
  const model = state.model || '';

  const chatModel = ModelFactory.createModel({
    provider,
    model,
    streaming: false,
  });

  const messagesToSend = [
    new SystemMessage(systemPrompt(state)),
    ...state.messages,
    new HumanMessage(state.input),
  ];

  const responseObj = await chatModel.invoke(messagesToSend);
  const textContent =
    typeof responseObj.content === 'string'
      ? responseObj.content
      : JSON.stringify(responseObj.content);

  return {
    response: textContent.trim(),
    tokenUsage: responseObj.response_metadata?.tokenUsage || null,
    steps: [{ node: 'generator', provider, model, timestamp: Date.now() }],
  };
}

module.exports = generator;
module.exports.systemPrompt = systemPrompt;
