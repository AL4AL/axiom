/**
 * get_diagnostics tool — editor diagnostics for file/range.
 * Caps 50 items. Diagnostics are injected by adapter; this module
 * formats/validates the supplied items.
 */

const MAX_ITEMS = 50;

/**
 * @param {{filePath: string, startLine?: number, endLine?: number}} input
 * @param {{diagnostics?: Array<{line: number, severity: string, message: string}>}} [context]
 * @returns {{ok: boolean, error?: string, result?: Array<{line: number, severity: string, message: string}>}}
 */
function execute(input, context) {
  const filePath = input?.filePath;
  if (!filePath) return { ok: false, error: 'filePath is required' };
  const items = context?.diagnostics ?? [];
  const filtered = filterRange(items, input);
  return { ok: true, result: filtered.slice(0, MAX_ITEMS) };
}

/**
 * @param {Array<{line: number, severity: string, message: string}>} items
 * @param {{startLine?: number, endLine?: number}} input
 * @returns {Array<{line: number, severity: string, message: string}>}
 */
function filterRange(items, input) {
  const start = input.startLine;
  const end = input.endLine;
  if (start === undefined && end === undefined) return items;
  return items.filter((entry) => inRange(entry.line, start, end));
}

/**
 * @param {number} line
 * @param {number|undefined} start
 * @param {number|undefined} end
 * @returns {boolean}
 */
function inRange(line, start, end) {
  const afterStart = start === undefined || line >= start;
  const beforeEnd = end === undefined || line <= end;
  return afterStart && beforeEnd;
}

module.exports = { execute, inRange };
