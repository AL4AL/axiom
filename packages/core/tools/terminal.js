/**
 * terminal tool — VS Code-backed semantics in pure core (in-memory).
 * start/exec create entries; Plan/Ask allow read-only commands only.
 */

/**
 * @typedef {{id: string, command: string, status: string, exitCode: number|null, tail: string, createdAt: number}} TerminalEntry
 */

const READ_ONLY = new Set([
  'ls',
  'cat',
  'grep',
  'rg',
  'find',
  'head',
  'tail',
  'wc',
  'diff',
  'git status',
  'git log',
  'git diff',
]);

/** @type {Map<string, TerminalEntry>} */
const terminals = new Map();
let sequence = 0;

/**
 * @param {{action: string, command?: string, terminalId?: string, timeoutMs?: number|null}} input
 * @param {{mode?: string}} [context]
 * @returns {{ok: boolean, error?: string, result?: Record<string, unknown>}}
 */
function execute(input, context) {
  const action = input?.action;
  if (action === 'start' || action === 'exec') return startEntry(input, context);
  if (action === 'poll') return pollEntry(input);
  if (action === 'kill') return killEntry(input);
  if (action === 'list') return listEntries();
  return { ok: false, error: 'unknown-action' };
}

/**
 * @param {{command?: string, timeoutMs?: number|null}} input
 * @param {{mode?: string}} [context]
 * @returns {{ok: boolean, error?: string, result?: Record<string, unknown>}}
 */
function startEntry(input, context) {
  const command = input?.command;
  if (!command) return { ok: false, error: 'command is required' };
  const guard = guardMode(command, context?.mode);
  if (!guard.ok) return guard;
  const entry = createEntry(command, input.timeoutMs ?? null);
  terminals.set(entry.id, entry);
  return { ok: true, result: toResult(entry) };
}

/**
 * @param {string} command
 * @param {number|null} timeoutMs
 * @returns {TerminalEntry}
 */
function createEntry(command, timeoutMs) {
  void timeoutMs;
  sequence += 1;
  return {
    id: `term-${sequence}`,
    command,
    status: 'running',
    exitCode: null,
    tail: `$ ${command}`,
    createdAt: Date.now(),
  };
}

/**
 * @param {string} command
 * @param {string|undefined} mode
 * @returns {{ok: boolean, error?: string}}
 */
function guardMode(command, mode) {
  if (mode !== 'plan' && mode !== 'ask') return { ok: true };
  if (classifyReadOnly(command)) return { ok: true };
  return { ok: false, error: 'read-only-mode: blocked command' };
}

/**
 * @param {{terminalId?: string}} input
 * @returns {{ok: boolean, error?: string, result?: Record<string, unknown>}}
 */
function pollEntry(input) {
  const entry = findEntry(input.terminalId);
  if (!entry) return { ok: false, error: 'unknown-terminal' };
  return { ok: true, result: toResult(entry) };
}

/**
 * @param {{terminalId?: string}} input
 * @returns {{ok: boolean, error?: string, result?: Record<string, unknown>}}
 */
function killEntry(input) {
  const entry = findEntry(input.terminalId);
  if (!entry) return { ok: false, error: 'unknown-terminal' };
  entry.status = 'exited';
  entry.exitCode = entry.exitCode ?? 0;
  return { ok: true, result: toResult(entry) };
}

/**
 * @param {string|undefined} terminalId
 * @returns {TerminalEntry|null}
 */
function findEntry(terminalId) {
  if (!terminalId) return null;
  return terminals.get(terminalId) ?? null;
}

/**
 * @returns {{ok: boolean, result?: Record<string, unknown>}}
 */
function listEntries() {
  const items = [...terminals.values()].map((entry) => toResult(entry));
  return { ok: true, result: { terminals: items } };
}

/**
 * @param {TerminalEntry} entry
 * @returns {Record<string, unknown>}
 */
function toResult(entry) {
  return {
    terminalId: entry.id,
    command: entry.command,
    status: entry.status,
    exitCode: entry.exitCode,
    tail: tailText(entry.tail),
    createdAt: entry.createdAt,
  };
}

/**
 * @param {string} text
 * @returns {string}
 */
function tailText(text) {
  if (typeof text !== 'string' || text.length <= 4000) return String(text ?? '');
  return `${text.slice(0, 2000)}…[truncated]…${text.slice(-2000)}`;
}

/**
 * @param {string} command
 * @returns {boolean}
 */
function classifyReadOnly(command) {
  if (typeof command !== 'string') return false;
  const trimmed = command.trim();
  if (!trimmed) return false;
  if (hasWriteOperators(trimmed)) return false;
  return READ_ONLY.has(baseCommand(trimmed));
}

/**
 * @param {string} command
 * @returns {boolean}
 */
function hasWriteOperators(command) {
  if (command.includes('>') || command.includes('|')) return true;
  if (command.includes('&&') || command.includes(';')) return true;
  return command.includes('$(') || command.includes('`');
}

/**
 * @param {string} command
 * @returns {string}
 */
function baseCommand(command) {
  const parts = command.trim().split(/\s+/);
  if (parts[0] === 'git') return parts.slice(0, 2).join(' ');
  return parts[0] ?? '';
}

module.exports = { classifyReadOnly, execute, tailText };
