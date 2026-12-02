/**
 * AG-UI event emitter — maps tool/status events to AG-UI shapes.
 * Pure JS: buffers events, flushes via injected onEvent sink.
 */

/**
 * @typedef {Record<string, unknown>} AguiEvent
 * @typedef {{onEvent?: (event: AguiEvent) => void}} EmitterOptions
 */

/**
 * @param {AguiEvent[]} events
 * @param {AguiEvent} event
 * @returns {AguiEvent}
 */
function buildEmit(events, event) {
  events.push(event);
  return event;
}

/**
 * @param {AguiEvent[]} events
 * @param {{onEvent?: Function}} options
 * @returns {number}
 */
function buildFlush(events, options) {
  const pending = events.splice(0);
  const sink = options?.onEvent;
  if (typeof sink === 'function') {
    for (const event of pending) sink(event);
  }
  return pending.length;
}

/**
 * @param {EmitterOptions} [options]
 * @returns {{emit: Function, emitTextDelta: Function, emitToolCall: Function, emitToolResult: Function, emitStatus: Function, buffer: Function, flush: Function}}
 */
function createAguiEmitter(options) {
  /** @type {AguiEvent[]} */
  const events = [];

  /**
   * @param {AguiEvent} event
   * @returns {AguiEvent}
   */
  function emit(event) {
    return buildEmit(events, event);
  }

  /**
   * @param {string} delta
   * @param {string|undefined} messageId
   * @returns {AguiEvent}
   */
  function emitTextDelta(delta, messageId) {
    return emit({ type: 'TEXT_DELTA', delta, messageId: messageId ?? null });
  }

  /**
   * @param {string} toolCallId
   * @param {string} toolName
   * @param {Record<string, unknown>} args
   * @returns {AguiEvent}
   */
  function emitToolCall(toolCallId, toolName, args) {
    return emit({ type: 'TOOL_CALL_START', toolCallId, toolName, args });
  }

  /**
   * @param {string} toolCallId
   * @param {unknown} result
   * @returns {AguiEvent}
   */
  function emitToolResult(toolCallId, result) {
    return emit({ type: 'TOOL_RESULT', toolCallId, result });
  }

  /**
   * @param {string} status
   * @param {string|undefined} message
   * @returns {AguiEvent}
   */
  function emitStatus(status, message) {
    return emit({ type: 'STATE', status, message: message ?? '' });
  }

  /**
   * @returns {AguiEvent[]}
   */
  function buffer() {
    return [...events];
  }

  /**
   * @returns {number}
   */
  function flush() {
    return buildFlush(events, /** @type {{onEvent?: Function}} */ (options ?? {}));
  }

  return { emit, emitTextDelta, emitToolCall, emitToolResult, emitStatus, buffer, flush };
}

module.exports = { createAguiEmitter };
