/**
 * unrevert tool — redo: re-applies reverted agent file state only.
 * Delegates to context.unrevert(); never touches chat history.
 */

/**
 * @param {Record<string, unknown>} [input]
 * @param {{unrevert?: Function}} [context]
 * @returns {Promise<{ok: boolean, error?: string, result?: {ok: boolean}}>}
 */
async function execute(input, context) {
  void input;
  const unrevertFn = context?.unrevert;
  if (typeof unrevertFn !== 'function') return { ok: false, error: 'unrevert not-wired' };
  try {
    await unrevertFn();
    return { ok: true, result: { ok: true } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'unrevert-failed' };
  }
}

module.exports = { execute };
