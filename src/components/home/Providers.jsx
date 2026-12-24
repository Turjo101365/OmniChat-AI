import { PROVIDER_CARDS } from './homeContent';
import { SectionHead, StatusPill } from './SectionHead';
import { getProviderBadgeInfo } from '../../utils/helpers';

/** The section with the AI providers and whether each is ready. */
export function Providers({ isReady }) {
  return (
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
  );
}
