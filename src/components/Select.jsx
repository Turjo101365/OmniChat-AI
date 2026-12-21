import React from 'react';
import { ChevronDown } from 'lucide-react';

// A styled native <select>: keeps keyboard and screen-reader behaviour for free.
export default function Select({ label, value, onChange, children, leading, className = '', selectClassName = '', title }) {
  return (
    <label className={`relative inline-flex shrink-0 items-center ${className}`} title={title}>
      <span className="sr-only">{label}</span>
      {leading && <span className="pointer-events-none absolute left-3 flex items-center">{leading}</span>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`field w-full min-w-0 cursor-pointer appearance-none truncate py-1.5 pr-8 text-sm font-medium ${
          leading ? 'pl-7' : 'pl-3'
        } ${selectClassName}`}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-faint" />
    </label>
  );
}
