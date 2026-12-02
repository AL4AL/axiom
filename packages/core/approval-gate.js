const sounds = require('./sounds');

/**
 * Core approval gate (Feature 17 hook point for `needsYou`).
 * Central gate before every `execute` (Discussion #5). The dialog itself
 * renders in the VS Code adapter (`approval-ui.js`); the blocked-on-user
 * moment originates here, so the sound hook belongs on this core side.
 */

/**
 * @param {{soundsConfig?: object, deps?: object, resolve?: Function}} [options]
 * @returns {{request: Function}}
 */
function createApprovalGate(options) {
  const opts = /** @type {{soundsConfig?: object, deps?: object, resolve?: Function}} */ (
    options ?? {}
  );
  const soundsConfig = opts.soundsConfig;
  const deps = opts.deps;
  const resolve = opts.resolve;
  /**
   * @param {{tool?: string, input?: object}} toolCall - The pending tool call.
   * @returns {Promise<{ok: boolean, error?: string, tool?: string}>} From resolve, or approval-required.
   */
  async function request(toolCall) {
    const tool = toolCall && typeof toolCall.tool === 'string' ? toolCall.tool : 'unknown';
    sounds.playSound('needsYou', soundsConfig, deps);
    if (typeof resolve === 'function') return resolve(toolCall);
    return { ok: false, error: 'approval-required', tool };
  }
  return { request };
}

module.exports = { createApprovalGate };
