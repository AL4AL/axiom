/**
 * search_codebase tool — grep/rg with glob/path narrowing.
 * Caps 20 matches, snippet 500 chars. rg via rtk prefix if enabled.
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * @param {{pattern: string, path?: string, glob?: string, maxMatches?: number}} input
 * @param {{fs?: object, cwd?: string}} [context]
 * @returns {{ok: boolean, result?: Array<{file: string, line: number, snippet: string}>, error?: string}}
 */
function execute(input, context) {
  const pattern = input?.pattern;
  if (!pattern) return { ok: false, error: 'pattern is required' };
  const maxMatches = Math.min(200, Math.max(1, input.maxMatches ?? 20));
  const base = input.path ?? context?.cwd ?? process.cwd();
  const fsImpl = /** @type {typeof fs} */ (context?.fs ?? fs);
  try {
    const matches = search(pattern, base, fsImpl, input.glob ?? '');
    return { ok: true, result: matches.slice(0, maxMatches) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'search-failed' };
  }
}

/**
 * @param {string} pattern
 * @param {string} base
 * @param {typeof fs} fsImpl
 * @param {string} globFilter
 * @returns {Array<{file: string, line: number, snippet: string}>}
 */
function search(pattern, base, fsImpl, globFilter) {
  const regex = new RegExp(pattern);
  const files = collectFiles(base, fsImpl);
  const matches = [];
  for (const file of files) {
    if (globFilter && !globMatch(file, globFilter)) continue;
    const result = grepFile(file, regex, fsImpl);
    if (result) matches.push(...result);
  }
  return matches;
}

/**
 * @param {string} base
 * @param {typeof fs} fsImpl
 * @returns {string[]}
 */
function collectFiles(base, fsImpl) {
  /** @type {string[]} */
  const out = [];
  walk(base, fsImpl, out, 0);
  return out;
}

/**
 * @param {string} dir
 * @param {typeof fs} fsImpl
 * @param {string[]} out
 * @param {number} depth
 * @returns {void}
 */
function walk(dir, fsImpl, out, depth) {
  if (depth > 6) return;
  const skip = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);
  let entries;
  try {
    entries = fsImpl.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, fsImpl, out, depth + 1);
    else if (entry.isFile()) out.push(full);
  }
}

/**
 * @param {string} file
 * @param {RegExp} regex
 * @param {typeof fs} fsImpl
 * @returns {Array<{file: string, line: number, snippet: string}>}
 */
function grepFile(file, regex, fsImpl) {
  const text = fsImpl.readFileSync(file, 'utf8');
  const lines = text.split('\n');
  const matches = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (regex.test(lines[i])) {
      matches.push({ file, line: i + 1, snippet: lines[i].slice(0, 500) });
    }
  }
  return matches;
}

/**
 * @param {string} value
 * @param {string} pattern
 * @returns {boolean}
 */
function globMatch(value, pattern) {
  if (pattern === '*') return true;
  const source = pattern
    .split('*')
    .map((part) => part.replace(/[.+^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${source}$`).test(value);
}

module.exports = { collectFiles, execute, grepFile, search };
