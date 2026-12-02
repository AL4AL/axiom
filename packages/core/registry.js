/**
 * Agent registry + mailbox (Discussion #7, Feature 14/15).
 * One instance created in activate() and passed down. No globals.
 * send_message to unknown agent fails fast with live IDs.
 */

/**
 * @typedef {{id: string, role: string, inbox: Array<{from: string, message: string}>, status: string}} AgentRecord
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
 * @returns {{register: Function, unregister: Function, get: Function, list: Function, listAgents: Function, routeMessage: Function, drainInbox: Function, send: Function, broadcast: Function, rosterText: Function}}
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
    unregister,
  };
}

module.exports = { createRegistry };
