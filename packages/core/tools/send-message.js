/**
 * send_message tool — inter-agent communication via registry.
 * Fails fast on unknown agent with liveAgentIds. Supports steer flag.
 */

/**
 * @typedef {{to: string, content: string, steer?: boolean}} SendInput
 * @typedef {{registry?: Record<string, unknown>, fromAgentId?: string}} SendContext
 */

/**
 * @param {SendInput} input
 * @param {SendContext} [context]
 * @returns {{ok: boolean, error?: string, liveAgentIds?: string[], result?: {to: string, delivered: boolean, steer: boolean}}}
 */
function execute(input, context) {
  const to = input?.to;
  if (!to || typeof to !== 'string') return { ok: false, error: 'to is required' };
  const content = input?.content;
  if (!content || typeof content !== 'string') return { ok: false, error: 'content is required' };
  const registry = context?.registry;
  if (!registry) return { ok: false, error: 'registry is required' };
  const steer = input.steer === true;
  return deliver(registry, to, content, steer, context?.fromAgentId);
}

/**
 * @param {Record<string, unknown>} registry
 * @param {string} to
 * @param {string} content
 * @param {boolean} steer
 * @param {string|undefined} fromAgentId
 * @returns {{ok: boolean, error?: string, liveAgentIds?: string[], result?: {to: string, delivered: boolean, steer: boolean}}}
 */
function deliver(registry, to, content, steer, fromAgentId) {
  try {
    const response = callRegistry(registry, to, content, steer, fromAgentId);
    return normalize(response, to, steer, registry);
  } catch (error) {
    return fail(error, registry);
  }
}

/**
 * @param {Record<string, unknown>} registry
 * @param {string} to
 * @param {string} content
 * @param {boolean} steer
 * @param {string|undefined} fromAgentId
 * @returns {Record<string, unknown>}
 */
function callRegistry(registry, to, content, steer, fromAgentId) {
  const send = /** @type {string} */ (registry.send ? 'send' : 'routeMessage');
  const fn = /** @type {Function} */ (registry[send]);
  if (typeof fn !== 'function') throw new Error('registry.send unavailable');
  if (fromAgentId) return fn.call(registry, fromAgentId, to, content, steer);
  return fn.call(registry, to, content, steer);
}

/**
 * @param {Record<string, unknown>} response
 * @param {string} to
 * @param {boolean} steer
 * @param {Record<string, unknown>} registry
 * @returns {{ok: boolean, error?: string, liveAgentIds?: string[], result?: {to: string, delivered: boolean, steer: boolean}}}
 */
function normalize(response, to, steer, registry) {
  if (!response || typeof response !== 'object') {
    return { ok: true, result: { to, delivered: true, steer } };
  }
  if (response.ok === false) return toFailure(response, registry);
  return { ok: true, result: { to, delivered: true, steer } };
}

/**
 * @param {Record<string, unknown>} response
 * @param {Record<string, unknown>} registry
 * @returns {{ok: boolean, error?: string, liveAgentIds?: string[]}}
 */
function toFailure(response, registry) {
  const error = typeof response.error === 'string' ? response.error : 'send-failed';
  const live = /** @type {string[]} */ (response.liveAgentIds ?? liveAgentIds(registry));
  return { ok: false, error, liveAgentIds: live };
}

/**
 * @param {unknown} error
 * @param {Record<string, unknown>} registry
 * @returns {{ok: boolean, error?: string, liveAgentIds?: string[]}}
 */
function fail(error, registry) {
  const message = error instanceof Error ? error.message : 'send-failed';
  return { ok: false, error: message, liveAgentIds: liveAgentIds(registry) };
}

/**
 * @param {Record<string, unknown>} registry
 * @returns {string[]}
 */
function liveAgentIds(registry) {
  return readLive(registry);
}

/**
 * @param {Record<string, unknown>} registry
 * @returns {string[]}
 */
function readLive(registry) {
  const listed = tryList(registry);
  if (listed) return listed;
  return [];
}

/**
 * @param {Record<string, unknown>} registry
 * @returns {string[]|null}
 */
function tryList(registry) {
  const list = /** @type {Function|undefined} */ (/** @type {unknown} */ (registry.list));
  if (typeof list !== 'function') return tryListAgents(registry);
  const entries = /** @type {unknown} */ (list.call(registry));
  if (!Array.isArray(entries)) return null;
  return entries.map((entry) => String(entry?.id ?? entry)).filter(Boolean);
}

/**
 * @param {Record<string, unknown>} registry
 * @returns {string[]|null}
 */
function tryListAgents(registry) {
  const list = /** @type {Function|undefined} */ (/** @type {unknown} */ (registry.listAgents));
  if (typeof list !== 'function') return null;
  const entries = /** @type {unknown} */ (list.call(registry));
  if (!Array.isArray(entries)) return null;
  return entries.map((entry) => String(entry?.id ?? entry)).filter(Boolean);
}

module.exports = { execute };
