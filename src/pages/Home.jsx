import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Database } from 'lucide-react';
import Navbar, { REPO_URL } from '../components/Navbar';
import Logo from '../components/Logo';
import { useChat } from '../hooks/useChat';
import { SectionHead } from '../components/home/SectionHead';
import { STEPS, FEATURES, STACK } from '../components/home/homeContent';
import { Hero } from '../components/home/Hero.jsx';
import { Providers } from '../components/home/Providers.jsx';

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
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <SectionHead
          label="Document Q&A"
          title="How a cited answer is made"
          text="Switch to LangChain mode, pick the RAG task and upload a file. Three steps run on the server."
        />
        <ol className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-rule-strong bg-rule-strong md:grid-cols-3">
          {STEPS.map(({ n, Icon, title, text }) => (
            <li key={n} className="bg-panel p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm text-accent">{n}</span>
                <Icon className="h-5 w-5 text-faint" strokeWidth={1.8} />
              </div>
              <h3 className="mt-6 font-display text-xl font-semibold text-ink">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-mute">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Features */}
      <section className="border-t border-rule bg-panel/60">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <SectionHead label="Under the hood" title="Built to run, not only to demo" />
          <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ Icon, title, text }) => (
              <div key={title} className="border-t border-rule-strong pt-5">
                <Icon className="h-5 w-5 text-accent" strokeWidth={1.8} />
                <h3 className="mt-4 text-base font-semibold text-ink">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-mute">{text}</p>
              </div>
            ))}
          </div>

          <div className="mt-14 flex flex-wrap items-center gap-2">
            <span className="label mr-2">Stack</span>
            {STACK.map((s) => (
              <span key={s} className="rounded-md border border-rule-strong bg-panel px-2.5 py-1 font-mono text-xs text-ink">
                {s}
              </span>
            ))}
          </div>
        </div>
      </section>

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
