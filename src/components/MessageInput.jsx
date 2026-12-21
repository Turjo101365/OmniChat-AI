import React, { useState, useRef, useEffect } from 'react';
import { ArrowUp, Paperclip, X, FileText, Loader2 } from 'lucide-react';
import { useChat } from '../hooks/useChat';
import { getProviderBadgeInfo } from '../utils/helpers';

export default function MessageInput({ onOpenDocuments }) {
  const { sendMessage, loading, selectedProvider, executionMode, selectedTask, activeDocument } = useChat();
  const [text, setText] = useState('');
  const [attachedFile, setAttachedFile] = useState(null);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  const isRag = executionMode === 'langchain' && selectedTask === 'rag';
  const providerName = getProviderBadgeInfo(selectedProvider).label;

  // Grow the box with its text, up to a limit
  useEffect(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
    }
  }, [text]);

  const canSend = (text.trim() || attachedFile) && !loading;

  const handleSend = () => {
    if (!canSend) return;
    let fullMessage = text.trim();
    if (attachedFile) fullMessage = `[Attached File: ${attachedFile.name}]\n${fullMessage}`;
    sendMessage(fullMessage);
    setText('');
    setAttachedFile(null);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) setAttachedFile(file);
    e.target.value = '';
  };

  const placeholder = isRag
    ? activeDocument
      ? `Ask about ${activeDocument.original_filename || activeDocument.filename}`
      : 'Upload a document first, then ask about it'
    : `Message ${providerName}`;

  return (
    <div className="shrink-0 bg-gradient-to-t from-paper via-paper to-paper/0 px-3 pb-4 pt-2 sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        {attachedFile && (
          <div className="mb-2 inline-flex max-w-full items-center gap-2 rounded-lg border border-rule-strong bg-panel px-3 py-1.5 text-xs text-ink shadow-card">
            <FileText className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span className="truncate font-medium">{attachedFile.name}</span>
            <span className="shrink-0 text-faint">{Math.max(1, Math.round(attachedFile.size / 1024))} KB</span>
            <button onClick={() => setAttachedFile(null)} className="shrink-0 rounded p-0.5 text-faint hover:text-ink" aria-label="Remove attachment">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2 rounded-2xl border border-rule-strong bg-panel p-2 shadow-card transition focus-within:border-accent/60 focus-within:ring-4 focus-within:ring-accent/10">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
            accept=".txt,.md,.json,.js,.py,.html,.css,.csv"
          />
          <button
            type="button"
            onClick={() => (isRag ? onOpenDocuments?.() : fileInputRef.current?.click())}
            className="shrink-0 rounded-xl p-2 text-faint transition hover:bg-soft hover:text-ink"
            aria-label={isRag ? 'Manage documents' : 'Attach a text or code file'}
            title={isRag ? 'Manage documents' : 'Attach a text or code file'}
          >
            <Paperclip className="h-5 w-5" />
          </button>

          <label className="sr-only" htmlFor="chat-input">
            Message
          </label>
          <textarea
            id="chat-input"
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className="max-h-[200px] min-h-[40px] w-full resize-none bg-transparent px-1 py-2 text-[15px] leading-6 text-ink placeholder:text-faint focus:outline-none"
          />

          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink text-paper transition hover:bg-ink/85 active:scale-95 disabled:bg-rule-strong disabled:text-faint"
            aria-label="Send message"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" strokeWidth={2.4} />}
          </button>
        </div>

        <p className="mt-2 hidden text-center font-mono text-[10px] text-faint sm:block">
          Enter to send · Shift + Enter for a new line · Answers come from the provider you picked and can be wrong
        </p>
      </div>
    </div>
  );
}
