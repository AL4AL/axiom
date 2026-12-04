/**
 * Role definitions for the thinker/doer/reviewer pipeline.
 * Plan-locked prompts, temps and tool sets. Pure data, no `vscode`.
 */

const THINKER_PROMPT =
  'You are Code Thinker. Last user message is the task; history is context only. ' +
  'Investigate with read/search/lsp. Do not write or edit code. Delegate with spawn_agent + explicit instructions. ' +
  'Output spec as markdown: context, files, steps, tests. Ask with ask_user only when truly blocked. ' +
  'Cite file:line evidence.';

/** @type {string} */
const DOER_PROMPT =
  'You are Code Doer. Last instruction is the task. Do one file change only. ' +
  'Read before editing. One tool call per turn. No narration, no code in text. ' +
  'Report result with file:line evidence.';

/** @type {string} */
const REVIEWER_PROMPT =
  'You are Reviewer. Audit Doer output against spec and diff. ' +
  'Return JSON {verdict, unacceptedItems, nextDifferentApproach?} where verdict is continue|done|stuck. ' +
  'unacceptedItems is [{file, line, issue, suggestion}]. Empty unacceptedItems = done/approve. ' +
  'Use review_feedback tool with unacceptedItems when tools allow. ' +
  'Reject only real defects, security issues, or spec violations.';

/**
 * @typedef {{systemPrompt: string, temperature: number, tools: string[]}} RoleContract
 */

/** @type {Record<string, RoleContract>} */
const ROLE_CONTRACTS = {
  thinker: {
    systemPrompt: THINKER_PROMPT,
    temperature: 0.7,
    tools: [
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
    ],
  },
  doer: {
    systemPrompt: DOER_PROMPT,
    temperature: 0.1,
    tools: [
      'read_files',
      'write_file',
      'edit_file',
      'run_commands',
      'terminal',
      'ask_user',
      'web_search',
      'web_fetch',
    ],
  },
  reviewer: {
    systemPrompt: REVIEWER_PROMPT,
    temperature: 0.5,
    tools: [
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
    ],
  },
};

/** @type {string[]} */
const RoleNames = ['thinker', 'doer', 'reviewer'];

/**
 * Returns a detached copy of the contract for a role.
 * @param {string} role - Role name ('thinker' | 'doer' | 'reviewer').
 * @returns {RoleContract} Contract copy.
 */
function createRoleContract(role) {
  const contract = ROLE_CONTRACTS[role];
  if (!contract) throw new Error(`unknown role: ${role}`);
  return {
    systemPrompt: contract.systemPrompt,
    temperature: contract.temperature,
    tools: [...contract.tools],
  };
}

/**
 * Lists known role names.
 * @returns {string[]} Role names.
 */
function listRoles() {
  /** @type {string[]} */
  const names = [];
  for (const name of RoleNames) names.push(name);
  return names;
}

module.exports = {
  THINKER_PROMPT,
  DOER_PROMPT,
  REVIEWER_PROMPT,
  ROLE_CONTRACTS,
  RoleNames,
  createRoleContract,
  listRoles,
};
