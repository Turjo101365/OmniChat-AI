import { ArrowRight, Github } from 'lucide-react';
import { Link } from 'react-router-dom';
import { REPO_URL } from '../Navbar';
import { SampleChat } from './SampleChat';

/** The opening section of the home page. */
export function Hero() {
  return (
    <section className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-10 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:pb-28 lg:pt-20">
        <div className="animate-rise">
          <p className="inline-flex items-center rounded-md border border-ink/70 px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.14em] text-ink">
            Multi-provider chat · LangChain.js RAG
          </p>
          <h1 className="mt-6 font-display text-[44px] font-semibold leading-[1.02] tracking-[-0.025em] text-ink sm:text-6xl lg:text-[68px]">
            One chat window.
            <br />
            Any model.
            <br />
            <span className="italic text-accent">Your documents.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-mute">
            Talk to OpenRouter, Hugging Face, Botpress or a LangGraph agent from one place. Provider keys stay on the
            server, and answers about your files cite the page they came from.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link to="/chat" className="btn-primary group px-5 py-3">
              Start chatting
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="btn-ghost px-5 py-3">
              <Github className="h-4 w-4" />
              View the source
            </a>
          </div>
          <dl className="mt-10 grid max-w-md grid-cols-3 gap-6 border-t border-rule pt-6">
            {[
              ['4', 'providers'],
              ['Top 4', 'chunks per answer'],
              ['MIT', 'licence'],
            ].map(([value, name]) => (
              <div key={name} className="flex flex-col-reverse">
                <dt className="mt-0.5 text-xs text-mute">{name}</dt>
                <dd className="font-display text-2xl font-semibold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="animate-rise [animation-delay:120ms]">
          <SampleChat />
        </div>
      </section>
  );
}
