import React from 'react';
import { Link } from 'react-router-dom';
import { MessagesSquare } from 'lucide-react';

export function Mark({ size = 'md' }) {
  const box = size === 'lg' ? 'w-14 h-14 rounded-2xl' : size === 'sm' ? 'w-7 h-7 rounded-lg' : 'w-9 h-9 rounded-xl';
  const icon = size === 'lg' ? 'w-7 h-7' : size === 'sm' ? 'w-3.5 h-3.5' : 'w-[18px] h-[18px]';
  return (
    <span className={`mark-tile ${box} inline-flex shrink-0 items-center justify-center text-white`} aria-hidden="true">
      <MessagesSquare className={icon} strokeWidth={1.9} />
    </span>
  );
}

export default function Logo({ to = '/', compact = false, hideWordmarkOnMobile = false }) {
  return (
    <Link to={to} className="group inline-flex items-center gap-2.5 rounded-xl" aria-label="OmniChat AI home">
      <span className="transition-transform group-hover:-rotate-3">
        <Mark />
      </span>
      {!compact && (
        <span className={`items-baseline gap-1.5 ${hideWordmarkOnMobile ? 'hidden sm:flex' : 'flex'}`}>
          <span className="font-display text-[19px] font-semibold tracking-tight text-ink">OmniChat</span>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-accent">AI</span>
        </span>
      )}
    </Link>
  );
}
