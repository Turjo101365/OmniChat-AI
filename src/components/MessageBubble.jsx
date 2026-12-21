import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Copy, Check, RotateCcw, FileText, ShieldCheck, ShieldAlert, Square } from 'lucide-react';
import { useChat } from '../hooks/useChat';
import { getProviderBadgeInfo, formatModelName, formatDate } from '../utils/helpers';
import { Mark } from './Logo';
import SourceViewer from './SourceViewer';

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

/** Turns [1] and [1, 2] into links the markdown renderer shows as citation chips. */
export function linkCitations(text, sources) {
  if (!sources?.length) return text;
  const known = new Set(sources.map((s, i) => s.n ?? i + 1));
  return String(text || '').replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (match, ids) => {
    const nums = ids.split(',').map((x) => parseInt(x.trim(), 10));
    if (!nums.every((n) => known.has(n))) return match;
    return nums.map((n) => `[\\[${n}\\]](#cite-${n})`).join('');
  });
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

function Sources({ sources, onOpen }) {
  return (
    <div className="mt-5 rounded-xl border border-rule bg-soft/60 p-3">
      <p className="label !text-[10px]">Sources</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {sources.map((src, idx) => (
          <button
            key={idx}
            onClick={() => onOpen({ ...src, n: src.n ?? idx + 1 })}
            className="chip max-w-full border-accent/25 bg-accent-soft text-accent-ink transition hover:border-accent/50"
            title={/\.pdf$/i.test(src.document || '') ? `Open page ${src.page}` : 'Show the passage'}
          >
            <span className="font-mono">[{src.n ?? idx + 1}]</span>
            <FileText className="h-3 w-3 shrink-0" />
            <span className="truncate">{src.document}</span>
            {src.page != null && <span className="shrink-0 opacity-80">· p.{src.page}</span>}
            {src.ocr && <span className="shrink-0 opacity-70">· OCR</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

const PROBLEM_TEXT = {
  uncited: 'has no citation',
  unknown_citation: 'cites a source that was not given',
  quote_not_found: 'quotes words that are not in the cited source',
  quote_without_citation: 'quotes without a citation',
  weak_support: 'shares few words with its cited source',
};

function Verification({ verification }) {
  const [open, setOpen] = useState(false);
  if (!verification || verification.status === 'unchecked') return null;
  const ok = verification.status === 'verified';
  const Icon = ok ? ShieldCheck : ShieldAlert;
  return (
    <div className={`mt-3 rounded-xl border px-3 py-2 text-[13px] ${ok ? 'border-ok/25 bg-ok-soft text-ok' : 'border-warn/25 bg-warn-soft text-warn'}`}>
      <button
        onClick={() => !ok && setOpen(!open)}
        aria-expanded={ok ? undefined : open}
        className={`flex w-full items-center gap-2 text-left ${ok ? 'cursor-default' : ''}`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="font-medium">
          {ok
            ? `Citations checked: ${verification.supportedSentences} of ${verification.checkedSentences} statements match their sources`
            : `Check the citations: ${verification.problems.length} problem${verification.problems.length === 1 ? '' : 's'} found`}
        </span>
      </button>
      {open && !ok && (
        <ul className="mt-2 space-y-1.5 border-t border-warn/20 pt-2 text-[12.5px] leading-5">
          {verification.problems.map((p, i) => (
            <li key={i}>
              <span className="text-ink/80">“{p.sentence}”</span> {PROBLEM_TEXT[p.type] || p.type}
              {p.detail && p.type !== 'uncited' ? <span className="font-mono text-[11px]"> ({p.detail})</span> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function MessageBubble({ message, isLastMessage }) {
  const { regenerateLastResponse, loading, stopStreaming } = useChat();
  const [copied, copy] = useCopy();

  const [viewing, setViewing] = useState(null);
  const isUser = message.role === 'user';
  const badge = getProviderBadgeInfo(message.provider);
  const sources = message.sources?.length ? message.sources : message.token_usage?.sources || [];
  const verification = message.verification || message.token_usage?.verification;

  const components = useMemo(
    () => ({
      ...markdownComponents,
      a({ href, children }) {
        const cite = /^#cite-(\d+)$/.exec(href || '');
        if (cite) {
          const n = parseInt(cite[1], 10);
          const src = sources.find((x, i) => (x.n ?? i + 1) === n);
          return (
            <button
              type="button"
              onClick={() => src && setViewing({ ...src, n })}
              className="mx-0.5 inline-flex -translate-y-px items-center rounded-md border border-accent/25 bg-accent-soft px-1 font-mono text-[11px] leading-[18px] text-accent-ink no-underline transition hover:border-accent/60"
              title={src ? `${src.document}, page ${src.page}` : undefined}
              aria-label={src ? `Source ${n}: ${src.document}, page ${src.page}` : `Source ${n}`}
            >
              {n}
            </button>
          );
        }
        return markdownComponents.a({ href, children });
      },
    }),
    [sources]
  );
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
              <span title={message.token_usage?.estimated ? 'Estimated: the provider reported no token count' : undefined}>
                {message.token_usage?.estimated ? '~' : ''}
                {tokens} tokens
              </span>
              {typeof message.token_usage?.costUsd === 'number' && message.token_usage.costUsd > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>${message.token_usage.costUsd < 0.01 ? message.token_usage.costUsd.toFixed(4) : message.token_usage.costUsd.toFixed(2)}</span>
                </>
              )}
            </>
          ) : null}
        </div>

        <div className="md">
          {message.streaming && !message.content ? (
            <p className="text-[14px] text-mute">{sources.length ? 'Writing the answer…' : 'Finding the right pages…'}</p>
          ) : (
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
              {linkCitations(message.content, sources)}
            </ReactMarkdown>
          )}
        </div>

        {message.streaming && (
          <button onClick={stopStreaming} className="btn-ghost mt-2 px-2.5 py-1 text-xs">
            <Square className="h-3 w-3" />
            Stop
          </button>
        )}

        {!message.streaming && <Verification verification={verification} />}
        {sources.length > 0 && <Sources sources={sources} onOpen={setViewing} />}
        <SourceViewer source={viewing} onClose={() => setViewing(null)} />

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
