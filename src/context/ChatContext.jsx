import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import apiService from '../services/api';
import { useAuth } from './AuthContext';

const ChatContext = createContext(null);

export function ChatProvider({ children }) {
  const { user, ready } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [currentConversationId, setCurrentConversationId] = useState(null);
  const [messages, setMessages] = useState([]);

  const [providers, setProviders] = useState([]);
  const [selectedProvider, setSelectedProvider] = useState('openrouter');
  const [selectedModel, setSelectedModel] = useState('liquid/lfm-2.5-2.6b:free');
  const [availableModels, setAvailableModels] = useState([]);

  // LangChain Execution Mode & RAG State
  const [executionMode, setExecutionMode] = useState('direct'); // 'direct' | 'langchain'
  const [selectedTask, setSelectedTask] = useState('chat'); // 'chat' | 'rag' | 'summarization'
  const [documents, setDocuments] = useState([]);
  const [activeDocument, setActiveDocument] = useState(null);
  const [uploadingDocument, setUploadingDocument] = useState(false);

  const [loading, setLoading] = useState(false);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [error, setError] = useState(null);
  const streamAbort = useRef(null);

  // 1. Fetch supported providers on mount
  const fetchProviders = useCallback(async () => {
    try {
      const res = await apiService.getProviders();
      if (res.success && res.data) {
        setProviders(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch providers:', err.message);
    }
  }, []);

  // 2. Fetch models when selectedProvider changes
  const fetchModels = useCallback(async (provider) => {
    setModelsLoading(true);
    try {
      const res = await apiService.getProviderModels(provider);
      if (res.success && res.data) {
        setAvailableModels(res.data);
        const exists = res.data.some((m) => m.id === selectedModel);
        if (!exists && res.data.length > 0) {
          setSelectedModel(res.data[0].id);
        }
      }
    } catch (err) {
      console.warn(`Failed to fetch models for ${provider}:`, err.message);
      setAvailableModels([]);
    } finally {
      setModelsLoading(false);
    }
  }, [selectedModel]);

  // 3. Fetch conversation list
  const fetchConversations = useCallback(async () => {
    setConversationsLoading(true);
    try {
      const res = await apiService.getConversations();
      if (res.success && res.data) {
        setConversations(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch conversations:', err.message);
    } finally {
      setConversationsLoading(false);
    }
  }, []);

  // 4. Fetch uploaded documents
  const fetchDocuments = useCallback(async () => {
    try {
      const res = await apiService.getDocuments(currentConversationId);
      if (res.success && res.data) {
        setDocuments(res.data);
        if (!activeDocument && res.data.length > 0) {
          setActiveDocument(res.data[0]);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch documents:', err.message);
    }
  }, [currentConversationId, activeDocument]);

  // 5. Load messages for specific conversation
  const loadMessages = useCallback(async (convId) => {
    if (!convId) {
      setMessages([]);
      return;
    }
    try {
      const res = await apiService.getMessages(convId);
      if (res.success && res.data) {
        setMessages(res.data);
      }
    } catch (err) {
      setError(err.message);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchProviders();
  }, [fetchProviders]);

  // A user's own chats and documents, loaded again whenever the account changes
  useEffect(() => {
    if (!ready || !user) return;
    fetchConversations();
    fetchDocuments();
  }, [ready, user?.id, fetchConversations, fetchDocuments]);

  // Switching accounts clears what the previous one had open
  useEffect(() => {
    setCurrentConversationId(null);
    setMessages([]);
    setConversations([]);
    setDocuments([]);
    setActiveDocument(null);
  }, [user?.id]);

  // Update models when provider changes
  useEffect(() => {
    fetchModels(selectedProvider);
  }, [selectedProvider, fetchModels]);

  // Select a conversation from sidebar
  const selectConversation = useCallback(
    async (id) => {
      setError(null);
      setCurrentConversationId(id);
      const target = conversations.find((c) => c.id === id);
      if (target) {
        if (target.provider && target.provider.includes('huggingface')) setSelectedProvider('huggingface');
        else if (target.provider && target.provider.includes('botpress')) setSelectedProvider('botpress');
        else setSelectedProvider('openrouter');

        if (target.model) setSelectedModel(target.model);
        if (target.provider && target.provider.includes('langchain')) {
          setExecutionMode('langchain');
        }
      }
      await loadMessages(id);
    },
    [conversations, loadMessages]
  );

  // Start fresh new chat
  const startNewChat = useCallback(() => {
    setCurrentConversationId(null);
    setMessages([]);
    setError(null);
  }, []);

  // Document upload handler
  const uploadDocumentFile = async (file) => {
    if (!file) return;
    setUploadingDocument(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('document', file);
      if (currentConversationId) {
        formData.append('conversationId', currentConversationId);
      }

      const res = await apiService.uploadDocument(formData);
      if (res.success) {
        await fetchDocuments();
        // The upload response uses camelCase fields; map it to the shape of a listed document
        const d = res.data || {};
        setActiveDocument({
          ...d,
          id: d.id ?? d.documentId,
          filename: d.filename,
          original_filename: d.original_filename ?? d.originalFilename ?? d.filename,
          file_size: d.file_size ?? file.size,
        });
        return res.data;
      }
    } catch (err) {
      setError(`Document upload failed: ${err.message}`);
      throw err;
    } finally {
      setUploadingDocument(false);
    }
  };

  // Delete document
  const deleteDocumentFile = async (id) => {
    try {
      await apiService.deleteDocument(id);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      if (activeDocument?.id === id) {
        setActiveDocument(null);
      }
    } catch (err) {
      setError(`Failed to delete document: ${err.message}`);
    }
  };

  // Send message. Returns true when it was answered, null when the answer was stopped, false when it failed.
  // Messages in `replaces` make room for the new question and answer.
  const sendMessage = async (content, { replaces = [] } = {}) => {
    if (!content || !content.trim()) return false;
    let answered = false;

    setError(null);
    setLoading(true);

    const tempUserMsg = {
      id: `temp-${Date.now()}`,
      conversation_id: currentConversationId,
      role: 'user',
      content: content.trim(),
      provider: executionMode === 'langchain' ? `langchain (${selectedProvider})` : selectedProvider,
      model: selectedModel,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev.filter((m) => !replaces.includes(m)), tempUserMsg]);

    // Document answers stream: sources arrive first, so citations in the text
    // become clickable while the answer is still being written
    if (executionMode === 'langchain' && selectedTask === 'rag') {
      const streamId = `stream-${Date.now()}`;
      const controller = new AbortController();
      streamAbort.current = controller;
      let convId = currentConversationId;
      setMessages((prev) => [
        ...prev,
        {
          id: streamId,
          role: 'assistant',
          content: '',
          sources: [],
          streaming: true,
          provider: `langchain (${selectedProvider})`,
          model: selectedModel,
        },
      ]);
      const patch = (fn) => setMessages((prev) => prev.map((m) => (m.id === streamId ? fn(m) : m)));
      try {
        await apiService.streamRag(
          {
            provider: selectedProvider,
            model: selectedModel,
            conversationId: currentConversationId,
            message: content.trim(),
            documentId: activeDocument?.id || null,
          },
          (event) => {
            if (event.type === 'sources') {
              convId = event.conversationId || convId;
              if (event.userMessage) {
                setMessages((prev) => prev.map((m) => (m.id === tempUserMsg.id ? event.userMessage : m)));
              }
              patch((m) => ({ ...m, sources: event.sources || [] }));
            } else if (event.type === 'token') {
              patch((m) => ({ ...m, content: m.content + event.token }));
            } else if (event.type === 'done') {
              const { assistantMessage, sources, verification } = event.data || {};
              patch(() => ({ ...assistantMessage, sources: sources || [], verification }));
            } else if (event.type === 'error') {
              throw new Error(event.error);
            }
          },
          controller.signal
        );
        if (!currentConversationId && convId) {
          setCurrentConversationId(convId);
        }
        fetchConversations();
        answered = true;
      } catch (err) {
        if (err.name === 'AbortError') {
          patch((m) => ({ ...m, streaming: false, stopped: true }));
          answered = null;
        } else {
          setError(err.message || 'Failed to get a document answer.');
          setMessages((prev) => prev.filter((m) => m.id !== streamId || m.content));
          patch((m) => ({ ...m, streaming: false }));
        }
      } finally {
        streamAbort.current = null;
        setLoading(false);
      }
      return answered;
    }

    try {
      let response;

      if (executionMode === 'langchain') {
        response = await apiService.sendLangChainChat({
          provider: selectedProvider,
          model: selectedModel,
          conversationId: currentConversationId,
          message: content.trim(),
          task: selectedTask,
          documentId: activeDocument?.id || null,
        });
      } else {
        response = await apiService.sendChatMessage({
          provider: selectedProvider,
          model: selectedModel,
          conversationId: currentConversationId,
          message: content.trim(),
          mode: 'direct',
        });
      }

      if (response.success && response.data) {
        const { conversationId, userMessage, assistantMessage, sources } = response.data;

        // If this was a new conversation, update currentConversationId
        if (!currentConversationId && conversationId) {
          setCurrentConversationId(conversationId);
          fetchConversations();
        }

        // Attach source citations if present
        const finalAssistantMsg = {
          ...assistantMessage,
          sources: sources || assistantMessage?.token_usage?.sources || [],
        };

        setMessages((prev) => {
          const filtered = prev.filter((m) => m.id !== tempUserMsg.id);
          return [...filtered, userMessage, finalAssistantMsg];
        });
        answered = true;
      }
    } catch (err) {
      setError(err.message || 'Failed to send message. Please try again.');
      setMessages((prev) => prev.filter((m) => m.id !== tempUserMsg.id));
    } finally {
      setLoading(false);
    }
    return answered;
  };

  // Regenerate last response
  const regenerateLastResponse = async () => {
    if (messages.length === 0 || loading) return;

    const lastUserMsg = messages.findLast((m) => m.role === 'user');
    if (!lastUserMsg) return;

    // The old question and answer go away only once there is a new answer
    const old = messages.slice(messages.indexOf(lastUserMsg));
    const answered = await sendMessage(lastUserMsg.content, { replaces: old });
    if (answered === false) {
      setMessages(messages);
    } else if (answered) {
      const saved = old.filter((m) => Number.isInteger(m.id));
      await Promise.allSettled(saved.map((m) => apiService.deleteMessage(currentConversationId, m.id)));
    }
  };

  // Delete conversation
  const deleteConversation = async (id) => {
    try {
      await apiService.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (currentConversationId === id) {
        startNewChat();
      }
    } catch (err) {
      setError(`Failed to delete conversation: ${err.message}`);
    }
  };

  // Rename conversation
  const renameConversation = async (id, newTitle) => {
    if (!newTitle || !newTitle.trim()) return;
    try {
      const res = await apiService.updateConversation(id, { title: newTitle.trim() });
      if (res.success) {
        setConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, title: newTitle.trim() } : c))
        );
      }
    } catch (err) {
      setError(`Failed to rename conversation: ${err.message}`);
    }
  };

  return (
    <ChatContext.Provider
      value={{
        conversations,
        currentConversationId,
        messages,
        providers,
        selectedProvider,
        selectedModel,
        availableModels,
        executionMode,
        selectedTask,
        documents,
        activeDocument,
        uploadingDocument,
        loading,
        modelsLoading,
        conversationsLoading,
        error,
        setSelectedProvider,
        setSelectedModel,
        setExecutionMode,
        setSelectedTask,
        setActiveDocument,
        uploadDocumentFile,
        deleteDocumentFile,
        selectConversation,
        startNewChat,
        sendMessage,
        regenerateLastResponse,
        deleteConversation,
        renameConversation,
        clearError: () => setError(null),
        stopStreaming: () => streamAbort.current?.abort(),
        refreshConversations: fetchConversations,
        refreshDocuments: fetchDocuments,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChatContext() {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChatContext must be used within a ChatProvider');
  }
  return context;
}
