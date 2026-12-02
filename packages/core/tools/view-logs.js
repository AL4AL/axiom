/**
 * view_logs tool — structured log viewer (Debug mode).
 * Slices context logs with a hard cap of 200 lines.
 */

/**
 * @param {{source?: string, maxLines?: number}} input
 * @param {{logs?: string[]}} [context]
 * @returns {{ok: boolean, error?: string, result?: string, truncated?: boolean}}
 */
function execute(input, context) {
  const logs = context?.logs;
  if (!Array.isArray(logs)) return { ok: false, error: 'logs is required' };
  const maxLines = clamp(input?.maxLines ?? 200, 1, 200);
  const filtered = filterSource(logs, input?.source);
  return sliceLogs(filtered, maxLines);
}

/**
 * @param {string[]} logs
 * @param {string|undefined} source
 * @returns {string[]}
 */
function filterSource(logs, source) {
  if (!source) return logs;
  return logs.filter((line) => line.includes(source));
}

/**
 * @param {string[]} lines
 * @param {number} maxLines
 * @returns {{ok: boolean, result?: string, truncated?: boolean}}
 */
function sliceLogs(lines, maxLines) {
  if (lines.length <= maxLines) return { ok: true, result: lines.join('\n'), truncated: false };
  const sliced = lines.slice(-maxLines);
  return { ok: true, result: sliced.join('\n'), truncated: true };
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

module.exports = { execute };
