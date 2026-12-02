/**
 * read_archive tool — filtered compacted history.
 * Caps 50 matches / 50000 chars. Description tells agent when to use.
 */

const fs = require('node:fs');

/**
 * @param {{path: string, contains?: string, turnRange?: {start: number, end: number}, maxMatches?: number, maxChars?: number}} input
 * @param {{fs?: object}} [context]
 * @returns {{ok: boolean, result?: string, truncated?: boolean, error?: string}}
 */
function execute(input, context) {
  const archivePath = input?.path;
  if (!archivePath) return { ok: false, error: 'path is required' };
  const fsImpl = /** @type {typeof fs} */ (context?.fs ?? fs);
  try {
    const raw = fsImpl.readFileSync(archivePath, 'utf8');
    const parsed = /** @type {Record<string, unknown>} */ (JSON.parse(raw));
    const history = /** @type {Array<Record<string, unknown>>} */ (parsed.history ?? []);
    const filtered = filterHistory(history, input);
    const maxMatches = Math.min(50, Math.max(1, input.maxMatches ?? 20));
    const capped = sliceMatches(filtered, maxMatches, input.maxChars ?? 10000);
    return { ok: true, result: capped.text, truncated: capped.truncated };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'read-failed' };
  }
}

/**
 * @param {Array<Record<string, unknown>>} history
 * @param {{contains?: string, turnRange?: {start: number, end: number}}} input
 * @returns {Array<Record<string, unknown>>}
 */
function filterHistory(history, input) {
  let items = history;
  if (input.turnRange) {
    items = items.filter((entry) => {
      const turn = Number(entry.turn ?? 0);
      return (
        turn >= (input.turnRange?.start ?? 0) &&
        turn <= (input.turnRange?.end ?? Number.MAX_SAFE_INTEGER)
      );
    });
  }
  if (input.contains) {
    const needle = input.contains;
    items = items.filter((entry) => JSON.stringify(entry).includes(needle));
  }
  return items;
}

/**
 * @param {Array<Record<string, unknown>>} items
 * @param {number} maxMatches
 * @param {number} maxChars
 * @returns {{text: string, truncated: boolean}}
 */
function sliceMatches(items, maxMatches, maxChars) {
  const limited = items.slice(0, maxMatches);
  let text = '';
  let truncated = items.length > maxMatches;
  for (const item of limited) {
    const line = JSON.stringify(item);
    if (text.length + line.length > maxChars) {
      truncated = true;
      break;
    }
    text += `${line}\n`;
  }
  return { text: text.trimEnd(), truncated };
}

module.exports = { execute, filterHistory, sliceMatches };
