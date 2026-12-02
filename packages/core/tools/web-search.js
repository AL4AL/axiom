/**
 * web_search local fallback (Brave / DuckDuckGo / auto).
 * Provider-executed path lives in adapter; this is fallback only.
 */

const https = require('node:https');

/**
 * @param {{query: string, maxResults?: number, source?: string, braveApiKey?: string}} input
 * @param {{fetch?: Function}} [context]
 * @returns {Promise<{ok: boolean, result?: string, error?: string}>}
 */
async function execute(input, context) {
  const query = input?.query;
  if (!query) return { ok: false, error: 'query is required' };
  const maxResults = Math.min(25, Math.max(1, input.maxResults ?? 10));
  let source = input.source ?? 'auto';
  if (source === 'auto') source = input.braveApiKey ? 'brave' : 'duckduckgo';
  if (source === 'brave') return searchBrave(query, maxResults, input.braveApiKey ?? '', context);
  return searchDuckDuckGo(query, maxResults, context);
}

/**
 * @param {string} query
 * @param {number} maxResults
 * @param {string} apiKey
 * @param {{fetch?: Function}} [context]
 * @returns {Promise<{ok: boolean, result?: string, error?: string}>}
 */
async function searchBrave(query, maxResults, apiKey, context) {
  if (!apiKey) return { ok: false, error: 'braveApiKey is required' };
  const fetchFn = context?.fetch ?? globalThis.fetch;
  try {
    const url = `https://search.brave.com/api/result?count=${maxResults}&q=${encodeURIComponent(query)}`;
    const res = await fetchFn(url, { headers: { 'X-Subscription-Token': apiKey } });
    if (!res.ok) return { ok: false, error: `brave:${res.status}` };
    const data = await res.json();
    return { ok: true, result: formatBrave(data, maxResults) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'brave-failed' };
  }
}

/**
 * @param {object} data
 * @param {number} maxResults
 * @returns {string}
 */
function formatBrave(data, maxResults) {
  const record = /** @type {Record<string, unknown>} */ (data);
  const results = /** @type {Array<Record<string, string>>} */ (record.results ?? []);
  return formatList(results.slice(0, maxResults));
}

/**
 * @param {string} query
 * @param {number} maxResults
 * @param {{fetch?: Function}} [context]
 * @returns {Promise<{ok: boolean, result?: string, error?: string}>}
 */
async function searchDuckDuckGo(query, maxResults, context) {
  const fetchFn = context?.fetch ?? fetchDdg;
  try {
    const url = `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`;
    const text = await fetchFn(url);
    return { ok: true, result: parseDdg(text, maxResults) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'duckduckgo-failed' };
  }
}

/**
 * @param {string} url
 * @returns {Promise<string>}
 */
function fetchDdg(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => resolve(data));
      })
      .on('error', reject);
  });
}

/**
 * @param {string} html
 * @param {number} maxResults
 * @returns {string}
 */
function parseDdg(html, maxResults) {
  const matches = [...html.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)];
  const items = matches
    .filter((entry) => entry[1].startsWith('http'))
    .slice(0, maxResults)
    .map((entry) => ({ url: entry[1], title: entry[2] }));
  return formatList(items);
}

/**
 * @param {Array<{title?: string, url?: string, snippet?: string}>} items
 * @returns {string}
 */
function formatList(items) {
  if (items.length === 0) return 'No results.';
  return items.map((item) => `- ${item.title ?? ''}\n  ${item.url ?? ''}`).join('\n');
}

module.exports = { execute, formatList, parseDdg };
