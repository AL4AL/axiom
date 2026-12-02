/**
 * web_fetch tool — fetch + regex extraction, no DOM parser.
 * Caps 10000 chars, timeout 15000ms. fetch-only, no deps.
 */

/**
 * @param {{url: string, maxChars?: number, timeoutMs?: number}} input
 * @param {{fetch?: Function}} [context]
 * @returns {Promise<{ok: boolean, result?: string, error?: string, truncated?: boolean}>}
 */
async function execute(input, context) {
  const targetUrl = input?.url;
  if (!targetUrl) return { ok: false, error: 'url is required' };
  const maxChars = Math.min(100000, Math.max(500, input.maxChars ?? 10000));
  const timeoutMs = input.timeoutMs ?? 15000;
  const fetchFn = context?.fetch ?? globalThis.fetch;
  try {
    const text = await fetchWithTimeout(fetchFn, targetUrl, timeoutMs);
    const extracted = extractText(text);
    const truncated = extracted.length > maxChars;
    return { ok: true, result: extracted.slice(0, maxChars), truncated };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'fetch-failed' };
  }
}

/**
 * @param {Function} fetchFn
 * @param {string} url
 * @param {number} timeoutMs
 * @returns {Promise<string>}
 */
function fetchWithTimeout(fetchFn, url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetchFn(url, { signal: controller.signal })
    .then(/** @param {{text: Function}} res */ (res) => res.text())
    .finally(() => clearTimeout(timer));
}

/**
 * @param {string} html
 * @returns {string}
 */
function extractText(html) {
  const withoutScripts = html.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  const withoutStyles = withoutScripts.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const withoutTags = withoutStyles.replace(/<[^>]+>/g, ' ');
  return withoutTags.replace(/\s+/g, ' ').trim();
}

module.exports = { execute, extractText };
