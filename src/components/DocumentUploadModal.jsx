import React, { useEffect, useRef, useState } from 'react';
import { FileText, Upload, Trash2, CheckCircle2, Loader2, X } from 'lucide-react';
import { useChat } from '../hooks/useChat';

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.bmp,.txt,.md,.json,.csv';

export default function DocumentUploadModal({ isOpen, onClose }) {
  const { documents, activeDocument, setActiveDocument, uploadDocumentFile, deleteDocumentFile, uploadingDocument } = useChat();
  const fileInputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [confirmId, setConfirmId] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const upload = async (file) => {
    if (file && !uploadingDocument) await uploadDocumentFile(file);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    upload(e.dataTransfer.files?.[0]);
  };

  const name = (d) => d.original_filename || d.filename;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="docs-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-rule-strong bg-panel shadow-lift animate-rise sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-rule px-6 py-5">
          <div>
            <p className="label !text-accent">Document Q&A</p>
            <h2 id="docs-title" className="mt-1.5 font-display text-xl font-semibold text-ink">
              Your documents
            </h2>
            <p className="mt-1 text-sm text-mute">Answers in RAG mode come only from the document you select.</p>
          </div>
          <button onClick={onClose} className="-mr-2 rounded-lg p-2 text-mute hover:bg-soft hover:text-ink" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 pt-5">
          <input type="file" ref={fileInputRef} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} accept={ACCEPT} className="hidden" />
          <button
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            disabled={uploadingDocument}
            className={`flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition disabled:cursor-wait ${
              dragging ? 'border-accent bg-accent-soft' : 'border-rule-strong bg-soft/50 hover:border-accent/60 hover:bg-accent-soft/40'
            }`}
          >
            {uploadingDocument ? (
              <>
                <Loader2 className="h-6 w-6 animate-spin text-accent" />
                <span className="text-sm font-semibold text-ink">Reading and indexing the file…</span>
                <span className="text-xs text-mute">Splitting it into chunks so answers can point to the right page</span>
              </>
            ) : (
              <>
                <span className="flex h-11 w-11 items-center justify-center rounded-full border border-rule-strong bg-panel text-accent">
                  <Upload className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold text-ink">Drop a file here or click to choose</span>
                <span className="font-mono text-[11px] text-faint">PDF · scans and images · TXT · MD · JSON · CSV</span>
              </>
            )}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <p className="label !text-[10px]">Uploaded ({documents.length})</p>
          {documents.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-rule-strong px-4 py-6 text-center text-sm text-mute">
              Nothing uploaded yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {documents.map((doc) => {
                const selected = activeDocument?.id === doc.id;
                return (
                  <li key={doc.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setActiveDocument(doc)}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setActiveDocument(doc)}
                      aria-pressed={selected}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                        selected ? 'border-accent bg-accent-soft/60' : 'border-rule-strong hover:bg-soft'
                      }`}
                    >
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${selected ? 'bg-accent text-paper' : 'bg-soft text-mute'}`}>
                        <FileText className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">{name(doc)}</p>
                        <p className="font-mono text-[11px] text-faint">
                          {Math.max(1, Math.round((doc.file_size || 0) / 1024))} KB{selected ? ' · in use' : ''}
                        </p>
                      </div>
                      {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" aria-label="Selected" />}
                      {confirmId === doc.id ? (
                        <span className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => {
                              deleteDocumentFile(doc.id);
                              setConfirmId(null);
                            }}
                            className="rounded-md bg-bad px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            Delete
                          </button>
                          <button onClick={() => setConfirmId(null)} className="rounded-md p-1 text-mute hover:text-ink" aria-label="Keep it">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmId(doc.id);
                          }}
                          className="shrink-0 rounded-md p-1.5 text-faint hover:bg-bad-soft hover:text-bad"
                          aria-label={`Delete ${name(doc)}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-rule bg-soft/60 px-6 py-4">
          <span className="truncate text-xs text-mute">{activeDocument ? `Using ${name(activeDocument)}` : 'No document selected'}</span>
          <button onClick={onClose} className="btn-primary px-4 py-2">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
