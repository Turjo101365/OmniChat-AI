import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useChat } from '../hooks/useChat';

export default function ErrorMessage() {
  const { error, clearError } = useChat();
  if (!error) return null;

  const lower = error.toLowerCase();
  const isMissingKey = lower.includes('not configured') || lower.includes('verify your');

  return (
    <div className="mx-auto mt-4 w-full max-w-3xl px-4 sm:px-6" role="alert">
      <div className="flex items-start gap-3 rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-sm animate-rise">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">That message didn’t go through</p>
          <p className="mt-0.5 break-words leading-6 text-mute">{error}</p>
          {isMissingKey && (
            <p className="mt-1.5 text-[13px] text-mute">
              Set the provider’s key in the server <code className="rounded bg-panel px-1 font-mono text-[12px] text-ink">.env</code>, restart the
              server, or pick another provider above.
            </p>
          )}
        </div>
        <button onClick={clearError} className="-m-1 rounded-md p-1 text-mute hover:bg-panel hover:text-ink" aria-label="Dismiss">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
