/**
 * revert tool — files-only rollback to a target turn. Never truncates
 * chat history; that belongs to the SessionRevertService UI path.
 */

/**
 * @param {{targetTurn: number}} input
 * @param {{revert?: Function}} [context]
 * @returns {Promise<{ok: boolean, error?: string, result?: {targetTurn: number}}>}
 */
async function execute(input, context) {
  const targetTurn = input?.targetTurn;
  if (typeof targetTurn !== 'number') return { ok: false, error: 'targetTurn is required' };
  const revertFn = context?.revert;
  if (typeof revertFn !== 'function') return { ok: false, error: 'revert not-wired' };
  try {
    await revertFn(targetTurn);
    return { ok: true, result: { targetTurn } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'revert-failed' };
  }
}

module.exports = { execute };
