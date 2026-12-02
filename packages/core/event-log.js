/**
 * Event log persistence (Feature 2/12): single append-only JSONL.
 * One appendEvent() + one deriveHistory() (in events.js). No bus.
 * Fsync for critical events, buffered TEXT_DELTA, torn-tail truncation.
 */

const fs = require('node:fs');
const path = require('node:path');
const { splitJsonl } = require('./events');

const CRITICAL = new Set([
  'model_request',
  'model_response',
  'tool_call',
  'tool_result',
  'user_message_enqueued',
  'context_compacted',
  'session_started',
  'session_ended',
]);

/**
 * @param {string} sessionDir
 * @returns {string} events.jsonl path
 */
function logPath(sessionDir) {
  return path.join(sessionDir, 'events.jsonl');
}

/**
 * @param {string} sessionDir
 * @param {object} event
 * @param {{buffered?: boolean}} [options]
 * @returns {{ok: boolean, error?: string}}
 */
function appendEvent(sessionDir, event, options) {
  try {
    fs.mkdirSync(sessionDir, { recursive: true });
    const line = `${JSON.stringify(event)}\n`;
    fs.appendFileSync(logPath(sessionDir), line);
    const eventType = /** @type {Record<string, unknown>} */ (event).type;
    if (CRITICAL.has(/** @type {string} */ (eventType)) && !options?.buffered) {
      fsyncFile(logPath(sessionDir));
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'append-failed' };
  }
}

/**
 * @param {string} filePath
 * @returns {void}
 */
function fsyncFile(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
  } catch {
    return;
  }
}

/**
 * @param {string} sessionDir
 * @returns {{events: Array<object>, truncated: boolean}}
 */
function readLog(sessionDir) {
  try {
    const text = fs.readFileSync(logPath(sessionDir), 'utf8');
    const { lines, truncated } = splitJsonl(text);
    if (truncated) truncateTail(logPath(sessionDir), lines);
    return { events: lines.map((line) => JSON.parse(line)), truncated };
  } catch {
    return { events: [], truncated: false };
  }
}

/**
 * @param {string} filePath
 * @param {string[]} lines
 * @returns {void}
 */
function truncateTail(filePath, lines) {
  try {
    fs.writeFileSync(filePath, lines.map((line) => `${line}\n`).join(''));
  } catch {
    return;
  }
}

module.exports = { appendEvent, fsyncFile, logPath, readLog, truncateTail };
