/**
 * Model prices, in US dollars per million tokens.
 *
 * Sources, in order:
 *   1. MODEL_PRICES, a JSON object such as {"openai/gpt-4o": [2.5, 10]}
 *      (input and output price per million tokens)
 *   2. prices OpenRouter publishes with its model list, remembered whenever
 *      the app lists OpenRouter models
 *   3. model ids ending in ":free" cost nothing
 * Anything else has an unknown price, shown as "not priced" rather than $0.
 */
const openRouterPrices = new Map();

function envPrices() {
  try {
    const parsed = JSON.parse(process.env.MODEL_PRICES || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    return {};
  }
}

/** Called with OpenRouter's /models data (prices there are per token, as strings). */
function rememberOpenRouterPricing(models = []) {
  for (const m of models) {
    const p = m && m.pricing;
    if (!m?.id || !p) continue;
    const input = parseFloat(p.prompt);
    const output = parseFloat(p.completion);
    if (Number.isFinite(input) && Number.isFinite(output) && input >= 0 && output >= 0) {
      openRouterPrices.set(m.id, { input: input * 1e6, output: output * 1e6 });
    }
  }
}

/** { input, output } per million tokens, or null when unknown. */
function priceFor(provider, model) {
  const id = String(model || '');
  const fromEnv = envPrices()[id];
  if (Array.isArray(fromEnv) && fromEnv.length === 2) return { input: Number(fromEnv[0]), output: Number(fromEnv[1]) };
  if (fromEnv && typeof fromEnv === 'object') return { input: Number(fromEnv.input), output: Number(fromEnv.output) };
  if (id.endsWith(':free')) return { input: 0, output: 0 };
  if (openRouterPrices.has(id)) return openRouterPrices.get(id);
  return null;
}

/** Cost in US dollars, or null when the model's price is unknown. */
function costFor({ provider, model, inputTokens = 0, outputTokens = 0 }) {
  const price = priceFor(provider, model);
  if (!price || !Number.isFinite(price.input) || !Number.isFinite(price.output)) return null;
  return Number(((inputTokens * price.input + outputTokens * price.output) / 1e6).toFixed(6));
}

module.exports = { rememberOpenRouterPricing, priceFor, costFor };
