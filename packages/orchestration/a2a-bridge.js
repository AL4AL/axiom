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
 * Creates an A2A bridge bound to a registry.
 * @param {{registry?: object}} [deps] - Injected registry (list/get/sendMessage variants).
 * @returns {{sendTask: Function, discover: Function}} Bridge with sendTask/discover.
 */
function createA2ABridge(deps) {
  const registry = /** @type {Record<string, Function>|undefined} */ (
    /** @type {unknown} */ (deps?.registry)
  );

  /**
   * Sends a task to a known agent via the registry.
   * @param {string} agentId - Target agent id.
   * @param {Record<string, unknown>} payload - Task payload.
   * @returns {Promise<{ok: boolean, agentId: string, error?: string}>} Send outcome.
   */
  async function sendTask(agentId, payload) {
    const task = toA2ATask(agentId, payload);
    const send = registry?.sendMessage ?? registry?.send ?? registry?.routeMessage;
    if (typeof send !== 'function') return { ok: false, agentId, error: 'no-registry' };
    try {
      const out = await send.call(registry, agentId, task.payload);
      void out;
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
   * Discovers agents through the registry.
   * @param {string} [query] - Optional substring filter.
   * @returns {{agentId: string, role: string}[]} Agent descriptors.
   */
  function discover(query) {
    const list = registry?.list ?? registry?.listAgents;
    if (typeof list !== 'function') return [];
    const agents = /** @type {Array<Record<string, unknown>>} */ (list.call(registry) ?? []);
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

  return { sendTask, discover };
}

module.exports = { A2A_PROTOCOL, toA2ATask, fromA2ATask, createA2ABridge };
