import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import apiService from '../services/api';
import { useAuth } from '../context/AuthContext';

const RANGES = [7, 30, 90];

const compact = (n) =>
  new Intl.NumberFormat('en', { notation: n >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(n || 0);
const money = (n) => (n === null || n === undefined ? 'not priced' : n === 0 ? '$0' : n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`);
const shortDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function StatTile({ label, value, note }) {
  return (
    <div className="rounded-2xl border border-rule-strong bg-panel p-4 shadow-card">
      <p className="text-[13px] text-mute">{label}</p>
      <p className="mt-1 font-sans text-2xl font-semibold tracking-tight text-ink">{value}</p>
      {note && <p className="mt-1 text-[12px] text-faint">{note}</p>}
    </div>
  );
}

function niceMax(v) {
  if (v <= 0) return 4;
  const step = 10 ** Math.floor(Math.log10(v));
  const n = Math.ceil(v / step);
  return (n <= 2 ? 2 : n <= 4 ? 4 : n <= 5 ? 5 : 10) * step;
}

/** Tokens per day as columns, with a hover tooltip and a table view. */
function DailyChart({ days }) {
  const [hover, setHover] = useState(null);
  const [asTable, setAsTable] = useState(false);
  const max = niceMax(Math.max(...days.map((d) => d.totalTokens), 0));
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max];
  const H = 200;
  const gap = 2;

  return (
    <section className="rounded-2xl border border-rule-strong bg-panel p-5 shadow-card">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-ink">Tokens per day</h2>
          <p className="text-[13px] text-mute">Input and output tokens of every answer, UTC days</p>
        </div>
        <button onClick={() => setAsTable(!asTable)} className="btn-ghost px-3 py-1.5 text-xs" aria-pressed={asTable}>
          {asTable ? 'Show chart' : 'Show table'}
        </button>
      </div>

      {asTable ? (
        <div className="mt-4 max-h-[280px] overflow-y-auto">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 bg-panel text-left text-mute">
              <tr>
                <th className="py-1.5 font-medium">Day</th>
                <th className="py-1.5 text-right font-medium">Answers</th>
                <th className="py-1.5 text-right font-medium">Tokens</th>
                <th className="py-1.5 text-right font-medium">Cost</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.date} className="border-t border-rule">
                  <td className="py-1.5 text-ink">{shortDate(d.date)}</td>
                  <td className="py-1.5 text-right tabular-nums text-ink">{d.requests}</td>
                  <td className="py-1.5 text-right tabular-nums text-ink">{d.totalTokens.toLocaleString('en')}</td>
                  <td className="py-1.5 text-right tabular-nums text-ink">{money(d.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative mt-5 flex gap-2">
          <div className="relative w-10 shrink-0 text-right font-mono text-[10px] text-faint" style={{ height: H }}>
            {ticks.map((t) => (
              <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: H - (t / max) * H }}>
                {compact(t)}
              </span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1" style={{ height: H }} onMouseLeave={() => setHover(null)}>
            {ticks.map((t) => (
              <div key={t} className="absolute inset-x-0 h-px bg-rule" style={{ top: H - (t / max) * H }} aria-hidden="true" />
            ))}
            <div className="absolute inset-0 flex items-end" style={{ gap }} role="img" aria-label={`Tokens per day over ${days.length} days`}>
              {days.map((d, i) => {
                const h = d.totalTokens ? Math.max(2, (d.totalTokens / max) * H) : 0;
                return (
                  <div
                    key={d.date}
                    className="relative flex h-full flex-1 items-end justify-center"
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    tabIndex={0}
                    aria-label={`${shortDate(d.date)}: ${d.totalTokens} tokens, ${d.requests} answers`}
                  >
                    <div
                      className={`w-full max-w-[24px] rounded-t-[4px] transition-opacity ${hover === null || hover === i ? 'opacity-100' : 'opacity-50'} bg-accent`}
                      style={{ height: h }}
                    />
                  </div>
                );
              })}
            </div>
            {hover !== null && (
              <div
                className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-rule-strong bg-panel px-3 py-2 text-[12px] shadow-lift"
                style={{ left: `${((hover + 0.5) / days.length) * 100}%` }}
              >
                <p className="font-medium text-ink">{shortDate(days[hover].date)}</p>
                <p className="tabular-nums text-mute">
                  {days[hover].totalTokens.toLocaleString('en')} tokens · {days[hover].requests} answers · {money(days[hover].costUsd)}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
      {!asTable && (
        <div className="ml-12 mt-2 flex justify-between font-mono text-[10px] text-faint">
          <span>{shortDate(days[0].date)}</span>
          <span>{shortDate(days[days.length - 1].date)}</span>
        </div>
      )}
    </section>
  );
}

export default function Usage() {
  const { user, ready } = useAuth();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;
    setError(null);
    apiService
      .getUsage(days)
      .then((res) => !cancelled && setData(res.data))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [ready, user?.id, days]);

  const t = data?.totals;
  const costNote = useMemo(() => {
    if (!t) return null;
    if (t.unpricedRequests) return `${t.unpricedRequests} answer${t.unpricedRequests === 1 ? '' : 's'} from models with no known price`;
    return 'Free models count as $0';
  }, [t]);

  return (
    <div className="relative min-h-screen bg-paper text-ink">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] overflow-hidden" aria-hidden="true">
        <div className="grid-field absolute inset-0" />
      </div>
      <Navbar />
      <main className="relative mx-auto max-w-5xl px-4 pb-24 pt-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="label !text-accent">Usage</p>
            <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">Tokens and cost</h1>
            <p className="mt-2 max-w-xl text-[15px] leading-7 text-mute">
              What your answers used{user?.guest ? ' in this guest session' : ''}. Only you can see these numbers.
            </p>
          </div>
          <div role="radiogroup" aria-label="Time range" className="inline-flex rounded-full border border-rule-strong bg-panel p-1 shadow-card">
            {RANGES.map((r) => (
              <button
                key={r}
                role="radio"
                aria-checked={days === r}
                onClick={() => setDays(r)}
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${days === r ? 'bg-ink text-paper' : 'text-mute hover:text-ink'}`}
              >
                {r} days
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-8 rounded-lg border border-bad/25 bg-bad-soft px-3 py-2 text-[13px] text-bad">
            {error}
          </p>
        )}

        {!data && !error && <p className="mt-10 text-mute">Loading…</p>}

        {data && t.requests === 0 && (
          <div className="mt-10 rounded-2xl border border-dashed border-rule-strong bg-panel/70 p-8 text-center">
            <p className="font-display text-xl font-semibold">No answers in the last {days} days</p>
            <p className="mt-2 text-[14px] text-mute">Ask something in the chat and it shows up here.</p>
            <Link to="/chat" className="btn-primary mt-5">Open chat</Link>
          </div>
        )}

        {data && t.requests > 0 && (
          <>
            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatTile label="Answers" value={t.requests.toLocaleString('en')} />
              <StatTile label="Input tokens" value={compact(t.inputTokens)} />
              <StatTile label="Output tokens" value={compact(t.outputTokens)} />
              <StatTile label="Cost" value={money(t.costUsd)} note={costNote} />
            </div>
            {t.estimatedRequests > 0 && (
              <p className="mt-3 text-[12px] text-faint">
                {t.estimatedRequests} of {t.requests} answers came from a provider that reported no token counts, so those are estimated at four characters per token.
              </p>
            )}

            <div className="mt-6">
              <DailyChart days={data.byDay} />
            </div>

            <section className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
              <div className="overflow-x-auto rounded-2xl border border-rule-strong bg-panel p-5 shadow-card">
                <h2 className="font-display text-xl font-semibold">By model</h2>
                <table className="mt-3 w-full min-w-[520px] text-[13px]">
                  <thead className="text-left text-mute">
                    <tr>
                      <th className="py-1.5 font-medium">Model</th>
                      <th className="py-1.5 text-right font-medium">Answers</th>
                      <th className="py-1.5 text-right font-medium">Input</th>
                      <th className="py-1.5 text-right font-medium">Output</th>
                      <th className="py-1.5 text-right font-medium">Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byModel.map((m) => (
                      <tr key={`${m.provider}|${m.model}`} className="border-t border-rule">
                        <td className="py-2 pr-2">
                          <span className="block max-w-[16rem] truncate font-mono text-[12px] text-ink">{m.model}</span>
                          <span className="text-[11px] text-faint">{m.provider}</span>
                        </td>
                        <td className="py-2 text-right tabular-nums">{m.requests}</td>
                        <td className="py-2 text-right tabular-nums">{compact(m.inputTokens)}</td>
                        <td className="py-2 text-right tabular-nums">{compact(m.outputTokens)}</td>
                        <td className="py-2 text-right tabular-nums">{money(m.costUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="rounded-2xl border border-rule-strong bg-panel p-5 shadow-card">
                <h2 className="font-display text-xl font-semibold">By task</h2>
                <ul className="mt-3 space-y-3">
                  {data.byTask.map((task) => {
                    const share = task.requests / t.requests;
                    return (
                      <li key={task.task}>
                        <div className="flex justify-between text-[13px]">
                          <span className="text-ink">{task.task}</span>
                          <span className="tabular-nums text-mute">{task.requests}</span>
                        </div>
                        <div className="mt-1 h-2 rounded-full bg-soft" aria-hidden="true">
                          <div className="h-2 rounded-full bg-accent" style={{ width: `${Math.max(share * 100, 2)}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
