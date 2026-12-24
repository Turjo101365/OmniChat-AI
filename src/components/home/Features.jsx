import { FEATURES, STACK } from './homeContent';
import { SectionHead } from './SectionHead';

/** The section with the features. */
export function Features() {
  return (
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
  );
}
