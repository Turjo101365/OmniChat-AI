import React from 'react';
import { useChat } from '../hooks/useChat';
import { getProviderBadgeInfo } from '../utils/helpers';
import { Mark } from './Logo';

export default function LoadingIndicator() {
  const { selectedProvider } = useChat();
  const badge = getProviderBadgeInfo(selectedProvider);

  return (
    <div className="flex gap-3 sm:gap-4 animate-rise" role="status" aria-live="polite">
      <Mark size="sm" />
      <div className="flex items-center gap-3 pt-1">
        <span className="flex items-center gap-1" aria-hidden="true">
          <span className="h-1.5 w-1.5 rounded-full bg-accent animate-blink" />
          <span className="h-1.5 w-1.5 rounded-full bg-accent animate-blink [animation-delay:150ms]" />
          <span className="h-1.5 w-1.5 rounded-full bg-accent animate-blink [animation-delay:300ms]" />
        </span>
        <span className="text-sm text-mute">{badge.label} is writing…</span>
      </div>
    </div>
  );
}
