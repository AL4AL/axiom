/**
 * review_feedback tool — Reviewer structured feedback (Code mode).
 * Rejects empty unacceptedItems; counts validated findings.
 */

/**
 * @typedef {{file: string, line: number, issue: string}} ReviewItem
 */

/**
 * @param {{unacceptedItems?: ReviewItem[], summary?: string}} input
 * @returns {{ok: boolean, error?: string, result?: {count: number, summary?: string}}}
 */
function execute(input) {
  const items = input?.unacceptedItems;
  if (!Array.isArray(items)) return { ok: false, error: 'unacceptedItems is required' };
  if (items.length === 0) return { ok: false, error: 'unacceptedItems must not be empty' };
  const bad = items.find((item) => !isReviewItem(item));
  if (bad) return { ok: false, error: `invalid-item:${String(bad)}` };
  return { ok: true, result: { count: items.length, summary: input.summary ?? '' } };
}

/**
 * @param {unknown} value
 * @returns {value is ReviewItem}
 */
function isReviewItem(value) {
  if (!value || typeof value !== 'object') return false;
  const record = /** @type {Record<string, unknown>} */ (value);
  if (typeof record.file !== 'string' || !record.file) return false;
  if (typeof record.line !== 'number' || !Number.isFinite(record.line)) return false;
  if (typeof record.issue !== 'string' || !record.issue) return false;
  return true;
}

module.exports = { execute, isReviewItem };
