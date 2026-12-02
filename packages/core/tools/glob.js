/**
 * glob tool — pattern file discovery. Wraps rg --files / find.
 * Returns matching paths, not contents. Caps results.
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * @param {{pattern: string, cwd?: string, maxResults?: number}} input
 * @param {{fs?: object}} [context]
 * @returns {{ok: boolean, result?: string[], error?: string}}
 */
function execute(input, context) {
  const pattern = input?.pattern;
  if (!pattern) return { ok: false, error: 'pattern is required' };
  const maxResults = Math.min(200, Math.max(1, input.maxResults ?? 50));
  const base = input.cwd ?? process.cwd();
  const fsImpl = /** @type {typeof fs} */ (context?.fs ?? fs);
  try {
    const matches = collect(base, fsImpl).filter((entry) => globMatch(entry, pattern));
    return { ok: true, result: matches.slice(0, maxResults) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'glob-failed' };
  }
}

/**
 * @param {string} root
 * @param {typeof fs} fsImpl
 * @returns {string[]}
 */
function collect(root, fsImpl) {
  /** @type {string[]} */
  const out = [];
  walk(root, fsImpl, out, 0);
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
    const relative = path.relative(process.cwd(), full);
    if (entry.isDirectory()) walk(full, fsImpl, out, depth + 1);
    else out.push(relative);
  }
}

/**
 * @param {string} value
 * @param {string} pattern
 * @returns {boolean}
 */
function globMatch(value, pattern) {
  if (pattern === '*') return true;
  const source = toRegex(pattern);
  return new RegExp(`^${source}$`).test(value);
}

/**
 * @param {string} pattern
 * @returns {string}
 */
function toRegex(pattern) {
  let out = '';
  for (let i = 0; i < pattern.length; i += 1) {
    if (pattern[i] === '*' && pattern[i + 1] === '*') {
      out += '.*';
      i += 1;
    } else if (pattern[i] === '*') out += '[^/]*';
    else if (pattern[i] === '?') out += '.';
    else out += escapeRegExp(pattern[i]);
  }
  return out;
}

/**
 * @param {string} char
 * @returns {string}
 */
function escapeRegExp(char) {
  return '.+^${}()|[]\\'.includes(char) ? `\\${char}` : char;
}

module.exports = { collect, execute, globMatch };
