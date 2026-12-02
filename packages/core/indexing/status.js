/**
 * In-memory indexing status emitter. Events use the fixed names
 * indexing.started / progress / completed / error.
 */

/**
 * @typedef {{type: string, data: Record<string, unknown>}} StatusEvent
 */

/**
 * @returns {{emit: Function, on: Function, getStatus: Function}}
 */
function createIndexingStatus() {
  /** @type {StatusEvent[]} */
  const events = [];
  /** @type {Map<string, Function[]>} */
  const listeners = new Map();
  /**
   * @param {string} type
   * @param {Record<string, unknown>} data
   * @returns {StatusEvent}
   */
  function emit(type, data) {
    const event = { type, data };
    events.push(event);
    const fns = listeners.get(type) ?? [];
    for (const fn of fns) fn(event);
    return event;
  }
  /**
   * @param {string} type
   * @param {Function} fn
   * @returns {void}
   */
  function on(type, fn) {
    const fns = listeners.get(type) ?? [];
    fns.push(fn);
    listeners.set(type, fns);
  }
  /**
   * @returns {StatusEvent[]}
   */
  function getStatus() {
    return events.slice();
  }
  return { emit, on, getStatus };
}

module.exports = { createIndexingStatus };
