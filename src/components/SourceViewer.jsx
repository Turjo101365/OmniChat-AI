import React, { useEffect, useState } from 'react';
import { X, FileText, ExternalLink, ScanText } from 'lucide-react';
import apiService from '../services/api';

const isPdf = (name = '') => /\.pdf$/i.test(name);

/**
 * Shows one cited source: the passage the answer used and, for a PDF, the
 * document itself opened at the cited page.
 */
export default function SourceViewer({ source, onClose }) {
  const [fileUrl, setFileUrl] = useState(null);
  const [fileError, setFileError] = useState(null);
  const pdf = isPdf(source?.document);

  useEffect(() => {
    if (!source) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [source, onClose]);

  useEffect(() => {
    let url = null;
    let cancelled = false;
    setFileUrl(null);
    setFileError(null);
    if (source && pdf && source.documentId) {
      apiService
        .getDocumentFile(source.documentId)
        .then((blob) => {
          if (cancelled) return;
          url = URL.createObjectURL(blob);
          setFileUrl(url);
        })
        .catch((err) => !cancelled && setFileError(err.message));
    }
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, pdf]);

  if (!source) return null;
  const pageUrl = fileUrl ? `${fileUrl}#page=${source.page || 1}` : null;
  const passage = source.content || source.snippet;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Source ${source.n}: ${source.document}, page ${source.page}`}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-rule-strong bg-panel shadow-lift animate-rise sm:rounded-2xl"
      >
        <header className="flex items-center gap-3 border-b border-rule px-4 py-3">
          <span className="chip shrink-0 border-accent/25 bg-accent-soft font-mono text-accent-ink">[{source.n}]</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{source.document}</p>
            <p className="font-mono text-[11px] text-faint">
              page {source.page}
              {source.ocr && ' · read with OCR'}
              {source.retrieval?.mode && ` · found by ${source.retrieval.mode} search`}
            </p>
          </div>
          {pageUrl && (
            <a href={pageUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost px-2.5 py-1.5 text-xs">
              <ExternalLink className="h-3.5 w-3.5" />
              Open
            </a>
          )}
          <button onClick={onClose} className="rounded-lg p-2 text-mute hover:bg-soft hover:text-ink" aria-label="Close the source">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 gap-0 overflow-y-auto sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <section className="border-b border-rule p-4 sm:border-b-0 sm:border-r">
            <p className="label !text-[10px] flex items-center gap-1.5">
              {source.ocr ? <ScanText className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
              Passage given to the model
            </p>
            <blockquote className="mt-3 whitespace-pre-wrap border-l-2 border-accent pl-3 text-[13px] leading-6 text-mute">
              {passage}
            </blockquote>
          </section>
          <section className="min-h-[50vh] bg-soft/50">
            {pdf ? (
              pageUrl ? (
                <iframe title={`${source.document}, page ${source.page}`} src={pageUrl} className="h-full min-h-[60vh] w-full" />
              ) : (
                <p className="p-4 text-[13px] text-mute">{fileError || 'Opening the PDF…'}</p>
              )
            ) : (
              <p className="p-4 text-[13px] text-mute">The passage on the left is the cited part of this file.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
