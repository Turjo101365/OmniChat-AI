import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Database } from 'lucide-react';
import Navbar, { REPO_URL } from '../components/Navbar';
import Logo from '../components/Logo';
import { useChat } from '../hooks/useChat';
import { Hero } from '../components/home/Hero.jsx';
import { Providers } from '../components/home/Providers.jsx';
import { HowItWorks } from '../components/home/HowItWorks.jsx';
import { Features } from '../components/home/Features.jsx';

export default function Home() {
  const { providers } = useChat();
  const isReady = (id) => providers.find((p) => p.id === id)?.configured;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-paper text-ink">
      {/* Hero background: the banner's grid and one soft indigo light */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[760px] overflow-hidden" aria-hidden="true">
        <div className="grid-field absolute inset-0" />
        <div className="absolute -top-40 right-[-10%] h-[520px] w-[520px] rounded-full bg-accent/10 blur-3xl" />
      </div>

      <Navbar />

      {/* Hero */}
      <Hero />

      {/* Providers */}
      <Providers isReady={isReady} />

      {/* How cited answers work */}
      <HowItWorks />

      {/* Features */}
      <Features />

      {/* Closing call to action */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-[#1f2059] px-6 py-14 text-center text-white sm:px-12">
          <div
            className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(to_right,#fff_1px,transparent_1px),linear-gradient(to_bottom,#fff_1px,transparent_1px)] [background-size:40px_40px]"
            aria-hidden="true"
          />
          <div className="relative">
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Bring a question and a file.</h2>
            <p className="mx-auto mt-3 max-w-lg text-base leading-7 text-white/75">
              Start with any provider. You can switch models in the middle of a conversation.
            </p>
            <Link to="/chat" className="btn mt-8 bg-white px-5 py-3 text-[#151635] hover:bg-white/90">
              Open the chat
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-rule">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 text-sm text-mute sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-4">
            <Logo />
            <span className="text-xs">MIT licence · by Tanmoy Chowdhury Turjo</span>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-5">
            <Link to="/chat" className="hover:text-ink">Chat</Link>
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="hover:text-ink">GitHub</a>
            <a href={`${REPO_URL}/blob/main/docs/DOCUMENTATION.md`} target="_blank" rel="noopener noreferrer" className="hover:text-ink">
              Docs
            </a>
            {import.meta.env.DEV && (
              <a href="http://localhost:8090" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-ink">
                <Database className="h-3.5 w-3.5" /> phpMyAdmin
              </a>
            )}
          </nav>
        </div>
      </footer>
    </div>
  );
}
