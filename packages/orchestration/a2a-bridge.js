/**
 * A2A (agent-to-agent) bridge for sub-agent delegation via the registry.
 * Pure JS (no `vscode`); transport-agnostic: registry handles delivery.
 */

/** @type {string} */
const A2A_PROTOCOL = 'a2a/1.0';

/**
 * Wraps a payload into an A2A task message.
 * @param {string} agentId - Target agent id.
 * @param {Record<string, unknown>} payload - Task payload.
 * @returns {{kind: string, agentId: string, payload: Record<string, unknown>, protocol: string}} A2A task message.
 */
function toA2ATask(agentId, payload) {
  if (!agentId) throw new Error('agentId is required');
  return { kind: 'a2a.task', agentId, payload: payload ?? {}, protocol: A2A_PROTOCOL };
}

/**
 * Unwraps an A2A task message back into agentId + payload.
 * @param {{agentId?: string, payload?: Record<string, unknown>}} msg - A2A task message.
 * @returns {{agentId: string, payload: Record<string, unknown>}} Unwrapped task.
 */
function fromA2ATask(msg) {
  const agentId = msg?.agentId ?? '';
  if (!agentId) throw new Error('invalid A2A task: missing agentId');
  return { agentId, payload: msg?.payload ?? {} };
}

/**
 * @param {Record<string, Function>|undefined} registry
 * @param {Array<Record<string, unknown>>} agents
 * @param {string|undefined} query
 * @returns {Array<{agentId: string, role: string}>}
 */
function buildDiscover(registry, agents, query) {
  void registry;
  /** @type {Array<{agentId: string, role: string}>} */
  const found = [];
  for (const agent of agents) {
    const id = String(agent.id ?? '');
    const role = String(agent.role ?? '');
    if (query && !`${id} ${role}`.includes(query)) continue;
    found.push({ agentId: id, role });
  }
  return found;
}

/**
 * @param {Record<string, Function>|undefined} registry
 * @param {string} agentId
 * @param {Record<string, unknown>} payload
 * @returns {Promise<{ok: boolean, agentId: string, error?: string}>}
 */
async function buildSendTask(registry, agentId, payload) {
  const task = toA2ATask(agentId, payload);
  const send = registry?.sendMessage ?? registry?.send ?? registry?.routeMessage;
  if (typeof send !== 'function') return { ok: false, agentId, error: 'no-registry' };
  try {
    const payloadText =
      typeof task.payload.message === 'string'
        ? task.payload.message
        : JSON.stringify(task.payload);
    const out = registry?.sendMessage
      ? await send.call(registry, agentId, task.payload)
      : await send.call(registry, 'a2a', agentId, payloadText);
    const failed =
      out && typeof out === 'object' && /** @type {Record<string, unknown>} */ (out).ok === false;
    if (failed) {
      const errMsg = /** @type {Record<string, unknown>} */ (out).error ?? 'unknown-agent';
      return { ok: false, agentId, error: String(errMsg) };
    }
    return { ok: true, agentId };
  } catch (err) {
    return {
      ok: false,
      agentId,
      error: `send-failed:${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Creates an A2A bridge bound to a registry.
 * @param {{registry?: object}} [deps] - Injected registry (list/get/sendMessage variants).
 * @returns {{sendTask: Function, discover: Function}} Bridge with sendTask/discover.
 */
function createA2ABridge(deps) {
  const registry = /** @type {Record<string, Function>|undefined} */ (
    /** @type {unknown} */ (deps?.registry)
  );
  /**
   * @param {string} agentId
   * @param {Record<string, unknown>} payload
   * @returns {Promise<{ok: boolean, agentId: string, error?: string}>}
   */
  async function sendTask(agentId, payload) {
    return buildSendTask(registry, agentId, payload);
  }
  /**
   * @param {string} [query]
   * @returns {Array<{agentId: string, role: string}>}
   */
  function discover(query) {
    const list = registry?.list ?? registry?.listAgents;
    if (typeof list !== 'function') return [];
    const agents = /** @type {Array<Record<string, unknown>>} */ (list.call(registry) ?? []);
    return buildDiscover(registry, agents, query);
  }
  return { sendTask, discover };
}

module.exports = { A2A_PROTOCOL, toA2ATask, fromA2ATask, createA2ABridge };
