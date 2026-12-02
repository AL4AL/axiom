/**
 * Extension logging per official docs (Common Capabilities / vscode-api).
 * LogOutputChannel: createOutputChannel(name, {log:true}) with levels.
 * Plain fallback channel when the host predates log:true.
 */

/**
 * @typedef {{info?: Function, warn?: Function, error?: Function, debug?: Function, trace?: Function, appendLine?: Function, show?: Function, dispose?: Function}} ChannelLike
 * @param {{createOutputChannel: Function}} windowApi
 * @param {string} name
 * @returns {ChannelLike}
 */
function createChannel(windowApi, name) {
  const factory = windowApi.createOutputChannel;
  try {
    return factory(name, { log: true });
  } catch {
    return factory(name);
  }
}

/**
 * @param {{createOutputChannel: Function}} windowApi
 * @param {{channelName?: string, showOnActivate?: boolean}} [deps]
 * @returns {{info: Function, warn: Function, error: Function, debug: Function, trace: Function, show: Function, dispose: Function}}
 */
function createAxiomLogger(windowApi, deps) {
  const name = deps?.channelName ?? 'Axiom';
  const channel = createChannel(windowApi, name);
  /**
   * @param {string} level
   * @param {string} message
   * @returns {void}
   */
  function write(level, message) {
    const fn = /** @type {Record<string, Function>} */ (/** @type {unknown} */ (channel))[level];
    if (typeof fn === 'function') fn(message);
    if (typeof channel.appendLine === 'function') channel.appendLine(`[${level}] ${message}`);
  }
  const show = () => {
    if (typeof channel.show === 'function') channel.show(true);
  };
  const dispose = () => {
    if (typeof channel.dispose === 'function') channel.dispose();
  };
  if (deps?.showOnActivate) show();
  return {
    info: (/** @type {string} */ m) => write('info', m),
    warn: (/** @type {string} */ m) => write('warn', m),
    error: (/** @type {string} */ m) => write('error', m),
    debug: (/** @type {string} */ m) => write('debug', m),
    trace: (/** @type {string} */ m) => write('trace', m),
    show,
    dispose,
  };
}

module.exports = { createAxiomLogger };
