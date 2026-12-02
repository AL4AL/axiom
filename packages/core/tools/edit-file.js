/**
 * edit_file tool — incremental diff patch. Exact context required.
 * Input {path, patch (unified hunks)} or {path, patches:[...]}.
 * Never used to create brand-new file (use write_file).
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * @param {{path: string, patch?: string, patches?: Array<object>}} input
 * @param {{fs?: object, cwd?: string}} [context]
 * @returns {{ok: boolean, error?: string, result?: string}}
 */
function execute(input, context) {
  const targetPath = input?.path;
  if (!targetPath) return { ok: false, error: 'path is required' };
  const hunks = input.patches ?? (input.patch ? [{ patch: input.patch }] : []);
  if (hunks.length === 0) return { ok: false, error: 'patch is required' };
  return applyHunks(targetPath, hunks, context);
}

/**
 * @param {string} targetPath
 * @param {Array<object>} hunks
 * @param {{fs?: object, cwd?: string}} [context]
 * @returns {{ok: boolean, error?: string, result?: string}}
 */
function applyHunks(targetPath, hunks, context) {
  const fsImpl = /** @type {typeof fs} */ (context?.fs ?? fs);
  const cwd = context?.cwd ?? process.cwd();
  const fullPath = targetPath.startsWith('/') ? targetPath : path.join(cwd, targetPath);
  if (!fsImpl.existsSync(fullPath)) return { ok: false, error: 'use write_file for new files' };
  let content = fsImpl.readFileSync(fullPath, 'utf8');
  for (const hunk of hunks) {
    const patch = /** @type {Record<string, unknown>} */ (hunk);
    const applied = applyPatch(content, String(patch.patch ?? ''));
    if (!applied.ok) return applied;
    content = String(applied.result);
  }
  fsImpl.writeFileSync(fullPath, content);
  return { ok: true, result: `patched ${targetPath} (${hunks.length} hunks)` };
}

/**
 * @param {string} content
 * @param {string} patch
 * @returns {{ok: boolean, error?: string, result?: string}}
 */
function applyPatch(content, patch) {
  const hunks = parseHunks(patch);
  if (hunks.length === 0) return { ok: true, result: content };
  let next = content;
  for (const hunk of hunks) {
    if (!next.includes(hunk.oldText)) return { ok: false, error: 'context not found' };
    next = next.replace(hunk.oldText, hunk.newText);
  }
  return { ok: true, result: next };
}

/**
 * @param {string} patch
 * @returns {Array<{oldText: string, newText: string}>}
 */
function parseHunks(patch) {
  const lines = patch.split('\n');
  /** @type {Array<{oldText: string, newText: string}>} */
  const hunks = [];
  /** @type {string[]} */
  let oldText = [];
  /** @type {string[]} */
  let newText = [];
  const flush = () => {
    if (oldText.length > 0 || newText.length > 0) {
      hunks.push({ oldText: oldText.join('\n'), newText: newText.join('\n') });
      oldText = [];
      newText = [];
    }
  };
  for (const line of lines) {
    if (line.startsWith('-') && !line.startsWith('---')) oldText.push(line.slice(1));
    else if (line.startsWith('+') && !line.startsWith('+++')) newText.push(line.slice(1));
    else if (line.startsWith('@@') || line.startsWith('diff') || line.startsWith('index')) flush();
    else if (line.startsWith(' ') || line === '') {
      oldText.push(line.slice(1));
      newText.push(line.slice(1));
    }
  }
  flush();
  return hunks;
}

module.exports = { applyHunks, applyPatch, execute, parseHunks };
