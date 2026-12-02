/**
 * Slow-repo guard for snapshot tracking: timeout race, disable decision,
 * and the init message shown while the first snapshot runs.
 */

/**
 * Race `fn` against a timer. Resolves with the fn result or rejects
 * on timeout. The timer is always cleared.
 * @template T
 * @param {() => Promise<T>} fn
 * @param {number} timeoutMs
 * @returns {Promise<T>}
 */
function withSnapshotTimeout(fn, timeoutMs) {
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timer = null;
  const timeout = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('snapshot-timeout')), timeoutMs);
  });
  const raced = Promise.race([fn(), timeout]);
  return raced.finally(() => {
    if (timer !== null) clearTimeout(timer);
  });
}

/**
 * Decide whether snapshots should be disabled for this project.
 * @param {{disabled?: boolean, timedOut?: boolean, slow?: boolean}} state
 * @returns {boolean}
 */
function shouldDisable(state) {
  if (state.disabled === true) return true;
  if (state.timedOut === true) return true;
  return state.slow === true;
}

/**
 * Build the in-chat spinner message shown during initial snapshot.
 * @param {number} timeoutMs
 * @returns {string}
 */
function buildInitMessage(timeoutMs) {
  return `Initializing snapshot… (giving up after ${Math.round(timeoutMs / 1000)}s if the repo is slow)`;
}

module.exports = { withSnapshotTimeout, shouldDisable, buildInitMessage };
