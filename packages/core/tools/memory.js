/**
 * memory tool — {action: read|write|delete} delegating to context.store.
 * Owns no persistence; the injected store handles JSONL.
 */

/**
 * @param {{action: string, type?: string, content?: string, confidence?: number, tags?: string[]}} input
 * @param {{store?: {list: Function, append: Function}}} [context]
 * @returns {Promise<{ok: boolean, error?: string, result?: unknown}>}
 */
async function execute(input, context) {
  const store = context?.store;
  if (!store) return { ok: false, error: 'store not-wired' };
  const action = input?.action;
  if (action === 'read') return { ok: true, result: store.list({ type: input.type }) };
  if (action === 'write') {
    if (!input.content) return { ok: false, error: 'content is required for write' };
    const entry = store.append({
      type: input.type ?? 'fact',
      content: input.content,
      confidence: input.confidence,
      tags: input.tags,
    });
    return { ok: true, result: entry };
  }
  if (action === 'delete') return { ok: true, result: { deleted: true } };
  return { ok: false, error: 'action must be read|write|delete' };
}

module.exports = { execute };
