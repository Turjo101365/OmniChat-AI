import React, { useState, useEffect, useRef } from 'react';
import { Menu, Plus, Code2, Boxes, PenLine, ShieldCheck, FileText, Upload, Zap, Layers, ArrowDown } from 'lucide-react';
import { useChat } from '../hooks/useChat';
import ProviderSelector from './ProviderSelector';
import ModelSelector from './ModelSelector';
import MessageBubble from './MessageBubble';
import LoadingIndicator from './LoadingIndicator';
import ErrorMessage from './ErrorMessage';
import MessageInput from './MessageInput';
import DocumentUploadModal from './DocumentUploadModal';
import Select from './Select';
import { Mark } from './Logo';

const QUICK_STARTS = [
  {
    icon: Code2,
    title: 'Code an algorithm',
    prompt: 'Write a JavaScript function that implements a debounce wrapper with leading and trailing options.',
  },
  {
    icon: Boxes,
    title: 'System architecture',
    prompt: 'Explain the difference between monoliths, microservices, and modular monolith architectures.',
  },
  {
    icon: PenLine,
    title: 'Creative writing',
    prompt: 'Write a compelling sci-fi short story about an autonomous deep-space probe that discovers an anomalous signal.',
  },
  {
    icon: ShieldCheck,
    title: 'Security practices',
    prompt: 'What are the top 5 essential backend security practices for protecting AI APIs against prompt injection and abuse?',
  },
];

const TASKS = [
  { id: 'chat', label: 'General chat' },
  { id: 'rag', label: 'Document Q&A (RAG)' },
  { id: 'summarization', label: 'Summarize' },
];

function ModeSwitch({ value, onChange }) {
  const options = [
    { id: 'direct', label: 'Direct', Icon: Zap, hint: 'Send straight to the selected provider' },
    { id: 'langchain', label: 'LangChain', Icon: Layers, hint: 'Prompt templates, memory and document Q&A' },
  ];
  return (
    <div role="radiogroup" aria-label="Mode" className="inline-flex shrink-0 items-center rounded-lg border border-rule-strong bg-soft p-0.5">
      {options.map(({ id, label, Icon, hint }) => {
        const active = value === id;
        return (
          <button
            key={id}
            role="radio"
            aria-checked={active}
            title={hint}
            onClick={() => onChange(id)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
              active ? 'bg-panel text-ink shadow-card' : 'text-mute hover:text-ink'
            }`}
          >
            <Icon className={`h-3.5 w-3.5 ${active ? 'text-accent' : ''}`} />
            {label}
          </button>
        );
      })}
    </div>
  );
}

export default function ChatWindow({ onToggleSidebar }) {
  const {
    messages,
    loading,
    sendMessage,
    startNewChat,
    executionMode,
    setExecutionMode,
    selectedTask,
    setSelectedTask,
    documents,
    activeDocument,
  } = useChat();

  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [showJump, setShowJump] = useState(false);
  const scrollRef = useRef(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setShowJump(el.scrollHeight - el.scrollTop - el.clientHeight > 240);
  };

  const isRag = executionMode === 'langchain' && selectedTask === 'rag';
  const docName = activeDocument ? activeDocument.original_filename || activeDocument.filename : null;

  return (
    <main className="relative flex h-full min-w-0 flex-1 flex-col bg-paper">
      {/* Toolbar */}
      <header className="z-20 shrink-0 border-b border-rule bg-paper/90 backdrop-blur-md">
        <div className="flex h-14 items-center gap-2 px-3 sm:px-4">
          <button
            onClick={onToggleSidebar}
            className="shrink-0 rounded-lg p-2 text-mute hover:bg-soft hover:text-ink md:hidden"
            aria-label="Open the conversation list"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1 [scrollbar-width:none]">
            <ModeSwitch value={executionMode} onChange={setExecutionMode} />
            <span className="mx-1 hidden h-5 w-px shrink-0 bg-rule-strong sm:block" />
            <ProviderSelector />
            <ModelSelector />

            {executionMode === 'langchain' && (
              <>
                <span className="mx-1 hidden h-5 w-px shrink-0 bg-rule-strong sm:block" />
                <Select label="LangChain task" value={selectedTask} onChange={setSelectedTask} className="shrink-0">
                  {TASKS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </>
            )}
          </div>

          <button
            onClick={startNewChat}
            className="btn-ghost hidden shrink-0 px-3 py-1.5 text-[13px] sm:inline-flex"
            title="Start a new chat (Ctrl or Cmd + K)"
          >
            <Plus className="h-3.5 w-3.5" />
            New chat
          </button>
        </div>

        {/* Document context strip for RAG */}
        {isRag && (
          <div className="flex items-center justify-between gap-3 border-t border-rule bg-accent-soft/60 px-4 py-2 text-[13px]">
            <span className="flex min-w-0 items-center gap-2 text-accent-ink">
              <FileText className="h-4 w-4 shrink-0" />
              {docName ? (
                <>
                  <span className="shrink-0">Answering from</span>
                  <span className="truncate font-medium">{docName}</span>
                </>
              ) : (
                <span>Upload a document to ask questions about it.</span>
              )}
            </span>
            <button
              onClick={() => setIsDocModalOpen(true)}
              className="shrink-0 rounded-md px-2 py-1 font-medium text-accent hover:bg-panel"
            >
              {docName ? `Documents (${documents.length})` : 'Upload'}
            </button>
          </div>
        )}
      </header>

      <ErrorMessage />

      {/* Messages */}
      <div ref={scrollRef} onScroll={onScroll} className="relative flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 sm:px-6">
          {messages.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-14 text-center animate-rise">
              <Mark size="lg" />
              <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-ink sm:text-[34px]">
                {isRag ? 'Ask about your document' : executionMode === 'langchain' ? 'LangChain mode is on' : 'What should we work on?'}
              </h1>
              <p className="mt-3 max-w-md text-[15px] leading-7 text-mute">
                {isRag
                  ? 'Answers come only from the file you upload, and each one lists the page it came from.'
                  : executionMode === 'langchain'
                  ? 'Your messages go through prompt templates and conversation memory before reaching the model.'
                  : 'Pick a provider and model above, then ask anything. You can switch models at any point.'}
              </p>

              {isRag ? (
                <button onClick={() => setIsDocModalOpen(true)} className="btn-primary mt-8 px-5 py-3">
                  <Upload className="h-4 w-4" />
                  {docName ? 'Manage documents' : 'Upload a document'}
                </button>
              ) : (
                <div className="mt-10 grid w-full gap-3 text-left sm:grid-cols-2">
                  {QUICK_STARTS.map(({ icon: Icon, title, prompt }) => (
                    <button
                      key={title}
                      onClick={() => sendMessage(prompt)}
                      disabled={loading}
                      className="group rounded-2xl border border-rule-strong bg-panel p-4 text-left transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-card disabled:opacity-60"
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <Icon className="h-4 w-4 text-accent" strokeWidth={1.9} />
                        {title}
                      </span>
                      <span className="mt-1.5 line-clamp-2 block text-[13px] leading-5 text-mute">{prompt}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-8 py-8">
              {messages.map((m, index) => (
                <MessageBubble
                  key={m.id || index}
                  message={m}
                  isLastMessage={index === messages.length - 1 && m.role === 'assistant'}
                />
              ))}
              {loading && !messages[messages.length - 1]?.streaming && <LoadingIndicator />}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </div>

      {showJump && (
        <button
          onClick={() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })}
          className="absolute bottom-32 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-rule-strong bg-panel px-3 py-1.5 text-xs font-medium text-ink shadow-lift"
        >
          <ArrowDown className="h-3.5 w-3.5" />
          Latest message
        </button>
      )}

      <MessageInput onOpenDocuments={() => setIsDocModalOpen(true)} />

      <DocumentUploadModal isOpen={isDocModalOpen} onClose={() => setIsDocModalOpen(false)} />
    </main>
  );
}
