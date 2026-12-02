/**
 * goal tool — start/pause/resume long objective. Arms persistent goal,
 * stops turn, loop continues.
 */

/**
 * @param {{action: string, objective?: string}} input
 * @param {{current?: object}} [context]
 * @returns {{ok: boolean, error?: string, result?: object}}
 */
function execute(input, context) {
  const action = input?.action;
  if (!action) return { ok: false, error: 'action is required' };
  /** @type {Record<string, {startGoal: (objective: string) => {ok: boolean, error?: string, result?: object}}>} */
  const map = {
    start: { startGoal: (objective) => startGoal(objective) },
    pause: { startGoal: (objective) => stopGoal(objective, 'paused') },
    resume: { startGoal: (objective) => stopGoal(objective, 'resumed') },
    clear: { startGoal: (objective) => stopGoal(objective, 'cleared') },
  };
  if (!map[action]) return { ok: false, error: `unknown-action:${action}` };
  const current = /** @type {Record<string, unknown>|undefined} */ (
    /** @type {unknown} */ (context?.current)
  );
  const fallback = typeof current?.objective === 'string' ? current.objective : '';
  return map[action].startGoal(input.objective ?? fallback);
}

/**
 * @param {string} objective
 * @returns {{ok: boolean, error?: string, result?: object}}
 */
function startGoal(objective) {
  if (!objective) return { ok: false, error: 'objective is required for start' };
  return { ok: true, result: { status: 'active', objective } };
}

/**
 * @param {string} objective
 * @param {string} status
 * @returns {{ok: boolean, result?: object}}
 */
function stopGoal(objective, status) {
  return { ok: true, result: { status, objective } };
}

module.exports = { execute, startGoal, stopGoal };
