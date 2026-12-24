const { Annotation } = require('@langchain/langgraph');

/** What the nodes of the agent graph read and write. */
const AgentState = Annotation.Root({
  // The graph remembers its state between turns, but every turn brings the whole conversation from
  // the database, so the messages are replaced and the steps start again.
  messages: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => [],
  }),
  input: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => '',
  }),
  task: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => 'chat',
  }),
  documentId: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => null,
  }),
  conversationId: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => null,
  }),
  userId: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => null,
  }),
  provider: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => 'openrouter',
  }),
  model: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => '',
  }),
  customSystemPrompt: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => '',
  }),
  context: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => '',
  }),
  sources: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => [],
  }),
  response: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => '',
  }),
  steps: Annotation({
    reducer: (x, y) => (y === null ? [] : x.concat(y)),
    default: () => [],
  }),
  tokenUsage: Annotation({
    reducer: (x, y) => y ?? x,
    default: () => null,
  }),
});

module.exports = AgentState;
