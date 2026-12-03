/**
 * Agent registry + mailbox (Discussion #7, Feature 14/15).
 * One instance created in activate() and passed down. No globals.
 * send_message to unknown agent fails fast with live IDs.
 */

/**
 * @typedef {{id: string, role: string, inbox: Array<{from: string, message: string}>, status: string, parentId?: string|null, depth?: number, modelProfile?: object, systemPrompt?: string, tools?: string[], budget?: object, instructions?: string}} AgentRecord
 */

/**
 * @param {Map<string, AgentRecord>} agents
 * @param {string} fromAgentId
 * @param {string} toAgentId
 * @param {string} message
 * @returns {{ok: boolean, error?: string, hint?: string, liveAgentIds?: string[]}}
 */
function buildRouteMessage(agents, fromAgentId, toAgentId, message) {
  const target = agents.get(toAgentId);
  if (!target) {
    const liveAgentIds = [...agents.keys()];
    return {
      ok: false,
      error: `unknown-agent:${toAgentId}`,
      hint: 'Use spawn_agent to create it.',
      liveAgentIds,
    };
  }
  target.inbox.push({ from: fromAgentId, message });
  return { ok: true };
}

/**
 * @param {Map<string, AgentRecord>} agents
 * @returns {AgentRecord[]}
 */
function buildList(agents) {
  return [...agents.values()];
}

/**
 * @param {Map<string, AgentRecord>} agents
 * @param {string} fromAgentId
 * @param {string} message
 * @returns {{ok: boolean}}
 */
function buildBroadcast(agents, fromAgentId, message) {
  for (const agent of agents.values()) {
    if (agent.id === fromAgentId) continue;
    agent.inbox.push({ from: fromAgentId, message });
  }
  return { ok: true };
}

/**
 * @param {Map<string, AgentRecord>} agents
 * @param {string} agentId
 * @returns {Array<{from: string, message: string}>}
 */
function buildDrainInbox(agents, agentId) {
  const agent = agents.get(agentId);
  if (!agent) return [];
  const drained = [...agent.inbox];
  agent.inbox = [];
  return drained;
}

/**
 * @param {Map<string, AgentRecord>} agents
 * @param {string} sessionId
 * @returns {string}
 */
function buildRosterText(agents, sessionId) {
  void sessionId;
  const lines = buildList(agents).map((agent) => `${agent.id} (${agent.role}, ${agent.status})`);
  return lines.length > 0 ? `agents alive: ${lines.join(', ')}` : 'agents alive: none';
}

/**
 * @param {Map<string, AgentRecord>} agents
 * @param {string} role
 * @param {string} instructions
 * @param {object} parentConfig
 * @param {number} seq
 * @returns {AgentRecord}
 */
function buildSpawn(agents, role, instructions, parentConfig, seq) {
  const parent = /** @type {Record<string, unknown>} */ (parentConfig ?? {});
  const budget = /** @type {Record<string, unknown>} */ (
    /** @type {unknown} */ (parent.budget ?? parent)
  );
  const depth = typeof parent.depth === 'number' ? parent.depth + 1 : 1;
  const maxDepth = typeof budget.maxDepth === 'number' ? budget.maxDepth : null;
  if (maxDepth !== null && depth > maxDepth) throw new Error(`limit:depth ${depth}>${maxDepth}`);
  const maxConcurrent =
    typeof budget.maxConcurrentAgents === 'number' ? budget.maxConcurrentAgents : null;
  if (maxConcurrent !== null && agents.size >= maxConcurrent) {
    throw new Error(`limit:concurrent ${agents.size}>${maxConcurrent}`);
  }
  let id = `${role}-${seq}`;
  while (agents.has(id)) id = `${role}-${seq + 1}`;
  /** @type {AgentRecord} */
  const record = {
    id,
    role,
    inbox: [],
    status: 'idle',
    parentId: typeof parent.id === 'string' ? parent.id : null,
    depth,
    modelProfile: /** @type {object} */ (
      /** @type {unknown} */ (
        parent.modelProfile ? { .../** @type {object} */ (parent.modelProfile) } : {}
      )
    ),
    systemPrompt: typeof parent.systemPrompt === 'string' ? parent.systemPrompt : '',
    tools: Array.isArray(parent.tools)
      ? [.../** @type {string[]} */ (/** @type {unknown} */ (parent.tools))]
      : [],
    budget: { ...budget },
    instructions,
  };
  agents.set(id, record);
  return record;
}

/**
 * @returns {{register: Function, unregister: Function, get: Function, list: Function, listAgents: Function, routeMessage: Function, drainInbox: Function, send: Function, broadcast: Function, rosterText: Function, spawn: Function}}
 */
function createRegistry() {
  /** @type {Map<string, AgentRecord>} */
  const agents = new Map();
  const register = (/** @type {AgentRecord} */ agent) => {
    agents.set(agent.id, agent);
    return { ok: true };
  };
  const unregister = (/** @type {string} */ agentId) => {
    agents.delete(agentId);
    return { ok: true };
  };
  const get = (/** @type {string} */ agentId) => agents.get(agentId) ?? null;
  const list = () => buildList(agents);
  const routeMessage = (
    /** @type {string} */ fromAgentId,
    /** @type {string} */ toAgentId,
    /** @type {string} */ message
  ) => buildRouteMessage(agents, fromAgentId, toAgentId, message);
  const drainInbox = (/** @type {string} */ agentId) => buildDrainInbox(agents, agentId);
  const broadcast = (/** @type {string} */ fromAgentId, /** @type {string} */ message) =>
    buildBroadcast(agents, fromAgentId, message);
  const rosterText = (/** @type {string} */ sessionId) => buildRosterText(agents, sessionId);
  let seq = 1;
  /**
   * @param {string} role Role name.
   * @param {string} instructions Task instructions.
   * @param {object} [parentConfig] Parent config to inherit from.
   * @returns {AgentRecord} Created child record.
   */
  const spawn = (
    /** @type {string} */ role,
    /** @type {string} */ instructions,
    /** @type {object|undefined} */ parentConfig
  ) => {
    const record = buildSpawn(agents, role, instructions, parentConfig ?? {}, seq);
    seq += 1;
    return record;
  };
  return {
    broadcast,
    drainInbox,
    get,
    list,
    listAgents: list,
    register,
    routeMessage,
    rosterText,
    send: routeMessage,
    spawn,
    unregister,
  };
}

module.exports = { createRegistry };
