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

  /**
   * @param {AgentRecord} agent
   * @returns {{ok: boolean}}
   */
  function register(agent) {
    agents.set(agent.id, agent);
    return { ok: true };
  }

  /**
   * @param {string} agentId
   * @returns {{ok: boolean}}
   */
  function unregister(agentId) {
    agents.delete(agentId);
    return { ok: true };
  }

  /**
   * @param {string} agentId
   * @returns {AgentRecord|null}
   */
  function get(agentId) {
    return agents.get(agentId) ?? null;
  }

  /** @returns {AgentRecord[]} */
  function list() {
    return buildList(agents);
  }

  /**
   * @param {string} fromAgentId
   * @param {string} toAgentId
   * @param {string} message
   * @returns {{ok: boolean, error?: string, hint?: string, liveAgentIds?: string[]}}
   */
  function routeMessage(fromAgentId, toAgentId, message) {
    return buildRouteMessage(agents, fromAgentId, toAgentId, message);
  }

  /**
   * @param {string} agentId
   * @returns {Array<{from: string, message: string}>}
   */
  function drainInbox(agentId) {
    const agent = agents.get(agentId);
    if (!agent) return [];
    const drained = [...agent.inbox];
    agent.inbox = [];
    return drained;
  }

  /**
   * @param {string} fromAgentId
   * @param {string} message
   * @returns {{ok: boolean}}
   */
  function broadcast(fromAgentId, message) {
    return buildBroadcast(agents, fromAgentId, message);
  }

  /**
   * @param {string} sessionId
   * @returns {string}
   */
  function rosterText(sessionId) {
    return buildRosterText(agents, sessionId);
  }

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
