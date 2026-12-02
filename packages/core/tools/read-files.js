/**
 * read_files tool — partial reads with hard caps 500/2000/50000.
 * Pages, never whole large files. Truncated lines marked.
 */

const fs = require('node:fs');

/**
 * @param {{path: string, startLine?: number, endLine?: number, maxLines?: number, maxCharsPerLine?: number, maxTotalChars?: number}} input
 * @param {{fs?: object, cwd?: string}} [context]
 * @returns {{ok: boolean, result?: string, truncated?: boolean, totalLines?: number, error?: string}}
 */
function execute(input, context) {
  const targetPath = input?.path;
  if (!targetPath) return { ok: false, error: 'path is required' };
  const maxLines = clamp(input.maxLines ?? 200, 1, 500);
  const maxCharsPerLine = clamp(input.maxCharsPerLine ?? 1000, 1, 2000);
  const maxTotalChars = clamp(input.maxTotalChars ?? 20000, 100, 50000);
  const startLine = Math.max(1, input.startLine ?? 1);
  const endLine = input.endLine ?? startLine + maxLines - 1;
  const fsImpl = /** @type {typeof fs} */ (context?.fs ?? fs);
  try {
    const cwd = context?.cwd ?? process.cwd();
    const fullPath = /** @type {string} */ (targetPath).startsWith('/')
      ? targetPath
      : `${cwd}/${targetPath}`;
    const text = fsImpl.readFileSync(fullPath, 'utf8');
    return sliceText(text, startLine, endLine, maxLines, maxCharsPerLine, maxTotalChars);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'read-failed' };
  }
}

/**
 * @param {string} text
 * @param {number} startLine
 * @param {number} endLine
 * @param {number} maxLines
 * @param {number} maxCharsPerLine
 * @param {number} maxTotalChars
 * @returns {{ok: boolean, result: string, truncated: boolean, totalLines: number}}
 */
function sliceText(text, startLine, endLine, maxLines, maxCharsPerLine, maxTotalChars) {
  const lines = text.split('\n');
  const end = Math.min(endLine, startLine + maxLines - 1);
  let result = '';
  let truncated = false;
  for (let i = startLine; i <= end; i += 1) {
    const line = lines[i - 1] ?? '';
    const clipped =
      line.length > maxCharsPerLine ? `${line.slice(0, maxCharsPerLine)}[…truncated]` : line;
    if (clipped.length > maxCharsPerLine) truncated = true;
    result += `${clipped}\n`;
    if (result.length > maxTotalChars) {
      result = result.slice(0, maxTotalChars);
      truncated = true;
      break;
    }
  }
  if (end < lines.length) truncated = true;
  return { ok: true, result: result.trimEnd(), truncated, totalLines: lines.length };
}

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

module.exports = { execute, sliceText };
