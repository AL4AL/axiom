/**
 * Agent interface (Feature 1): all AgentConfig fields required.
 * Child inherits modelProfile/systemPrompt/tools/budget, overrides
 * role/parentId/id. Pure data helpers, no `vscode`. No hidden defaults.
 */

/**
 * @typedef {{provider: string, modelId: string, temperature: number, maxTokens: number|null}} ModelProfile
 * @typedef {{maxTokens: number|null, maxCost: number|null, maxTurns: number|null, maxDepth: number|null, maxConcurrentAgents?: number|null, compaction?: {maxPercentOfModelWindow: number}}} Budget
 * @typedef {{id: string, role: string, modelProfile: ModelProfile, systemPrompt: string, tools: string[], budget: Budget, inbox: Array<{from: string, message: string}>, parentId: string|null}} AgentConfig
 * @typedef {{identifier: string, role: string, modelProfile: ModelProfile, systemPrompt: string, tools: string[], budget: Budget}} ChildInput
 */

const RequiredKeys = [
  'id',
  'role',
  'modelProfile',
  'systemPrompt',
  'tools',
  'budget',
  'inbox',
  'parentId',
];

/**
 * @param {unknown} config
 * @returns {{ok: boolean, missing?: string[]}}
 */
function validateAgentConfig(config) {
  if (!config || typeof config !== 'object') return { ok: false, missing: [...RequiredKeys] };
  const record = /** @type {Record<string, unknown>} */ (config);
  const missing = RequiredKeys.filter((key) => record[key] === undefined);
  if (missing.length > 0) return { ok: false, missing };
  return { ok: true };
}

/**
 * Builds a child config inheriting from parent. Fresh inbox, new id/role.
 * @param {AgentConfig} parent
 * @param {ChildInput} input
 * @returns {AgentConfig}
 */
function inheritForChild(parent, input) {
  return {
    id: input.identifier,
    role: input.role,
    modelProfile: { ...parent.modelProfile, ...input.modelProfile },
    systemPrompt: input.systemPrompt || parent.systemPrompt,
    tools: [...input.tools],
    budget: { ...parent.budget, ...input.budget },
    inbox: [],
    parentId: parent.id,
  };
}

/**
 * @param {AgentConfig} _config
 * @returns {{ok: boolean, status: 'idle'|'running'|'waiting_approval'|'completed'|'failed', currentTurn: number, steerQueue: Array<unknown>, messageQueue: Array<unknown>}}
 */
function initialState(_config) {
  void _config;
  return {
    ok: true,
    status: 'idle',
    currentTurn: 0,
    steerQueue: [],
    messageQueue: [],
  };
}

/**
 * Keeps exact user keys; null means opt-in cap off (unlimited).
 * @param {Partial<Budget>} partial
 * @param {object} fallback
 * @returns {Budget}
 */
function normalizeBudget(partial, fallback) {
  const source = /** @type {Record<string, unknown>} */ (partial ?? {});
  const fb = /** @type {Record<string, unknown>} */ (fallback ?? {});
  /**
   * @param {string} key
   * @returns {unknown}
   */
  const pick = (key) => (key in source ? source[key] : (fb[key] ?? null));
  return /** @type {Budget} */ ({
    maxTokens: pick('maxTokens'),
    maxCost: pick('maxCost'),
    maxTurns: pick('maxTurns'),
    maxDepth: pick('maxDepth'),
  });
}

module.exports = {
  RequiredKeys,
  initialState,
  inheritForChild,
  normalizeBudget,
  validateAgentConfig,
};
