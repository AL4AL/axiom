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
 * @param {unknown} body - Parsed /models JSON body.
 * @returns {string[]} Model ids (capped at 100).
 */
function idsFrom(body) {
  const rec = /** @type {Record<string, unknown>} */ (body ?? {});
  const data = /** @type {Array<Record<string, unknown>>} */ (rec?.data ?? []);
  return data
    .map((entry) => String(entry.id ?? ''))
    .filter(Boolean)
    .slice(0, 100);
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
 * @returns {Promise<{ok: boolean, models?: string[], error?: string}>} Outcome.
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
  const models = idsFrom(body);
  if (models.length === 0) return { ok: false, error: 'No models returned.' };
  return { ok: true, models };
}

module.exports = { fetchProviderModels, idsFrom, modelsUrl };
