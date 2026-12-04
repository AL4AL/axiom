/** Real streaming call for role router (fetch-only). Deps injected for tests. */
const { buildHeaders, buildRequest, classifyError, parseSseLine } = require('./openai-compatible');
/** @typedef {{provider: string, modelId: string, temperature?: number, maxTokens?: number|null, effort?: string|null}} Profile
 * @typedef {{messages?: Array<object>, tools?: Array<object>, systemPrompt?: string, temperature?: number, options?: object}} StreamRequest
 * @typedef {{ok: boolean, status: number, body?: unknown, text?: Function}} FetchResponse */
/** @param {Array<object>} tools @returns {Array<object>} */
function asOpenAiTools(tools) {
  return (tools ?? []).map((tool) => {
    const item = /** @type {{name?: string, description?: string, inputSchema?: object}} */ (tool);
    return {
      type: 'function',
      function: {
        name: item.name ?? 'unknown',
        description: item.description ?? '',
        parameters: item.inputSchema ?? { type: 'object', properties: {} },
      },
    };
  });
}
/** @param {{provider?: string, modelId?: string, temperature?: number, maxTokens?: number|null, effort?: string|null}} profile @param {{messages?: Array<object>, tools?: Array<object>, systemPrompt?: string, temperature?: number, options?: object}} request @param {string} apiKey @param {string} baseUrl @returns {{baseUrl: string, modelId: string, messages: Array<object>, tools: Array<object>, apiKey: string, provider: string, options?: object}} */
function buildStreamInput(profile, request, apiKey, baseUrl) {
  /** @type {Array<object>} */
  const base = request?.messages ?? [];
  const first = /** @type {{role?: string, content?: string}|undefined} */ (base[0]);
  const hasSys = first?.role === 'system' && first?.content === request?.systemPrompt;
  const sys =
    typeof request?.systemPrompt === 'string' && request.systemPrompt && !hasSys
      ? [{ role: 'system', content: request.systemPrompt }]
      : [];
  /** @type {Record<string, unknown>} */
  const options = { ...(request?.options ?? {}) };
  const temp =
    typeof request?.temperature === 'number' ? request.temperature : profile?.temperature;
  if (typeof temp === 'number' && Number.isFinite(temp)) options.temperature = temp;
  if (typeof profile?.maxTokens === 'number' && Number.isFinite(profile.maxTokens))
    options.max_tokens = profile.maxTokens;
  // Reasoning effort is a cloud reasoning feature; local servers are skipped.
  if (
    profile?.provider === 'openrouter' &&
    typeof profile?.effort === 'string' &&
    ['low', 'medium', 'high'].includes(profile.effort)
  )
    options.reasoning_effort = profile.effort;
  return {
    baseUrl,
    modelId: profile?.modelId ?? 'gpt-4o-mini',
    messages: [...sys, ...base],
    tools: asOpenAiTools(request?.tools ?? []),
    apiKey,
    provider: profile?.provider ?? 'openrouter',
    options,
  };
}
/** @param {Array<object>} deltas @param {string} text @param {Map<number, {id: string, name: string, args: string}>} calls @returns {string} */
function applyDeltas(deltas, text, calls) {
  let next = text;
  for (const delta of deltas ?? []) {
    const item = /** @type {{text?: string, toolCall?: object}} */ (delta);
    if (typeof item.text === 'string') next += item.text;
    const call =
      /** @type {{index?: number, id?: string, function?: {name?: string, arguments?: string}}} */ (
        item.toolCall ?? {}
      );
    if (call.function) {
      const index = typeof call.index === 'number' ? call.index : 0;
      const slot = calls.get(index) ?? { id: '', name: '', args: '' };
      slot.id = call.id ?? slot.id;
      slot.name = call.function.name ?? slot.name;
      slot.args += call.function.arguments ?? '';
      calls.set(index, slot);
    }
  }
  return next;
}
/** @param {Map<number, {id: string, name: string, args: string}>} calls @returns {Array<{id: string, tool: string, input: object}>} */
function finishToolCalls(calls) {
  /** @type {Array<{id: string, tool: string, input: object}>} */
  const out = [];
  for (const slot of calls.values()) {
    let input = {};
    try {
      input = slot.args ? /** @type {object} */ (JSON.parse(slot.args)) : {};
    } catch {
      input = { _raw: slot.args };
    }
    out.push({ id: slot.id, tool: slot.name || 'unknown', input });
  }
  return out;
}
/** @param {object} chunk @returns {{inputTokens: number, outputTokens: number}|null} */
function usageOf(chunk) {
  const usage = /** @type {{prompt_tokens?: number, completion_tokens?: number}} */ (
    /** @type {Record<string, unknown>} */ (chunk).usage ?? {}
  );
  if (typeof usage.prompt_tokens !== 'number') return null;
  return { inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens ?? 0 };
}
/** @param {{fetch?: Function, getApiKey?: Function, onDelta?: Function}} [deps] @returns {Function} */
function createCallStream(deps) {
  const fetchImpl = deps?.fetch ?? globalThis.fetch;
  const getApiKey = deps?.getApiKey ?? (() => '');
  const onDelta = deps?.onDelta;
  /** @param {number} ms @returns {Promise<void>} */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  /**
   * @param {{profile: Profile, baseUrl: string, request: StreamRequest}} args
   * @param {{baseUrl: string, modelId: string, messages: Array<object>, tools: Array<object>, apiKey: string, provider: string, options?: object}} input
   * @param {string} apiKey
   * @returns {Promise<object>} {ok, text, toolCalls, usage} or {ok:false, error}
   */
  async function attemptOnce(args, input, apiKey) {
    const res = /** @type {any} */ (
      await fetchImpl(`${args.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: buildHeaders(input),
        body: JSON.stringify(buildRequest(input)),
      }).catch(
        /** @param {unknown} err */ (err) => {
          return { networkError: err };
        }
      )
    );
    if (res?.networkError) {
      const classified = classifyError(res.networkError);
      return { ok: false, retryable: classified.retryable, error: classified.reason };
    }
    if (!res.ok) return buildHttpFailure(res);
    return readStreamBody(res, onDelta);
  }
  /**
   * @param {{profile: Profile, baseUrl: string, request: StreamRequest}} args
   * @returns {Promise<object>} {ok, text, toolCalls, usage} or {ok:false, error}
   */
  async function callStream(args) {
    const apiKey = /** @type {string} */ (await getApiKey(args?.profile?.provider));
    const local = args?.profile?.provider === 'llamaCpp' || args?.profile?.provider === 'ollama';
    if (!apiKey && !local) return { ok: false, retryable: false, error: 'no-api-key' };
    const input = buildStreamInput(args?.profile, args?.request, apiKey, args.baseUrl);
    /** @type {any} */
    let out = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        out = await attemptOnce(args, input, apiKey);
      } catch (e) {
        const classified = classifyError(e);
        out = { ok: false, retryable: classified.retryable, error: classified.reason };
      }
      if (out?.ok || !out?.retryable || attempt === 2) return out;
      await sleep(400 * (attempt + 1));
    }
    return out;
  }
  return callStream;
}
/** @param {FetchResponse} res @returns {Promise<{ok: false, retryable: boolean, error: string}>} */
async function buildHttpFailure(res) {
  const err = /** @type {Record<string, unknown>} */ ({
    status: res.status,
    message: 'http-error',
  });
  if (typeof res.text === 'function') {
    const body = /** @type {string} */ (await res.text().catch(() => ''));
    err.message = body ? body.slice(0, 200) : 'http-error';
  }
  const classified = classifyError(err);
  return { ok: false, retryable: classified.retryable, error: classified.reason };
}
/** @param {FetchResponse} res @param {Function|undefined} onDelta @returns {Promise<object>} */
async function readStreamBody(res, onDelta) {
  const body = /** @type {{getReader?: Function, text?: Function}} */ (res.body ?? {});
  if (typeof body.getReader !== 'function') return readJsonBody(res, onDelta);
  let text = '';
  /** @type {Map<number, {id: string, name: string, args: string}>} */
  const calls = new Map();
  /** @type {{inputTokens: number, outputTokens: number}|null} */
  let usage = null;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let tail = '';
  try {
    for (;;) {
      const { done, value } = /** @type {{done: boolean, value?: Uint8Array}} */ (
        await reader.read()
      );
      if (done) break;
      tail += decoder.decode(value, { stream: true });
      const result = drainLines(tail, calls);
      tail = result.tail;
      text += result.text;
      usage = result.usage ?? usage;
      if (typeof onDelta === 'function' && result.text) onDelta(result.text);
    }
  } catch (e) {
    const classified = classifyError(e);
    return {
      ok: false,
      retryable: true,
      error: classified.retryable
        ? classified.reason
        : `transient:${e instanceof Error ? e.message : 'stream'}`,
    };
  }
  const result = drainLines(`${tail}\n`, calls);
  text += result.text;
  usage = result.usage ?? usage;
  return { ok: true, text, toolCalls: finishToolCalls(calls), usage };
}
/** @param {string} buffer @param {Map<number, {id: string, name: string, args: string}>} calls @returns {{tail: string, text: string, usage: {inputTokens: number, outputTokens: number}|null}} */
function drainLines(buffer, calls) {
  let tail = buffer;
  let text = '';
  /** @type {{inputTokens: number, outputTokens: number}|null} */
  let usage = null;
  const lines = tail.split('\n');
  tail = lines.pop() ?? '';
  for (const line of lines) {
    for (const delta of parseSseLine(line)) {
      text += applyDeltas([delta], '', calls);
    }
    if (line.trim().startsWith('data:')) {
      try {
        usage = usageOf(JSON.parse(line.trim().slice(5))) ?? usage;
      } catch {
        /* ignore non-JSON data lines */
      }
    }
  }
  return { tail, text, usage };
}
/** @param {FetchResponse} res @param {Function|undefined} onDelta @returns {Promise<object>} */
async function readJsonBody(res, onDelta) {
  try {
    const textFn = /** @type {Function} */ (res.text);
    const body = /** @type {Record<string, unknown>} */ (JSON.parse(await textFn.call(res)));
    const choices = /** @type {Array<Record<string, unknown>>} */ (body.choices ?? []);
    const message = /** @type {Record<string, unknown>} */ (choices[0]?.message ?? {});
    const text = typeof message.content === 'string' ? message.content : '';
    if (typeof onDelta === 'function' && text) onDelta(text);
    return { ok: true, text, toolCalls: [], usage: null };
  } catch (e) {
    const classified = classifyError(e);
    return { ok: false, retryable: classified.retryable, error: classified.reason };
  }
}
module.exports = { createCallStream, asOpenAiTools, applyDeltas, finishToolCalls };
