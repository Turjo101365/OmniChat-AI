import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Github,
  KeyRound,
  History,
  Code2,
  Gauge,
  Network,
  Puzzle,
  FileText,
  Search,
  Quote,
  Database,
} from 'lucide-react';
import Navbar, { REPO_URL } from '../components/Navbar';
import Logo, { Mark } from '../components/Logo';
import { useChat } from '../hooks/useChat';
import { getProviderBadgeInfo } from '../utils/helpers';

const PROVIDER_CARDS = [
  {
    id: 'langgraph',
    text: 'A four-step agent: it classifies your message, retrieves from your documents when needed, writes, then refines the answer.',
    endpoint: '/api/langgraph/chat',
    always: true,
  },
  {
    id: 'openrouter',
    text: 'One gateway to GPT-4o, Claude, Gemini, DeepSeek and free open-weight models, with token use saved per message.',
    endpoint: '/api/chat/openrouter',
    key: 'OPENROUTER_API_KEY',
  },
  {
    id: 'huggingface',
    text: 'Hugging Face inference for Llama 3, Mistral, Qwen 2.5 and Phi models, called from the server.',
    endpoint: '/api/chat/huggingface',
    key: 'HF_API_KEY',
  },
  {
    id: 'botpress',
    text: 'Botpress Cloud bots with their own flows and knowledge base, in the same chat window.',
    endpoint: '/api/chat/botpress',
    key: 'BOTPRESS_BOT_ID',
  },
];

const STEPS = [
  {
    n: '01',
    Icon: FileText,
    title: 'Upload a file',
    text: 'PDF, TXT or Markdown. The text is split into 1,000-character chunks that overlap by 200, then indexed.',
  },
  {
    n: '02',
    Icon: Search,
    title: 'Ask a question',
    text: 'The four chunks closest to your question are pulled from the index and handed to the model you picked.',
  },
  {
    n: '03',
    Icon: Quote,
    title: 'Read the sources',
    text: 'The model may answer only from those chunks. Each answer lists the file and page it came from.',
  },
];

const FEATURES = [
  { Icon: KeyRound, title: 'Keys stay on the server', text: 'The browser only talks to the Express backend. Provider keys live in its environment, and errors are cleaned before they reach you.' },
  { Icon: History, title: 'History you can search', text: 'Conversations and messages are saved in MySQL, with search, rename and delete from the sidebar.' },
  { Icon: Network, title: 'LangGraph flow', text: 'Classifier, retriever, generator and refiner run as a graph, and the state of each thread can be inspected.' },
  { Icon: Code2, title: 'Markdown and code', text: 'Tables, lists and fenced code render properly, and every code block has its own copy button.' },
  { Icon: Gauge, title: 'Rate limits built in', text: 'Separate limits for the API and for chat keep one client from flooding the providers.' },
  { Icon: Puzzle, title: 'Room for more providers', text: 'Each provider is its own module behind a provider manager, so Gemini, Groq or Ollama can slot in beside them.' },
];

const STACK = ['React 18', 'Vite', 'Tailwind CSS', 'Express', 'LangChain.js', 'LangGraph', 'MySQL 8', 'LangSmith'];

function StatusPill({ ready, keyName }) {
  return ready ? (
    <span className="chip border-ok/25 bg-ok-soft text-ok">
      <span className="h-1.5 w-1.5 rounded-full bg-ok" />
      Ready
    </span>
  ) : (
    <span className="chip border-warn/25 bg-warn-soft text-warn" title={keyName ? `Set ${keyName} on the server` : undefined}>
      <span className="h-1.5 w-1.5 rounded-full bg-warn" />
      Needs a key
    </span>
  );
}

// An illustration of a cited answer. It is labelled as one on screen.
function SampleChat() {
  return (
    <figure className="relative">
      <div className="absolute -inset-3 -z-10 rounded-[28px] bg-accent/10 blur-2xl" aria-hidden="true" />
      <div className="overflow-hidden rounded-3xl border border-rule-strong bg-panel shadow-lift">
        <div className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3">
          <span className="label">Sample · RAG mode</span>
          <span className="chip truncate border-rule-strong bg-soft text-mute">
            <FileText className="h-3 w-3 shrink-0" /> vendor-agreement.pdf
          </span>
        </div>

        <div className="space-y-5 px-5 py-6">
          <div className="flex justify-end">
            <p className="max-w-[85%] rounded-2xl rounded-br-md bg-bubble px-4 py-2.5 text-sm text-bubble-ink">
              How long do we have to ask for a refund?
            </p>
          </div>

          <div className="flex gap-3">
            <Mark size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-6 text-ink">
                You have <strong>30 days</strong> from delivery to ask for a refund
                <sup className="ml-0.5 font-mono text-[10px] text-accent">[1]</sup>. Approved refunds are paid within 14
                business days<sup className="ml-0.5 font-mono text-[10px] text-accent">[2]</sup>.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {[3, 4].map((page, i) => (
                  <span key={page} className="chip border-accent/25 bg-accent-soft text-accent-ink">
                    <span className="font-mono">[{i + 1}]</span> vendor-agreement.pdf · p.{page}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-rule bg-soft/60 px-5 py-3">
          <div className="flex items-center justify-between rounded-xl border border-rule-strong bg-panel px-3.5 py-2.5 text-sm text-faint">
            Ask about your documents…
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-ink text-paper">
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center font-mono text-[11px] text-faint">
        Illustration. Real answers depend on the file you upload.
      </figcaption>
    </figure>
  );
}

function SectionHead({ label, title, text }) {
  return (
    <div className="max-w-2xl">
      <p className="label !text-accent">{label}</p>
      <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{title}</h2>
      {text && <p className="mt-3 text-base leading-7 text-mute">{text}</p>}
    </div>
  );
}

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

      {/* Providers */}
      <section className="relative border-t border-rule bg-panel/60">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <SectionHead
            label="Providers"
            title="Pick a provider for each conversation"
            text="The status on each card is read from your server, so you can see which keys are set."
          />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PROVIDER_CARDS.map((card) => {
              const info = getProviderBadgeInfo(card.id);
              const Icon = info.Icon;
              return (
                <article
                  key={card.id}
                  className="flex flex-col rounded-2xl border border-rule-strong bg-panel p-5 transition hover:-translate-y-0.5 hover:shadow-card"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-rule bg-soft text-ink">
                      <Icon className="h-5 w-5" strokeWidth={1.8} />
                    </span>
                    <StatusPill ready={card.always || isReady(card.id)} keyName={card.key} />
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-ink">{info.label}</h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-mute">{card.text}</p>
                  <p className="mt-5 border-t border-rule pt-3 font-mono text-[11px] text-faint">{card.endpoint}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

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
