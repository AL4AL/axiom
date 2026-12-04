/**
 * Single OpenAI-compatible adapter (Phase 2).
 * fetch-only (VS Code proxy patched), no http2, no deps.
 * Streaming SSE parsed into internal deltas; errors classified transient/config.
 */

/**
 * @typedef {{baseUrl: string, apiKey: string, modelId: string, messages: Array<object>, tools: Array<object>, options?: object, cacheConfig?: object, provider?: string, webSearch?: {engine?: string, maxResults?: number}, fetch?: Function}} StreamInput
 */

const headersBase = {
  'Content-Type': 'application/json',
  'HTTP-Referer': 'https://github.com/AL4AL/axiom',
  'X-Title': 'Axiom',
};

/**
 * @param {string} text
 * @returns {number} seconds for ttl strings like 5m/1h
 */
function parseTTL(text) {
  const match = /^(\d+)([mh])$/.exec(typeof text === 'string' ? text : '');
  if (!match) return 300;
  const value = Number.parseInt(match[1], 10);
  return match[2] === 'h' ? value * 3600 : value * 60;
}

/**
 * @param {StreamInput} input
 * @returns {object} request body for chat completions
 */
function buildRequest(input) {
  const body = /** @type {Record<string, unknown>} */ ({
    model: input.modelId,
    messages: input.messages ?? [],
    stream: true,
  });
  if (input.tools?.length) body.tools = input.tools;
  if (input.options) Object.assign(body, input.options);
  if (input.webSearch && input.baseUrl?.includes('openrouter.ai')) {
    body.plugins = [
      {
        id: 'web_search',
        engine: input.webSearch.engine ?? 'auto',
        max_results: input.webSearch.maxResults ?? 10,
      },
    ];
  }
  return body;
}

/**
 * @param {StreamInput} input
 * @returns {Record<string, string>}
 */
function buildHeaders(input) {
  /** @type {Record<string, string>} */
  const headers = { ...headersBase, Authorization: `Bearer ${input.apiKey ?? ''}` };
  const cache = /** @type {Record<string, unknown>} */ (input.cacheConfig ?? {});
  if (input.provider === 'openrouter' && cache.enabled) {
    headers['X-OpenRouter-Cache'] = 'true';
    if (typeof cache.ttl === 'string')
      headers['X-OpenRouter-Cache-TTL'] = String(parseTTL(cache.ttl));
  }
  return headers;
}

/**
 * @param {unknown} error
 * @returns {{ok: boolean, retryable: boolean, reason: string}}
 */
function classifyError(error) {
  const status = /** @type {Record<string, unknown>} */ (error)?.status;
  const message = error instanceof Error ? error.message : String(error ?? '');
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return { ok: false, retryable: true, reason: `transient:${message}` };
  }
  if (status === 401 || status === 402 || status === 404 || status === 400) {
    return { ok: false, retryable: false, reason: `config:${message}` };
  }
  const transient =
    /timeout|socket|fetch failed|ECONN|EAI_AGAIN|terminated|abort|UND_ERR|premature|ECONNRESET|EPIPE|other side closed/i.test(
      message
    );
  return {
    ok: false,
    retryable: transient,
    reason: transient ? `transient:${message}` : `config:${message}`,
  };
}

/**
 * Parses one SSE data line into internal deltas.
 * @param {string} line
 * @returns {Array<object>}
 */
function parseSseLine(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) return [];
  const payload = trimmed.slice(5).trim();
  if (payload === '[DONE]') return [];
  try {
    const chunk = JSON.parse(payload);
    return toDeltas(chunk);
  } catch {
    return [];
  }
}

/**
 * @param {Record<string, unknown>} chunk
 * @returns {Array<object>}
 */
function toDeltas(chunk) {
  const choices = /** @type {Array<Record<string, unknown>>} */ (chunk.choices ?? []);
  const deltas = [];
  const first = choices[0];
  const delta = /** @type {Record<string, unknown>} */ (first?.delta ?? {});
  if (typeof delta.content === 'string' && delta.content) {
    deltas.push({ type: 'TEXT_DELTA', text: delta.content });
  }
  const calls = /** @type {Array<Record<string, unknown>>} */ (delta.tool_calls ?? []);
  for (const call of calls) {
    deltas.push({ type: 'TOOL_CALL', toolCall: call });
  }
  return deltas;
}

module.exports = { buildHeaders, buildRequest, classifyError, parseSseLine, parseTTL, toDeltas };
