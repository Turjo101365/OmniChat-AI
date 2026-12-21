/**
 * Records what each answer used and sums it up for the usage page.
 */
const db = require('../../config/database');
const { costFor } = require('./pricing');

async function record({
  userId,
  conversationId = null,
  provider,
  model,
  task = 'chat',
  inputTokens = 0,
  outputTokens = 0,
  estimated = false,
}) {
  try {
    const input = Math.max(0, Math.round(inputTokens || 0));
    const output = Math.max(0, Math.round(outputTokens || 0));
    const cost = costFor({ provider, model, inputTokens: input, outputTokens: output });
    await db.query(
      `INSERT INTO usage_logs (user_id, conversation_id, provider, model, input_tokens, output_tokens, total_tokens, task, cost_usd, estimated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, conversationId, provider || 'unknown', String(model || 'default').slice(0, 100), input, output, input + output, task, cost, estimated ? 1 : 0]
    );
    return { inputTokens: input, outputTokens: output, totalTokens: input + output, costUsd: cost, estimated };
  } catch (err) {
    // Usage numbers must never break an answer
    console.warn('[Usage] could not record usage:', err.message);
    return null;
  }
}

function dayKey(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value).slice(0, 10) : d.toISOString().slice(0, 10);
}

/**
 * Totals for one user over the last `days` days: overall, per day (every day
 * present, zero when unused), per model and per task.
 */
async function summary(userId, days = 30) {
  const span = Math.min(Math.max(parseInt(days, 10) || 30, 1), 365);
  const since = new Date(Date.now() - (span - 1) * 86400000);
  since.setUTCHours(0, 0, 0, 0);

  const rows = await db.query(
    `SELECT provider, model, task, input_tokens, output_tokens, total_tokens, cost_usd, estimated, created_at
     FROM usage_logs WHERE user_id = ? AND created_at >= ? ORDER BY created_at ASC`,
    [userId, since]
  );

  const totals = { requests: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0, costUsd: 0, unpricedRequests: 0, estimatedRequests: 0 };
  const byDay = new Map();
  for (let i = 0; i < span; i++) {
    const key = new Date(since.getTime() + i * 86400000).toISOString().slice(0, 10);
    byDay.set(key, { date: key, requests: 0, totalTokens: 0, costUsd: 0 });
  }
  const byModel = new Map();
  const byTask = new Map();

  for (const r of rows) {
    const cost = r.cost_usd === null || r.cost_usd === undefined ? null : Number(r.cost_usd);
    const tokens = Number(r.total_tokens) || 0;
    totals.requests += 1;
    totals.inputTokens += Number(r.input_tokens) || 0;
    totals.outputTokens += Number(r.output_tokens) || 0;
    totals.totalTokens += tokens;
    if (cost === null) totals.unpricedRequests += 1;
    else totals.costUsd += cost;
    if (Number(r.estimated)) totals.estimatedRequests += 1;

    const day = byDay.get(dayKey(r.created_at));
    if (day) {
      day.requests += 1;
      day.totalTokens += tokens;
      day.costUsd += cost || 0;
    }

    const mKey = `${r.provider}|${r.model}`;
    const m = byModel.get(mKey) || { provider: r.provider, model: r.model, requests: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0, costUsd: 0, priced: true };
    m.requests += 1;
    m.inputTokens += Number(r.input_tokens) || 0;
    m.outputTokens += Number(r.output_tokens) || 0;
    m.totalTokens += tokens;
    if (cost === null) m.priced = false;
    else m.costUsd += cost;
    byModel.set(mKey, m);

    const t = byTask.get(r.task || 'chat') || { task: r.task || 'chat', requests: 0, totalTokens: 0 };
    t.requests += 1;
    t.totalTokens += tokens;
    byTask.set(t.task, t);
  }

  const round = (x) => Number(x.toFixed(6));
  totals.costUsd = round(totals.costUsd);
  return {
    days: span,
    since: since.toISOString(),
    totals,
    byDay: [...byDay.values()].map((d) => ({ ...d, costUsd: round(d.costUsd) })),
    byModel: [...byModel.values()].map((m) => ({ ...m, costUsd: m.priced ? round(m.costUsd) : null })).sort((a, b) => b.totalTokens - a.totalTokens),
    byTask: [...byTask.values()].sort((a, b) => b.requests - a.requests),
  };
}

module.exports = { record, summary };
