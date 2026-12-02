/**
 * Context manager (Feature 6/15): 5-turn verbatim T1, summary T2,
 * archive T3. Percentage-only compaction (default 80% window).
 * shape() runs on derived history; countTokens on shaped only.
 */

/**
 * @typedef {{window: number, maxPercent: number}} WindowInfo
 */

const DEFAULT_PERCENT = 0.8;
const VERBATIM_TURNS = 5;

/**
 * @param {Array<object>} history
 * @param {number} window
 * @param {number} percent
 * @returns {{trigger: boolean, percentUsed: number, currentTokens: number, reason?: string}}
 */
function shouldCompact(history, window, percent) {
  const normalizedWindow = window > 0 ? window : 128000;
  const threshold = typeof percent === 'number' ? percent : DEFAULT_PERCENT;
  const currentTokens = countTokens(history);
  const percentUsed = currentTokens / normalizedWindow;
  if (percentUsed >= threshold) {
    return { trigger: true, percentUsed, currentTokens, reason: 'percent_of_window' };
  }
  return { trigger: false, percentUsed, currentTokens };
}

/**
 * Totally orders history into turns; returns last N turns verbatim.
 * Turns older than N collapse to a single summary placeholder.
 * @param {Array<Record<string, unknown>>} history
 * @param {string} agentId
 * @returns {Array<object>} shaped messages
 */
function shape(history, agentId) {
  void agentId;
  const items = history ?? [];
  if (items.length <= VERBATIM_TURNS) return items;
  const recent = items.slice(-VERBATIM_TURNS);
  const olderCount = items.length - VERBATIM_TURNS;
  const summary = {
    role: 'system',
    content: `[Turns 1-${olderCount} summarized. Full verbatim archived. Use read_archive with contains + limits.]`,
  };
  return [summary, ...recent];
}

/**
 * Saves full pre-compaction history to archive file, returns path.
 * @param {string} archiveDir
 * @param {string} agentId
 * @param {Array<object>} toCompact
 * @param {string} summary
 * @returns {string} archive path
 */
function saveArchive(archiveDir, agentId, toCompact, summary) {
  const fs = require('node:fs');
  const path = require('node:path');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${agentId}-archive-${timestamp}.json`;
  const filepath = path.join(archiveDir, filename);
  fs.mkdirSync(archiveDir, { recursive: true });
  fs.writeFileSync(
    filepath,
    JSON.stringify(
      { agentId, compactedAt: new Date().toISOString(), summary, history: toCompact },
      null,
      2
    )
  );
  return filepath;
}

/**
 * Expands one assistant message for the model (recent media carried as-is,
 * older turns arrive here as text placeholders per Feature 13).
 * @param {Array<object>} history
 * @returns {Array<object>}
 */
function expandPlaceholders(history) {
  return (history ?? []).map((item) => {
    const record = /** @type {Record<string, unknown>} */ (item);
    if (typeof record.content === 'string' && record.content.startsWith('[Earlier attachment')) {
      return { role: 'user', content: record.content };
    }
    return item;
  });
}

/**
 * Approx tokens: chars/4 heuristic, shaped history only. Media in T1 counted
 * via user message estimate in caller; this stays sync and cheap.
 * @param {Array<object>} history
 * @returns {number}
 */
function countTokens(history) {
  let total = 0;
  for (const item of history ?? []) {
    const record = /** @type {Record<string, unknown>} */ (item);
    const text =
      typeof record.content === 'string' ? record.content : JSON.stringify(record.content ?? '');
    total += Math.ceil(text.length / 4);
  }
  return total;
}

module.exports = { countTokens, expandPlaceholders, saveArchive, shape, shouldCompact };
