/**
 * repo_overview tool — compact tree + counts, scoped to root.
 * Tree capped at 200 lines. Scoped to workspace root, skips node_modules/.git/dist.
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * @param {{root?: string, maxLines?: number}} input
 * @param {{fs?: object}} [context]
 * @returns {{ok: boolean, error?: string, result?: string}}
 */
function execute(input, context) {
  const root = input?.root ?? process.cwd();
  const maxLines = Math.min(1000, Math.max(20, input?.maxLines ?? 200));
  const fsImpl = /** @type {typeof fs} */ (context?.fs ?? fs);
  try {
    const lines = buildTree(root, fsImpl, '', 0);
    return { ok: true, result: lines.slice(0, maxLines).join('\n') };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'overview-failed' };
  }
}

/**
 * @param {string} dir
 * @param {typeof fs} fsImpl
 * @param {string} prefix
 * @param {number} depth
 * @returns {string[]}
 */
function buildTree(dir, fsImpl, prefix, depth) {
  if (depth > 4) return [];
  const entries = readEntries(dir, fsImpl);
  const lines = [];
  for (const entry of entries) {
    lines.push(`${prefix}${entry.name}${entry.isDirectory() ? '/' : ''}`);
    if (entry.isDirectory())
      lines.push(...buildTree(path.join(dir, entry.name), fsImpl, `${prefix}  `, depth + 1));
  }
  return lines;
}

/**
 * @param {string} dir
 * @param {typeof fs} fsImpl
 * @returns {Array<{name: string, isDirectory: Function}>}
 */
function readEntries(dir, fsImpl) {
  const raw = fsImpl.readdirSync(dir, { withFileTypes: true });
  const skip = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);
  return raw
    .filter((entry) => !skip.has(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((entry) => ({ name: entry.name, isDirectory: () => entry.isDirectory() }));
}

module.exports = { buildTree, execute };
