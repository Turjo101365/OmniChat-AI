import { ArrowRight, FileText } from 'lucide-react';
import { Mark } from '../Logo';

// An illustration of a cited answer. It is labelled as one on screen.
export function SampleChat() {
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
