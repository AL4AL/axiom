const sounds = require('./sounds');

/**
 * Agent runtime sound hook carrier (Feature 17).
 * Fires `complete` after the loop goes idle and `error` on park/interrupt.
 * The full hybrid turn loop lands in Phase 3; this file carries the sound
 * hook points so adapters and tests can rely on the wiring today.
 * Sub-agent inner turns never chime: only the root completion fires.
 */

/**
 * @param {{soundsConfig?: object, deps?: object}} [options]
 * @returns {{run: Function, complete: Function, fail: Function}}
 */
function createAgentRuntime(options) {
  const opts = /** @type {{soundsConfig?: object, deps?: object}} */ (options ?? {});
  const soundsConfig = opts.soundsConfig;
  const deps = opts.deps;
  /** @returns {boolean} */
  function complete() {
    return sounds.playSound('complete', soundsConfig, deps);
  }
  /** @returns {boolean} */
  function fail() {
    return sounds.playSound('error', soundsConfig, deps);
  }
  /**
   * Runs one turn via the injected executor and chimes the outcome.
   * @param {Function} execute - async () => { ok: boolean, parked?: boolean }
   * @returns {Promise<object>} the executor result, or { ok: false } on throw
   */
  async function run(execute) {
    try {
      const result = await execute();
      if (result && result.ok === false) fail();
      else complete();
      return result ?? { ok: true };
    } catch {
      fail();
      return { ok: false, error: 'interrupted' };
    }
  }
  return { run, complete, fail };
}

module.exports = { createAgentRuntime };
