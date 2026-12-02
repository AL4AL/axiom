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
  const emit = (/** @type {AguiEvent} */ event) => buildEmit(events, event);
  const emitTextDelta = (/** @type {string} */ delta, /** @type {string|undefined} */ messageId) =>
    emit({ type: 'TEXT_DELTA', delta, messageId: messageId ?? null });
  const emitToolCall = (
    /** @type {string} */ toolCallId,
    /** @type {string} */ toolName,
    /** @type {Record<string, unknown>} */ args
  ) => emit({ type: 'TOOL_CALL_START', toolCallId, toolName, args });
  const emitToolResult = (/** @type {string} */ toolCallId, /** @type {unknown} */ result) =>
    emit({ type: 'TOOL_RESULT', toolCallId, result });
  const emitStatus = (/** @type {string} */ status, /** @type {string|undefined} */ message) =>
    emit({ type: 'STATE', status, message: message ?? '' });
  const buffer = () => [...events];
  const flush = () => buildFlush(events, /** @type {{onEvent?: Function}} */ (options ?? {}));
  return { emit, emitTextDelta, emitToolCall, emitToolResult, emitStatus, buffer, flush };
}

module.exports = { createAguiEmitter };
