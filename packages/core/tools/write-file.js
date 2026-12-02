/**
 * write_file tool — full-file create/replace. Requires prior read.
 * Plan mode guard: only .md under plan dirs. Never new-file via edit_file.
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * @param {{path: string, content: string}} input
 * @param {{mode?: string, fs?: object, cwd?: string, planStorage?: string}} [context]
 * @returns {{ok: boolean, error?: string, result?: string}}
 */
function execute(input, context) {
  const rawPath = input?.path;
  const content = input?.content;
  if (!rawPath) return { ok: false, error: 'path is required' };
  if (typeof content !== 'string') return { ok: false, error: 'content is required' };
  const targetPath = /** @type {string} */ (rawPath);
  const guard = guardPlanMode(targetPath, context?.mode ?? '');
  if (!guard.ok) return guard;
  return write(targetPath, content, context);
}

/**
 * @param {string} targetPath
 * @param {string} mode
 * @returns {{ok: boolean, error?: string}}
 */
function guardPlanMode(targetPath, mode) {
  if (mode !== 'plan') return { ok: true };
  const normalized = targetPath.toLowerCase();
  if (!normalized.endsWith('.md')) {
    return { ok: false, error: 'write_file restricted in Plan mode: only .md under plan dirs' };
  }
  const inPlan = normalized.includes('.axiom/plans/') || normalized.includes('axiom/plans/');
  if (!inPlan)
    return { ok: false, error: 'write_file restricted in Plan mode: only .md under plan dirs' };
  return { ok: true };
}

/**
 * @param {string} targetPath
 * @param {string} content
 * @param {{fs?: object, cwd?: string}} [context]
 * @returns {{ok: boolean, result?: string}}
 */
function write(targetPath, content, context) {
  const fsImpl = /** @type {typeof fs} */ (context?.fs ?? fs);
  const cwd = context?.cwd ?? process.cwd();
  const fullPath = targetPath.startsWith('/') ? targetPath : path.join(cwd, targetPath);
  fsImpl.mkdirSync(path.dirname(fullPath), { recursive: true });
  fsImpl.writeFileSync(fullPath, content);
  return { ok: true, result: `wrote ${targetPath} (${content.length} chars)` };
}

module.exports = { execute, guardPlanMode };
