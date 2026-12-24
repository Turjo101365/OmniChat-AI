import { STEPS } from './homeContent';
import { SectionHead } from './SectionHead';

/** The section that explains how cited answers work. */
export function HowItWorks() {
  return (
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
  );
}
