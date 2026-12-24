/**
 * OpenAPI 3.1 description of the OmniChat AI API, served at /api/openapi.json
 * and shown at /api/docs. tests/openapi.test.js fails if a route is added to
 * Express without being described here, or described here without a route.
 */

const bearer = [{ bearerAuth: [] }];

const ok = (description, schema) => ({
  description,
  content: { 'application/json': { schema: schema || { $ref: '#/components/schemas/Envelope' } } },
});

const errors = {
  400: { $ref: '#/components/responses/BadRequest' },
  401: { $ref: '#/components/responses/Unauthorized' },
  404: { $ref: '#/components/responses/NotFound' },
};

const idParam = (name, description) => ({
  name,
  in: 'path',
  required: true,
  description,
  schema: { type: 'integer', minimum: 1 },
});

const jsonBody = (schemaRef, example) => ({
  required: true,
  content: { 'application/json': { schema: { $ref: schemaRef }, ...(example ? { example } : {}) } },
});

const op = (tag, summary, extra = {}) => ({
  tags: [tag],
  summary,
  security: bearer,
  responses: { 200: ok('Success'), ...errors },
  ...extra,
});

const spec = {
  openapi: '3.1.0',
  info: {
    title: 'OmniChat AI API',
    version: '1.2.0',
    summary: 'Multi-provider chat with document answers that cite only your files.',
    description:
      'Every route under /api. Sign in with `POST /api/auth/guest` (or register/login), then send ' +
      '`Authorization: Bearer <token>`. Responses are `{ success, data }` or `{ success: false, error }`.',
    license: { name: 'MIT', identifier: 'MIT' },
  },
  servers: [{ url: '/', description: 'This server' }],
  tags: [
    { name: 'Health' },
    { name: 'Auth', description: 'Guest sessions, accounts and tokens' },
    { name: 'Chat', description: 'Direct chat through the provider gateway' },
    { name: 'Conversations', description: 'History, search and export' },
    { name: 'Providers', description: 'Providers and their models' },
    { name: 'Documents', description: 'Upload, list, open and delete documents' },
    { name: 'Document answers', description: 'Grounded answers with numbered sources and a citation check' },
    { name: 'LangChain', description: 'LangChain chat with memory and streaming' },
    { name: 'LangGraph', description: 'Four-node agent graph' },
    { name: 'LangSmith', description: 'Optional tracing' },
    { name: 'Usage', description: 'Tokens and cost' },
  ],
  paths: {
    '/api/health': {
      get: { tags: ['Health'], summary: 'Health, database, providers, retrieval mode and OCR status', responses: { 200: ok('Status', { type: 'object' }) } },
    },

    '/api/auth/guest': {
      post: { tags: ['Auth'], summary: 'Start a private guest session', responses: { 201: ok('Token and user') } },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Create an account (a signed-in guest keeps its chats and documents)',
        requestBody: jsonBody('#/components/schemas/Credentials', { name: 'Turjo', email: 'you@example.com', password: 'a-long-password' }),
        responses: { 201: ok('Token and user'), 400: errors[400] },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in',
        requestBody: jsonBody('#/components/schemas/Credentials'),
        responses: { 200: ok('Token and user'), 401: errors[401] },
      },
    },
    '/api/auth/me': { get: op('Auth', 'The signed-in user') },

    '/api/chat': {
      post: op('Chat', 'Chat with the default or chosen provider', { requestBody: jsonBody('#/components/schemas/ChatRequest') }),
    },
    '/api/chat/huggingface': { post: op('Chat', 'Chat through Hugging Face', { requestBody: jsonBody('#/components/schemas/ChatRequest') }) },
    '/api/chat/openrouter': { post: op('Chat', 'Chat through OpenRouter', { requestBody: jsonBody('#/components/schemas/ChatRequest') }) },
    '/api/chat/botpress': { post: op('Chat', 'Chat through Botpress', { requestBody: jsonBody('#/components/schemas/ChatRequest') }) },

    '/api/conversations': {
      get: op('Conversations', 'List conversations'),
      post: op('Conversations', 'Create a conversation', {
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { title: { type: 'string' }, provider: { type: 'string' }, model: { type: 'string' } } } } } },
      }),
    },
    '/api/conversations/search': {
      get: op('Conversations', 'Search conversations by title', {
        parameters: [{ name: 'q', in: 'query', schema: { type: 'string' } }],
      }),
    },
    '/api/conversations/{id}': {
      parameters: [idParam('id', 'Conversation id')],
      get: op('Conversations', 'One conversation'),
      patch: op('Conversations', 'Rename a conversation', {
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { title: { type: 'string' } } } } } },
      }),
      delete: op('Conversations', 'Delete a conversation and its messages'),
    },
    '/api/conversations/{id}/messages': {
      parameters: [idParam('id', 'Conversation id')],
      get: op('Conversations', 'Messages of a conversation'),
    },
    '/api/conversations/{id}/messages/{messageId}': {
      parameters: [idParam('id', 'Conversation id'), idParam('messageId', 'Message id')],
      delete: op('Conversations', 'Delete one message of a conversation'),
    },
    '/api/conversations/{id}/export': {
      parameters: [idParam('id', 'Conversation id')],
      get: op('Conversations', 'Download a conversation with its sources and citation checks', {
        parameters: [{ name: 'format', in: 'query', schema: { type: 'string', enum: ['md', 'json'], default: 'md' } }],
        responses: {
          200: {
            description: 'Markdown file, or JSON with format "omnichat-conversation"',
            content: { 'text/markdown': { schema: { type: 'string' } }, 'application/json': { schema: { type: 'object' } } },
          },
          ...errors,
        },
      }),
    },

    '/api/providers': { get: op('Providers', 'Providers and whether each is configured') },
    '/api/providers/huggingface/models': { get: op('Providers', 'Hugging Face models') },
    '/api/providers/openrouter/models': { get: op('Providers', 'OpenRouter models') },
    '/api/providers/{provider}/models': {
      parameters: [{ name: 'provider', in: 'path', required: true, schema: { type: 'string', enum: ['openrouter', 'huggingface', 'botpress'] } }],
      get: op('Providers', "A provider's models"),
    },

    '/api/langchain/chat': {
      post: op('LangChain', 'LangChain chat; task "rag" answers from documents', { requestBody: jsonBody('#/components/schemas/LangChainChatRequest') }),
    },
    '/api/langchain/chat/stream': {
      post: op('LangChain', 'Streaming LangChain chat (Server-Sent Events)', {
        requestBody: jsonBody('#/components/schemas/LangChainChatRequest'),
        responses: { 200: { description: 'text/event-stream', content: { 'text/event-stream': { schema: { type: 'string' } } } }, ...errors },
      }),
    },
    '/api/langchain/documents/upload': {
      post: op('Documents', 'Upload a PDF, text, Markdown, CSV, JSON or image file (images and scanned pages are read with OCR)', {
        requestBody: {
          required: true,
          content: { 'multipart/form-data': { schema: { type: 'object', required: ['document'], properties: { document: { type: 'string', format: 'binary' }, conversationId: { type: 'integer' } } } } },
        },
        responses: { 201: ok('Document id, chunk count and pages'), ...errors },
      }),
    },
    '/api/langchain/documents': {
      get: op('Documents', "The signed-in user's documents, newest first", {
        parameters: [{ name: 'conversationId', in: 'query', schema: { type: 'integer' } }],
      }),
    },
    '/api/langchain/documents/{id}/file': {
      parameters: [idParam('id', 'Document id')],
      get: op('Documents', 'The uploaded file itself', {
        responses: { 200: { description: 'The file', content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } }, ...errors },
      }),
    },
    '/api/langchain/documents/{id}': {
      parameters: [idParam('id', 'Document id')],
      delete: op('Documents', 'Delete a document, its chunks and its file'),
    },
    '/api/langchain/rag/query': {
      post: op('Document answers', 'Answer from one, several or all documents, with numbered sources and a citation check', {
        requestBody: jsonBody('#/components/schemas/RagQuery', { question: 'What interest is charged on late payments?', scope: 'all' }),
        responses: { 200: ok('Answer', { $ref: '#/components/schemas/RagAnswerEnvelope' }), ...errors },
      }),
    },
    '/api/langchain/rag/stream': {
      post: op('Document answers', 'Streamed document answer: sources first, then tokens, then the saved answer and its check', {
        requestBody: jsonBody('#/components/schemas/RagStreamRequest'),
        responses: { 200: { description: 'text/event-stream of {type: sources | token | done | error}', content: { 'text/event-stream': { schema: { type: 'string' } } } }, ...errors },
      }),
    },

    '/api/langgraph/chat': { post: op('LangGraph', 'Run the classifier, retriever, generator and refiner graph', { requestBody: jsonBody('#/components/schemas/LangChainChatRequest') }) },
    '/api/langgraph/state/{threadId}': {
      parameters: [{ name: 'threadId', in: 'path', required: true, schema: { type: 'string' } }],
      get: op('LangGraph', "A thread's saved state"),
    },
    '/api/langgraph/topology': { get: op('LangGraph', 'Nodes and edges of the graph') },

    '/api/langsmith/status': { get: op('LangSmith', 'Whether tracing is on') },
    '/api/langsmith/runs': { get: op('LangSmith', 'Recent traced runs') },

    '/api/usage': {
      get: op('Usage', 'Answers, tokens and cost per day, model and task', {
        parameters: [{ name: 'days', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 365 } }],
      }),
    },
  },
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    responses: {
      BadRequest: ok('Bad request', { $ref: '#/components/schemas/Error' }),
      Unauthorized: ok('No or invalid token', { $ref: '#/components/schemas/Error' }),
      NotFound: ok('Not found, or not yours', { $ref: '#/components/schemas/Error' }),
    },
    schemas: {
      Envelope: { type: 'object', properties: { success: { type: 'boolean' }, data: {} } },
      Error: { type: 'object', properties: { success: { const: false }, error: { type: 'string' } } },
      Credentials: {
        type: 'object',
        required: ['email', 'password'],
        properties: { name: { type: 'string' }, email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 8 } },
      },
      ChatRequest: {
        type: 'object',
        required: ['message'],
        properties: {
          message: { type: 'string' },
          provider: { type: 'string', enum: ['openrouter', 'huggingface', 'botpress'] },
          model: { type: 'string' },
          conversationId: { type: 'integer' },
        },
      },
      DocumentScope: {
        type: 'object',
        properties: {
          documentId: { type: 'integer', description: 'One document. Without any of these, the latest document is used.' },
          documentIds: { type: 'array', items: { type: 'integer' }, description: 'Several documents, searched as one pool (up to RAG_MAX_DOCUMENTS, default 20)' },
          scope: { type: 'string', enum: ['all'], description: 'Every document of the signed-in user' },
          mode: { type: 'string', enum: ['hybrid', 'vector', 'keyword'], default: 'hybrid' },
        },
      },
      LangChainChatRequest: {
        allOf: [
          { $ref: '#/components/schemas/ChatRequest' },
          { $ref: '#/components/schemas/DocumentScope' },
          { type: 'object', properties: { task: { type: 'string', enum: ['chat', 'rag', 'summarization'] }, customSystemPrompt: { type: 'string' } } },
        ],
      },
      RagQuery: {
        allOf: [
          { $ref: '#/components/schemas/DocumentScope' },
          {
            type: 'object',
            required: ['question'],
            properties: { question: { type: 'string' }, provider: { type: 'string' }, model: { type: 'string' }, conversationId: { type: 'integer' } },
          },
        ],
      },
      RagStreamRequest: {
        allOf: [
          { $ref: '#/components/schemas/DocumentScope' },
          {
            type: 'object',
            required: ['message'],
            properties: { message: { type: 'string' }, provider: { type: 'string' }, model: { type: 'string' }, conversationId: { type: 'integer' } },
          },
        ],
      },
      Source: {
        type: 'object',
        properties: {
          n: { type: 'integer', description: 'Number used in the answer, like [1]' },
          document: { type: 'string' },
          documentId: { type: 'integer' },
          page: { type: 'integer' },
          ocr: { type: 'boolean' },
          snippet: { type: 'string' },
          retrieval: { type: 'object' },
        },
      },
      RagAnswerEnvelope: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data: {
            type: 'object',
            properties: {
              answer: { type: 'string' },
              sources: { type: 'array', items: { $ref: '#/components/schemas/Source' } },
              verification: {
                type: 'object',
                properties: { status: { type: 'string', enum: ['verified', 'warnings', 'unchecked'] }, problems: { type: 'array', items: {} } },
              },
              documentId: { type: 'integer' },
              documentIds: { type: 'array', items: { type: 'integer' } },
            },
          },
        },
      },
    },
  },
};

const DOCS_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>OmniChat AI API</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css">
</head>
<body>
  <div id="docs"></div>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js" crossorigin="anonymous"></script>
  <script>
    window.ui = SwaggerUIBundle({ url: '/api/openapi.json', dom_id: '#docs', deepLinking: true, persistAuthorization: false });
  </script>
</body>
</html>`;

module.exports = { spec, DOCS_HTML };
