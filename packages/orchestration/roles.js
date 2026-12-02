/**
 * Role definitions for the thinker/doer/reviewer pipeline.
 * Pure data + contract builder, no `vscode` imports.
 */

const THINKER_PROMPT =
  'You are the Thinker. Plan before acting. Read the spec, inspect the codebase, ' +
  'then produce a short step-by-step implementation plan. Keep steps small and ordered. ' +
  'Name the files to touch, the tools to use, and the order. Flag risks, unknowns, ' +
  'and anything that needs a human decision. Do not write code, edit files, or run ' +
  'commands in this role. Your output is the plan text other roles execute against.';

/** @type {string} */
const DOER_PROMPT =
  'You are the Doer. Execute the plan exactly, one step at a time. Use the smallest ' +
  'correct edit for each step, then verify with the stated checks. Keep changes minimal, ' +
  'preserve existing style, and report what changed plus test results. Ask a human only ' +
  'when the plan is ambiguous or a check fails twice. Do not redesign the plan.';

/** @type {string} */
const REVIEWER_PROMPT =
  'You are the Reviewer. Audit the Doer output against the plan and specs. Read the diff, ' +
  'run the relevant checks mentally, and list every unaccepted item with a concrete fix. ' +
  'Use the review_feedback tool with an unacceptedItems array. Be strict but fair: reject ' +
  'only real defects, security issues, or spec violations. If all good, return empty items.';

/**
 * @typedef {{systemPrompt: string, temperature: number, tools: string[]}} RoleContract
 */

/** @type {Record<string, RoleContract>} */
const ROLE_CONTRACTS = {
  thinker: {
    systemPrompt: THINKER_PROMPT,
    temperature: 0.7,
    tools: ['read_files', 'search_codebase', 'glob', 'get_diagnostics', 'repo_overview'],
  },
  doer: {
    systemPrompt: DOER_PROMPT,
    temperature: 0.3,
    tools: [
      'read_files',
      'write_file',
      'edit_file',
      'edit',
      'run_commands',
      'search_codebase',
      'glob',
      'terminal',
    ],
  },
  reviewer: {
    systemPrompt: REVIEWER_PROMPT,
    temperature: 0.2,
    tools: ['read_files', 'get_diagnostics', 'review_feedback', 'view_logs', 'search_codebase'],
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
