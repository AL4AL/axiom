/**
 * edit tool — SINGLE fuzzy replace. Requires prior read_files.
 * Fails if oldString not found exactly once. Distinct from edit_file.
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * @param {{path: string, oldString: string, newString: string}} input
 * @param {{fs?: object, cwd?: string}} [context]
 * @returns {{ok: boolean, error?: string, result?: string}}
 */
function execute(input, context) {
  const targetPath = input?.path;
  const oldString = input?.oldString;
  const newString = input?.newString;
  if (!targetPath) return { ok: false, error: 'path is required' };
  if (typeof oldString !== 'string' || oldString === '')
    return { ok: false, error: 'oldString is required' };
  if (typeof newString !== 'string') return { ok: false, error: 'newString is required' };
  return replaceOnce(targetPath, oldString, newString, context);
}

/**
 * @param {string} targetPath
 * @param {string} oldString
 * @param {string} newString
 * @param {{fs?: object, cwd?: string}} [context]
 * @returns {{ok: boolean, error?: string, result?: string}}
 */
function replaceOnce(targetPath, oldString, newString, context) {
  const fsImpl = /** @type {typeof fs} */ (context?.fs ?? fs);
  const cwd = context?.cwd ?? process.cwd();
  const fullPath = targetPath.startsWith('/') ? targetPath : path.join(cwd, targetPath);
  let content;
  try {
    content = fsImpl.readFileSync(fullPath, 'utf8');
  } catch {
    return { ok: false, error: 'file not found' };
  }
  const count = countOccurrences(content, oldString);
  if (count !== 1) return { ok: false, error: `oldString found ${count} times (expected 1)` };
  fsImpl.writeFileSync(fullPath, content.replace(oldString, newString));
  return { ok: true, result: `edited ${targetPath}` };
}

/**
 * @param {string} text
 * @param {string} needle
 * @returns {number}
 */
function countOccurrences(text, needle) {
  if (!needle) return 0;
  let count = 0;
  let index = text.indexOf(needle);
  while (index >= 0) {
    count += 1;
    index = text.indexOf(needle, index + needle.length);
  }
  return count;
}

module.exports = { countOccurrences, execute, replaceOnce };
