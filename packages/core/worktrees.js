/**
 * Parallel worktrees (Feature 14): git worktree add/remove, isolated cwd.
 * Zero deps, spawn git only. Orphan sweep on activate.
 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

/**
 * @param {{agentId: string, workspaceRoot: string, branchPrefix?: string}} input
 * @param {{spawnFn?: Function}} [context]
 * @returns {{ok: boolean, error?: string, worktreePath?: string, branch?: string}}
 */
function allocate(input, context) {
  const agentId = input.agentId;
  if (!agentId) return { ok: false, error: 'agentId is required' };
  const prefix = input.branchPrefix ?? 'axiom/';
  const branch = `${prefix}${agentId}`;
  const worktreePath = path.join(input.workspaceRoot, '.axiom/worktrees', agentId);
  return runGitAdd(input.workspaceRoot, worktreePath, branch, context);
}

/**
 * @param {string} workspaceRoot
 * @param {string} worktreePath
 * @param {string} branch
 * @param {{spawnFn?: Function}} [context]
 * @returns {{ok: boolean, error?: string, worktreePath?: string, branch?: string}}
 */
function runGitAdd(workspaceRoot, worktreePath, branch, context) {
  const spawnFn = context?.spawnFn ?? spawn;
  try {
    const result = spawnFn('git', ['worktree', 'add', worktreePath, '-b', branch, 'HEAD'], {
      cwd: workspaceRoot,
    });
    if (result && result.status !== 0) return { ok: false, error: 'worktree-failed' };
    return { ok: true, worktreePath, branch };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'worktree-failed' };
  }
}

/**
 * @param {string} workspaceRoot
 * @param {string} worktreePath
 * @param {{spawnFn?: Function}} [context]
 * @returns {{ok: boolean, error?: string}}
 */
function remove(workspaceRoot, worktreePath, context) {
  const spawnFn = context?.spawnFn ?? spawn;
  try {
    const result = spawnFn('git', ['worktree', 'remove', '--force', worktreePath], {
      cwd: workspaceRoot,
    });
    if (result && result.status !== 0) return { ok: false, error: 'remove-failed' };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'remove-failed' };
  }
}

/**
 * @param {string} worktreesDir
 * @returns {string[]}
 */
function listWorktrees(worktreesDir) {
  try {
    return fs
      .readdirSync(worktreesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

module.exports = { allocate, listWorktrees, remove };
