import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Github } from 'lucide-react';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import { useChat } from '../hooks/useChat';
import { getProviderBadgeInfo } from '../utils/helpers';

export const REPO_URL = 'https://github.com/Turjo101365/OmniChat-AI';

const links = [
  { to: '/', label: 'Overview', end: true },
  { to: '/chat', label: 'Chat' },
];

export default function Navbar() {
  const { providers, selectedProvider } = useChat();
  const badge = getProviderBadgeInfo(selectedProvider);
  const ready = providers.find((p) => p.id === selectedProvider)?.configured;
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-30 border-b transition-colors ${
        scrolled ? 'border-rule bg-paper/85 backdrop-blur-md' : 'border-transparent bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Logo hideWordmarkOnMobile />

        {/* Pill navigation */}
        <nav aria-label="Main" className="flex items-center gap-1 rounded-full border border-rule-strong bg-panel/80 p-1 shadow-card">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                `rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                  isActive ? 'bg-ink text-paper' : 'text-mute hover:text-ink'
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {providers.length > 0 && (
            <span className="hidden items-center gap-2 rounded-full border border-rule-strong bg-panel px-3 py-1.5 text-xs text-mute md:inline-flex">
              <span className={`h-1.5 w-1.5 rounded-full ${ready ? 'bg-ok' : 'bg-warn'}`} />
              <span className="font-medium text-ink">{badge.short}</span>
              <span>{ready ? 'ready' : 'needs a key'}</span>
            </span>
          )}
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Source code on GitHub"
            className="hidden h-9 w-9 items-center justify-center rounded-full border border-rule-strong bg-panel text-mute transition hover:border-ink/30 hover:text-ink sm:inline-flex"
          >
            <Github className="h-4 w-4" />
          </a>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
