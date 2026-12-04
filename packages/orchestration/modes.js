/**
 * Mode configs for plan/code/ask/debug. Plan-locked.
 * Budgets null = unlimited/window. web_* always included.
 */
const BUDGET = { maxTokens: null, maxCost: null, maxTurns: null, maxDepth: null };
const ESC = { maxRetries: null, onFailure: 'return_to_thinker' };
const PLAN_T = [
  'read_files',
  'search_codebase',
  'glob',
  'repo_overview',
  'load_skill',
  'run_commands',
  'terminal',
  'write_file',
  'ask_user',
  'todo_write',
  'plan_exit',
  'web_search',
  'web_fetch',
];
const CODE_T = [
  'read_files',
  'search_codebase',
  'glob',
  'lsp',
  'get_diagnostics',
  'ask_user',
  'todo_write',
  'repo_overview',
  'load_skill',
  'terminal',
  'goal',
  'goal_report',
  'web_search',
  'web_fetch',
];
const ASK_T = [
  'read_files',
  'search_codebase',
  'glob',
  'lsp',
  'repo_overview',
  'load_skill',
  'run_commands',
  'terminal',
  'ask_user',
  'web_search',
  'web_fetch',
];
const DBG_T = [
  'read_files',
  'search_codebase',
  'glob',
  'lsp',
  'get_diagnostics',
  'run_commands',
  'terminal',
  'view_logs',
  'ask_user',
  'todo_write',
  'goal',
  'goal_report',
  'web_search',
  'web_fetch',
];
const DOER_T = [
  'read_files',
  'write_file',
  'edit_file',
  'run_commands',
  'terminal',
  'ask_user',
  'web_search',
  'web_fetch',
];
const REV_CODE = [
  'read_files',
  'search_codebase',
  'glob',
  'lsp',
  'get_diagnostics',
  'review_feedback',
  'ask_user',
  'goal',
  'goal_report',
  'web_search',
  'web_fetch',
];
const REV_DBG = [
  'read_files',
  'search_codebase',
  'glob',
  'lsp',
  'get_diagnostics',
  'run_commands',
  'terminal',
  'ask_user',
  'goal',
  'goal_report',
  'web_search',
  'web_fetch',
];
const RO = ['read_files', 'search_codebase'];
/** @type {Record<string, object>} */
const ModeConfigs = {
  plan: {
    orchestration: 'single',
    writesAllowed: false,
    description: 'Plan: thinker spec.',
    agent: { role: 'thinker', tools: PLAN_T, budget: BUDGET },
    tools: { thinker: PLAN_T, doer: ['read_files', 'search_codebase', 'glob'], reviewer: RO },
    budget: BUDGET,
    outputFormat: 'plan_file',
    planFileAccess: { read: true, write: true },
  },
  code: {
    orchestration: 'pipeline',
    writesAllowed: true,
    description: 'Code: think do review.',
    agents: [
      { role: 'thinker', tools: CODE_T },
      { role: 'doer', tools: DOER_T },
      { role: 'reviewer', tools: REV_CODE, optional: true },
    ],
    tools: { thinker: CODE_T, doer: DOER_T, reviewer: REV_CODE },
    budget: BUDGET,
    escalation: ESC,
    outputFormat: 'patches',
    planFileAccess: { read: false, write: false },
    reviewer: { enabled: true, feedbackMechanism: 'tool_call', maxRetries: null },
  },
  ask: {
    orchestration: 'single',
    writesAllowed: false,
    description: 'Ask: read-only answer.',
    agent: { role: 'thinker', tools: ASK_T, budget: BUDGET },
    tools: { thinker: ASK_T, doer: RO, reviewer: ['read_files'] },
    budget: BUDGET,
    outputFormat: 'answer',
    planFileAccess: { read: false, write: false },
  },
  debug: {
    orchestration: 'pipeline_with_loop',
    writesAllowed: true,
    description: 'Debug: fix verify loop.',
    agents: [
      { role: 'thinker', tools: DBG_T },
      { role: 'doer', tools: DOER_T },
      { role: 'reviewer', tools: REV_DBG },
    ],
    tools: { thinker: DBG_T, doer: DOER_T, reviewer: REV_DBG },
    budget: BUDGET,
    escalation: ESC,
    humanCheckpoint: 'after_analysis',
    outputFormat: 'fix_with_tests',
    planFileAccess: { read: false, write: false },
    ui: { logBox: true, interactionGuide: true },
  },
};
/** @type {Record<string, boolean>} */
const writeByMode = { plan: false, code: true, ask: false, debug: true };
/** @type {string[]} */
const ModeNames = ['plan', 'code', 'ask', 'debug'];
/** @type {string[]} */
const ThinkingLevels = ['low', 'medium', 'high'];
/** @param {unknown} level - Candidate thinking level. @returns {boolean} True when valid. */
function isThinkingLevel(level) {
  return typeof level === 'string' && ThinkingLevels.includes(level);
}
/** @param {string} [level] Thinking level. @returns {string} Normalized reasoning effort (default medium). */
function thinkingEffort(level) {
  return isThinkingLevel(level) ? /** @type {string} */ (level) : 'medium';
}
/**
 * @param {string} mode - Mode name.
 * @returns {object} Mode config copy.
 */
function getModeConfig(mode) {
  const config = ModeConfigs[mode];
  if (!config) throw new Error(`unknown mode: ${mode}`);
  return JSON.parse(JSON.stringify(config));
}
/**
 * @param {string} mode - Mode name.
 * @param {string} role - Role name.
 * @returns {string[]} Allowed tools.
 */
function getModeTools(mode, role) {
  const config = ModeConfigs[mode];
  if (!config) throw new Error(`unknown mode: ${mode}`);
  /** @type {Record<string, string[]>|undefined} */
  const tools = /** @type {any} */ (config).tools;
  return [...(tools?.[role] ?? [])];
}
/**
 * @param {string} mode - Mode name.
 * @returns {boolean} True when writes allowed.
 */
function modeAllowsWrites(mode) {
  return writeByMode[mode] === true;
}
/**
 * @returns {string[]} Mode names.
 */
function listModes() {
  /** @type {string[]} */
  const names = [];
  for (const name of ModeNames) names.push(name);
  return names;
}
/** @returns {string[]} Thinking level names. */
function listThinkingLevels() {
  /** @type {string[]} */
  const names = [];
  for (const name of ThinkingLevels) names.push(name);
  return names;
}
module.exports = {
  ModeConfigs,
  ModeNames,
  ThinkingLevels,
  writeByMode,
  getModeConfig,
  getModeTools,
  listModes,
  listThinkingLevels,
  isThinkingLevel,
  thinkingEffort,
  modeAllowsWrites,
};
