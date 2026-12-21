import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Copy, Check, RotateCcw, FileText } from 'lucide-react';
import { useChat } from '../hooks/useChat';
import { getProviderBadgeInfo, formatModelName, formatDate } from '../utils/helpers';
import { Mark } from './Logo';

function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  };
  return [copied, copy];
}

function CodeBlock({ children, className }) {
  const [copied, copy] = useCopy();
  const language = (/language-([\w+-]+)/.exec(className || '') || [])[1] || 'code';
  const codeString = String(children).replace(/\n$/, '');

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-code-line bg-code text-code-ink">
      <div className="flex items-center justify-between border-b border-code-line bg-code-bar px-3.5 py-1.5">
        <span className="font-mono text-[11px] uppercase tracking-wider text-code-mute">{language}</span>
        <button
          onClick={() => copy(codeString)}
          className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] text-code-mute transition hover:bg-white/10 hover:text-white"
          aria-label="Copy code"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6">
        <code>{codeString}</code>
      </pre>
    </div>
  );
}

const markdownComponents = {
  // react-markdown v9 no longer passes `inline`: fenced blocks arrive wrapped in <pre>.
  pre({ children }) {
    const child = React.Children.toArray(children)[0];
    if (child && child.props) {
      return <CodeBlock className={child.props.className}>{child.props.children}</CodeBlock>;
    }
    return <pre>{children}</pre>;
  },
  a({ href, children }) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
};

function Sources({ sources }) {
  const [open, setOpen] = useState(null);
  return (
    <div className="mt-5 rounded-xl border border-rule bg-soft/60 p-3">
      <p className="label !text-[10px]">Sources</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {sources.map((src, idx) => (
          <button
            key={idx}
            onClick={() => setOpen(open === idx ? null : idx)}
            aria-expanded={open === idx}
            disabled={!src.snippet}
            className={`chip max-w-full transition ${
              open === idx
                ? 'border-accent bg-accent text-paper'
                : 'border-accent/25 bg-accent-soft text-accent-ink hover:border-accent/50'
            } disabled:cursor-default`}
            title={src.snippet ? 'Show the quoted passage' : undefined}
          >
            <span className="font-mono">[{idx + 1}]</span>
            <FileText className="h-3 w-3 shrink-0" />
            <span className="truncate">{src.document}</span>
            {src.page != null && <span className="shrink-0 opacity-80">· p.{src.page}</span>}
          </button>
        ))}
      </div>
      {open != null && sources[open]?.snippet && (
        <blockquote className="mt-3 border-l-2 border-accent pl-3 text-[13px] leading-6 text-mute animate-rise">
          “{sources[open].snippet}”
        </blockquote>
      )}
    </div>
  );
}

export default function MessageBubble({ message, isLastMessage }) {
  const { regenerateLastResponse, loading } = useChat();
  const [copied, copy] = useCopy();

  const isUser = message.role === 'user';
  const badge = getProviderBadgeInfo(message.provider);
  const sources = message.sources?.length ? message.sources : message.token_usage?.sources || [];
  const tokens = message.token_usage?.totalTokens || message.token_usage?.total_tokens;

  if (isUser) {
    return (
      <div className="flex justify-end animate-rise">
        <div className="max-w-[85%] sm:max-w-[75%]">
          <div className="whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-bubble px-4 py-2.5 text-[15px] leading-7 text-bubble-ink">
            {message.content}
          </div>
          {message.created_at && <p className="mt-1 text-right font-mono text-[10px] text-faint">{formatDate(message.created_at)}</p>}
        </div>
      </div>
    );
  }

  return (
    <article className="group flex gap-3 sm:gap-4 animate-rise">
      <div className="pt-0.5">
        <Mark size="sm" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-faint">
          <span className="inline-flex items-center gap-1.5 text-mute">
            <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
            {badge.label}
            {badge.viaLangChain && <span className="text-faint">via LangChain</span>}
          </span>
          {message.model && (
            <>
              <span aria-hidden="true">·</span>
              <span>{formatModelName(message.model)}</span>
            </>
          )}
          {tokens ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{tokens} tokens</span>
            </>
          ) : null}
        </div>

        <div className="md">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
            {message.content}
          </ReactMarkdown>
        </div>

        {sources.length > 0 && <Sources sources={sources} />}

        <div className="mt-2 flex items-center gap-1 text-faint opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button
            onClick={() => copy(message.content)}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs hover:bg-soft hover:text-ink"
            aria-label="Copy the answer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          {isLastMessage && (
            <button
              onClick={regenerateLastResponse}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs hover:bg-soft hover:text-ink disabled:opacity-50"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Regenerate
            </button>
          )}
          {message.created_at && <span className="ml-1 font-mono text-[10px]">{formatDate(message.created_at)}</span>}
        </div>
      </div>
    </article>
  );
}
