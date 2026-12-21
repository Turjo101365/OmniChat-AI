const ChainService = require('./chainService');
const RagService = require('./ragService');
const DocumentService = require('./documentService');
const MemoryService = require('./memoryService');
const Conversation = require('../../models/Conversation');
const UsageLog = require('../../models/UsageLog');
const { ownedConversation, ownedDocument } = require('../../utils/access');
const UsageTracker = require('../usage/usageTracker');
const usageService = require('../usage/usageService');

/** Saves what a request used and returns it for the message's metadata. */
async function recordUsage(tracker, { userId, conversationId, provider, model, task, inputText, outputText }) {
  const totals = tracker.totals({ inputText, outputText });
  return usageService.record({ userId, conversationId, provider, model, task, ...totals });
}

class LangChainService {
  /**
   * Unified LangChain chat processor supporting general chat, RAG, and summarization
   */
  static async processChat({
    userId = 1,
    conversationId = null,
    provider = 'openrouter',
    model,
    message,
    task = 'chat', // 'chat' | 'rag' | 'summarization'
    documentId = null,
    documentIds,
    scope,
    customSystemPrompt,
    retrievalMode,
  }) {
    if (!message || typeof message !== 'string' || message.trim() === '') {
      throw new Error('Message is required.');
    }

    if (provider === 'langgraph') {
      const graphService = require('../langgraph/graphService');
      return await graphService.processChat({
        userId,
        conversationId,
        provider: 'openrouter',
        model,
        message,
      });
    }

    // 1. Get or create conversation in MySQL
    let activeConv = null;
    if (conversationId) {
      activeConv = await ownedConversation(conversationId, userId);
    }
    if (!activeConv) {
      const title = message.trim().slice(0, 45) + (message.length > 45 ? '...' : '');
      activeConv = await Conversation.create({
        userId,
        title,
        provider: `${provider} (LangChain)`,
        model: model || 'default',
      });
    }

    const convId = activeConv.id;

    // 2. Persist user message in MySQL
    const userMsg = await MemoryService.saveMessage({
      conversationId: convId,
      role: 'user',
      content: message.trim(),
      provider: 'langchain',
      model: model || 'default',
    });

    let assistantContent = '';
    let sources = [];
    let verification = null;
    const tracker = new UsageTracker();

    // 3. Route according to requested Task
    if (task === 'rag') {
      const ragResult = await RagService.query({
        userId,
        provider,
        model,
        documentId,
        documentIds,
        scope,
        conversationId: convId,
        question: message.trim(),
        mode: retrievalMode,
        callbacks: [tracker],
      });
      assistantContent = ragResult.answer;
      sources = ragResult.sources;
      verification = ragResult.verification;
    } else if (task === 'summarization') {
      assistantContent = await ChainService.invokeSummarizationChain({
        provider,
        model,
        text: message.trim(),
        callbacks: [tracker],
      });
    } else {
      // General conversational chat
      const chatResult = await ChainService.invokeChatChain({
        provider,
        model,
        conversationId: convId,
        message: message.trim(),
        customSystemPrompt,
        callbacks: [tracker],
      });
      assistantContent = chatResult.content;
    }

    const usage = await recordUsage(tracker, {
      userId,
      conversationId: convId,
      provider,
      model: model || 'default',
      task,
      inputText: message,
      outputText: assistantContent,
    });

    // 4. Persist assistant message in MySQL
    const tokenMetadata = {
      ...(usage || {}),
      task,
      hasSources: sources.length > 0,
      sources,
      verification,
      engine: 'langchain',
    };

    const assistantMsg = await MemoryService.saveMessage({
      conversationId: convId,
      role: 'assistant',
      content: assistantContent,
      provider: 'langchain',
      model: model || 'langchain-model',
      tokenUsage: tokenMetadata,
    });

    // 5. Update Conversation timestamp
    await Conversation.update(convId, {
      provider: `langchain (${provider})`,
      model: model || 'langchain-model',
    });

    return {
      conversationId: convId,
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      sources,
      verification,
      task,
      provider,
      model,
    };
  }

  /**
   * Processes streaming chat through LangChain Runnable and SSE
   */
  static async streamChat({
    userId = 1,
    conversationId,
    provider = 'openrouter',
    model,
    message,
    customSystemPrompt,
    onToken,
  }) {
    let activeConv = null;
    if (conversationId) {
      activeConv = await ownedConversation(conversationId, userId);
    }
    if (!activeConv) {
      const title = message.trim().slice(0, 45) + (message.length > 45 ? '...' : '');
      activeConv = await Conversation.create({
        userId,
        title,
        provider: `langchain (${provider})`,
        model: model || 'default',
      });
    }

    const convId = activeConv.id;

    // Save user message
    const userMsg = await MemoryService.saveMessage({
      conversationId: convId,
      role: 'user',
      content: message.trim(),
      provider: 'langchain',
      model: model || 'default',
    });

    // Stream
    const tracker = new UsageTracker();
    const fullText = await ChainService.streamChatChain({
      provider,
      model,
      conversationId: convId,
      message: message.trim(),
      customSystemPrompt,
      onToken,
      callbacks: [tracker],
    });
    const usage = await recordUsage(tracker, {
      userId,
      conversationId: convId,
      provider,
      model: model || 'default',
      task: 'chat',
      inputText: message,
      outputText: fullText,
    });

    // Save assistant message after completion
    const assistantMsg = await MemoryService.saveMessage({
      conversationId: convId,
      role: 'assistant',
      content: fullText,
      provider: 'langchain',
      model: model || 'langchain-model',
      tokenUsage: { ...(usage || {}), engine: 'langchain', streaming: true },
    });

    return {
      conversationId: convId,
      userMessage: userMsg,
      assistantMessage: assistantMsg,
    };
  }

  /**
   * Streams a document answer: sources first, then the answer as it is
   * written, then the citation check. Saves both messages like processChat.
   */
  static async streamRag({
    userId = 1,
    conversationId,
    provider = 'openrouter',
    model,
    message,
    documentId = null,
    documentIds,
    scope,
    retrievalMode,
    onSources,
    onToken,
    signal,
  }) {
    if (!message || typeof message !== 'string' || message.trim() === '') {
      throw new Error('Message is required.');
    }
    let activeConv = conversationId ? await ownedConversation(conversationId, userId) : null;
    if (documentId) await ownedDocument(documentId, userId);
    if (!activeConv) {
      const title = message.trim().slice(0, 45) + (message.length > 45 ? '...' : '');
      activeConv = await Conversation.create({
        userId,
        title,
        provider: `langchain (${provider})`,
        model: model || 'default',
      });
    }
    const convId = activeConv.id;

    const userMsg = await MemoryService.saveMessage({
      conversationId: convId,
      role: 'user',
      content: message.trim(),
      provider: 'langchain',
      model: model || 'default',
    });

    const tracker = new UsageTracker();
    const result = await RagService.stream({
      callbacks: [tracker],
      userId,
      provider,
      model,
      documentId,
      documentIds,
      scope,
      conversationId: convId,
      question: message.trim(),
      mode: retrievalMode,
      onSources: (sources) => onSources && onSources(sources, { conversationId: convId, userMessage: userMsg }),
      onToken,
      signal,
    });

    const assistantMsg = await MemoryService.saveMessage({
      conversationId: convId,
      role: 'assistant',
      content: result.answer,
      provider: 'langchain',
      model: model || 'langchain-model',
      tokenUsage: {
        ...((await recordUsage(tracker, {
          userId,
          conversationId: convId,
          provider,
          model: model || 'default',
          task: 'rag',
          inputText: message,
          outputText: result.answer,
        })) || {}),
        task: 'rag',
        streaming: true,
        hasSources: result.sources.length > 0,
        sources: result.sources,
        verification: result.verification,
        engine: 'langchain',
      },
    });

    await Conversation.update(convId, {
      provider: `langchain (${provider})`,
      model: model || 'langchain-model',
    });

    return {
      conversationId: convId,
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      sources: result.sources,
      verification: result.verification,
      documentId: result.documentId,
      documentIds: result.documentIds,
    };
  }
}

module.exports = LangChainService;
