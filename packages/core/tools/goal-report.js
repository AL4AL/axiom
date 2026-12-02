/**
 * goal_report tool — complete/blocked with reason. Root worker only.
 * Completion is model report, not verification. No permission grant.
 */

/**
 * @param {{status: string, reason: string}} input
 * @param {{isRoot?: boolean}} [context]
 * @returns {{ok: boolean, error?: string, result?: {status: string, reason: string}}}
 */
function execute(input, context) {
  if (context?.isRoot === false) return { ok: false, error: 'goal_report is root-worker only' };
  const status = input?.status;
  if (status !== 'complete' && status !== 'blocked')
    return { ok: false, error: 'status must be complete|blocked' };
  const reason = input?.reason;
  if (!reason) return { ok: false, error: 'reason is required' };
  return { ok: true, result: { status, reason } };
}

module.exports = { execute };
