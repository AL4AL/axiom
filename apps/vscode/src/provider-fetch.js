const { getProvider, normalizeBaseUrl } = require('./provider-catalog');

/**
 * Fetches /models for one provider. OpenRouter, llama.cpp, and Ollama all
 * return the OpenAI-compatible { data: [{ id }] } shape, so one parser
 * serves all three. Pure with an injected fetch — no vscode, no deps.
 */

/**
 * @param {string} baseUrl - Provider base URL (may carry a trailing slash).
 * @returns {string} Models endpoint URL.
 */
function modelsUrl(baseUrl) {
  return `${normalizeBaseUrl(baseUrl)}/models`;
}

/**
 * @param {unknown} value - Raw pricing field (string or number).
 * @returns {number|null} Per-token price or null when missing.
 */
function priceOf(value) {
  const n = typeof value === 'string' || typeof value === 'number' ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : null;
}

/**
 * @param {unknown} value - Raw context length field.
 * @returns {number|null} Token count or null when missing.
 */
function contextOf(value) {
  return typeof value === 'number' && value > 0 ? Math.floor(value) : null;
}

/**
 * @param {unknown} entry - One /models entry.
 * @returns {{id: string, name: string, contextLength: number|null, promptPrice: number|null, completionPrice: number|null}|null} Model or null.
 */
function modelOf(entry) {
  const rec = /** @type {Record<string, unknown>} */ (entry ?? {});
  const id = String(rec.id ?? '').trim();
  if (!id) return null;
  const pricing = /** @type {Record<string, unknown>} */ (rec.pricing ?? {});
  return {
    id,
    name: String(rec.name ?? id),
    contextLength: contextOf(rec.context_length ?? rec.contextLength),
    promptPrice: priceOf(pricing.prompt),
    completionPrice: priceOf(pricing.completion),
  };
}

/**
 * Parses /models into rich model metadata (OpenRouter prices + context;
 * locals typically carry id only). Capped at 100 entries.
 * @param {unknown} body - Parsed /models JSON body.
 * @returns {Array<{id: string, name: string, contextLength: number|null, promptPrice: number|null, completionPrice: number|null}>} Models.
 */
function modelsFrom(body) {
  const rec = /** @type {Record<string, unknown>} */ (body ?? {});
  const data = /** @type {Array<Record<string, unknown>>} */ (rec?.data ?? []);
  /** @type {Array<{id: string, name: string, contextLength: number|null, promptPrice: number|null, completionPrice: number|null}>} */
  const out = [];
  for (const entry of data) {
    const model = modelOf(entry);
    if (model) out.push(model);
    if (out.length >= 100) break;
  }
  return out;
}

/**
 * @param {unknown} body - Parsed /models JSON body.
 * @returns {string[]} Model ids (capped at 100).
 */
function idsFrom(body) {
  return modelsFrom(body).map((model) => model.id);
}

/**
 * @param {number|undefined} ms - Timeout budget in ms.
 * @returns {object|undefined} Abort signal for fetch, or undefined.
 */
function timeoutSignal(ms) {
  if (typeof ms !== 'number' || ms <= 0) return undefined;
  const Ctor = /** @type {any} */ (globalThis.AbortSignal);
  return typeof Ctor?.timeout === 'function' ? Ctor.timeout(ms) : undefined;
}

/**
 * Fetches a provider's model list.
 * @param {{providerId?: string, baseUrl?: string, apiKey?: string, fetchImpl?: Function, timeoutMs?: number}} opts - Fetch options.
 * @returns {Promise<{ok: boolean, models?: Array<{id: string, name: string, contextLength: number|null, promptPrice: number|null, completionPrice: number|null}>, error?: string}>} Outcome.
 */
async function fetchProviderModels(opts) {
  const def = getProvider(opts?.providerId ?? 'openrouter');
  const apiKey = String(opts?.apiKey ?? '');
  if (def?.needsKey && !apiKey) return { ok: false, error: 'Save your API key first.' };
  const url = modelsUrl(opts?.baseUrl ?? def?.defaultBaseUrl ?? '');
  const signal = timeoutSignal(opts?.timeoutMs);
  const headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
  const fetchFn = /** @type {Function} */ (opts?.fetchImpl ?? globalThis.fetch);
  const res = /** @type {{ok?: boolean, json?: Function}|null} */ (
    await fetchFn(url, { headers, signal }).catch(() => null)
  );
  if (!res?.ok) return { ok: false, error: 'Fetch failed — check the key and connection.' };
  const body = res.json ? await res.json().catch(() => ({})) : {};
  const models = modelsFrom(body);
  if (models.length === 0) return { ok: false, error: 'No models returned.' };
  return { ok: true, models };
}

module.exports = { fetchProviderModels, idsFrom, modelsFrom, modelsUrl };
