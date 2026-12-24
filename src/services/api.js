import axios from 'axios';

export const API_BASE = import.meta.env.VITE_API_URL || '/api';

const TOKEN_KEY = 'omnichat.session';

export function getSessionToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setSessionToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage blocked: the session lasts until the tab closes */
  }
}

/** Headers every request carries: the session token. */
export function authHeaders() {
  const token = getSessionToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 60000,
});

api.interceptors.request.use((cfg) => {
  cfg.headers = { ...(cfg.headers || {}), ...authHeaders() };
  return cfg;
});

// Response interceptor for consistent error extraction
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const errorMsg =
      error.response?.data?.error ||
      error.response?.data?.message ||
      error.message ||
      'An unexpected network error occurred';
    return Promise.reject(new Error(errorMsg));
  }
);

/**
 * Reads a Server-Sent Events response and calls onEvent with each JSON event.
 */
async function readEventStream(res, onEvent) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut;
    while ((cut = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      const data = block
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      if (data) onEvent(JSON.parse(data));
    }
  }
}

export const apiService = {
  // System Health
  getHealth: () => api.get('/health'),

  // Usage
  getUsage: (days = 30) => api.get('/usage', { params: { days } }),

  // Accounts
  startGuest: () => api.post('/auth/guest'),
  getMe: () => api.get('/auth/me'),
  login: ({ email, password }) => api.post('/auth/login', { email, password }),
  register: ({ name, email, password }) => api.post('/auth/register', { name, email, password }),

  // Providers & Models
  getProviders: () => api.get('/providers'),
  getProviderModels: (provider) => api.get(`/providers/${provider}/models`),
  getHuggingFaceModels: () => api.get('/providers/huggingface/models'),
  getOpenRouterModels: () => api.get('/providers/openrouter/models'),

  // Conversations
  getConversations: () => api.get('/conversations'),
  getConversation: (id) => api.get(`/conversations/${id}`),
  createConversation: (data) => api.post('/conversations', data),
  updateConversation: (id, data) => api.patch(`/conversations/${id}`, data),
  deleteConversation: (id) => api.delete(`/conversations/${id}`),
  getMessages: (conversationId) => api.get(`/conversations/${conversationId}/messages`),
  deleteMessage: (conversationId, id) => api.delete(`/conversations/${conversationId}/messages/${id}`),
  searchConversations: (q) => api.get('/conversations/search', { params: { q } }),

  // Chat Endpoints
  sendChatMessage: ({ provider, model, conversationId, message, mode = 'direct' }) =>
    api.post('/chat', { provider, model, conversationId, message, mode }),

  sendProviderChat: (provider, { model, conversationId, message }) =>
    api.post(`/chat/${provider}`, { model, conversationId, message }),

  // LangChain Chat & RAG Endpoints
  sendLangChainChat: ({
    provider,
    model,
    conversationId,
    message,
    task = 'chat',
    documentId = null,
    customSystemPrompt,
  }) =>
    api.post('/langchain/chat', {
      provider,
      model,
      conversationId,
      message,
      task,
      documentId,
      customSystemPrompt,
    }),

  uploadDocument: (formData) =>
    api.post('/langchain/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  getDocuments: (conversationId) =>
    api.get('/langchain/documents', { params: { conversationId } }),

  deleteDocument: (id) =>
    api.delete(`/langchain/documents/${id}`),

  /**
   * Streams a document answer: a 'sources' event, 'token' events, then 'done'
   * (or 'error'). Resolves when the stream ends.
   */
  streamRag: async ({ provider, model, conversationId, message, documentId, mode }, onEvent, signal) => {
    const res = await fetch(`${API_BASE}/langchain/rag/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ provider, model, conversationId, message, documentId, mode }),
      signal,
    });
    if (!res.ok || !res.body) {
      let msg = `Request failed (${res.status})`;
      try {
        msg = (await res.json()).error || msg;
      } catch {
        /* not JSON */
      }
      throw new Error(msg);
    }
    await readEventStream(res, onEvent);
  },

  /** The uploaded file as a Blob, to open a PDF at a cited page. */
  getDocumentFile: async (id) => {
    const res = await fetch(`${API_BASE}/langchain/documents/${id}/file`, { headers: authHeaders() });
    if (!res.ok) throw new Error(res.status === 404 ? 'The original file is no longer on the server.' : `Could not open the file (${res.status}).`);
    return res.blob();
  },

  queryRag: ({ provider, model, documentId, conversationId, question }) =>
    api.post('/langchain/rag/query', {
      provider,
      model,
      documentId,
      conversationId,
      question,
    }),
};

export default apiService;
