/**
 * Mode configurations for plan/code/ask/debug.
 * Budgets use null for unlimited. No `vscode` imports.
 */

/**
 * @typedef {{thinker: string[], doer: string[], reviewer: string[]}} RoleTools
 * @typedef {{tools: RoleTools, budget: object, writesAllowed: boolean, description: string}} ModeConfig
 */

/** @type {Record<string, ModeConfig>} */
const ModeConfigs = {
  plan: {
    writesAllowed: false,
    description: 'Plan only: thinker writes a spec, no file edits.',
    tools: {
      thinker: ['read_files', 'search_codebase', 'glob', 'plan_exit', 'todo_write'],
      doer: ['read_files', 'search_codebase', 'glob'],
      reviewer: ['read_files', 'search_codebase'],
    },
    budget: { maxTokens: null, maxCost: null, maxTurns: null, maxDepth: null },
  },
  code: {
    writesAllowed: true,
    description: 'Code: thinker plans, doer edits, reviewer audits.',
    tools: {
      thinker: ['read_files', 'search_codebase', 'glob', 'get_diagnostics', 'repo_overview'],
      doer: ['read_files', 'write_file', 'edit_file', 'edit', 'run_commands', 'terminal'],
      reviewer: ['read_files', 'get_diagnostics', 'review_feedback', 'view_logs'],
    },
    budget: { maxTokens: null, maxCost: null, maxTurns: null, maxDepth: null },
  },
  ask: {
    writesAllowed: false,
    description: 'Ask: answer questions with read-only tools.',
    tools: {
      thinker: ['read_files', 'search_codebase', 'web_fetch', 'web_search', 'ask_user'],
      doer: ['read_files', 'search_codebase', 'web_fetch'],
      reviewer: ['read_files'],
    },
    budget: { maxTokens: null, maxCost: null, maxTurns: null, maxDepth: null },
  },
  debug: {
    writesAllowed: true,
    description: 'Debug: reproduce, fix, verify (thinker->doer->reviewer loop).',
    tools: {
      thinker: ['read_files', 'search_codebase', 'view_logs', 'run_commands'],
      doer: ['read_files', 'write_file', 'edit_file', 'edit', 'run_commands', 'terminal'],
      reviewer: ['read_files', 'get_diagnostics', 'review_feedback', 'view_logs', 'run_commands'],
    },
    budget: { maxTokens: null, maxCost: null, maxTurns: null, maxDepth: null },
  },
};

/** @type {Record<string, boolean>} */
const writeByMode = { plan: false, code: true, ask: false, debug: true };

/** @type {string[]} */
const ModeNames = ['plan', 'code', 'ask', 'debug'];

/**
 * Returns the mode configuration for a mode name.
 * @param {string} mode - Mode name ('plan' | 'code' | 'ask' | 'debug').
 * @returns {ModeConfig} Mode configuration copy.
 */
function getModeConfig(mode) {
  const config = ModeConfigs[mode];
  if (!config) throw new Error(`unknown mode: ${mode}`);
  return /** @type {ModeConfig} */ ({
    description: config.description,
    writesAllowed: config.writesAllowed,
    budget: { ...config.budget },
    tools: {
      thinker: [...config.tools.thinker],
      doer: [...config.tools.doer],
      reviewer: [...config.tools.reviewer],
    },
  });
}

/**
 * Checks whether a mode allows file writes.
 * @param {string} mode - Mode name.
 * @returns {boolean} True when the mode allows writes.
 */
function modeAllowsWrites(mode) {
  return writeByMode[mode] === true;
}

/**
 * Lists known mode names.
 * @returns {string[]} Mode names.
 */
function listModes() {
  /** @type {string[]} */
  const names = [];
  for (const name of ModeNames) names.push(name);
  return names;
}

module.exports = {
  ModeConfigs,
  ModeNames,
  writeByMode,
  getModeConfig,
  listModes,
  modeAllowsWrites,
};
