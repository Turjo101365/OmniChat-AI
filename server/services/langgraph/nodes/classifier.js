const DOCUMENT_HINTS = ['document', 'uploaded file', 'according to the pdf'];
const SUMMARY_STARTS = ['summarize', 'summary of'];
const REASONING_HINTS = ['step by step', 'explain how', 'analyze', 'solve this'];

/** The task a question asks for, when the user has not chosen one. */
function inferTask(input, documentId) {
  const query = (input || '').toLowerCase();
  const mentions = (hint) => query.includes(hint);

  if (documentId || DOCUMENT_HINTS.some(mentions)) return 'rag';
  if (SUMMARY_STARTS.some((start) => query.startsWith(start)) || mentions('give me a summary')) return 'summary';
  if (REASONING_HINTS.some(mentions)) return 'reasoning';
  return 'chat';
}

/** Analyzes the intent and determines the task. */
async function classifier(state) {
  const task = !state.task || state.task === 'chat' ? inferTask(state.input, state.documentId) : state.task;
  return {
    task,
    steps: [{ node: 'classifier', task, timestamp: Date.now() }],
  };
}

module.exports = classifier;
module.exports.inferTask = inferTask;
