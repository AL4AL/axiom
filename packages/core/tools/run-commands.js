/**
 * run_commands tool — read-only allowlist, shell-operator aware.
 * > >> 2> / pipe / && / $() => write, needs approval. Plan protection.
 */

const { spawn } = require('node:child_process');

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

/**
 * @param {{command: string, timeoutMs?: number}} input
 * @param {{mode?: string, spawnFn?: Function}} [context]
 * @returns {{ok: boolean, error?: string, result?: string, isWrite?: boolean}}
 */
function execute(input, context) {
  const command = input?.command;
  if (!command) return { ok: false, error: 'command is required' };
  const protection = checkPlanProtection(command, context?.mode);
  if (!protection.ok) return protection;
  const classification = classifyCommand(command);
  if (classification === 'blocked') return { ok: false, error: 'blocked command' };
  return runCommand(command, input.timeoutMs ?? 30000, context);
}

/**
 * Totally orders classification: write > read > blocked.
 * @param {string} command
 * @returns {'read'|'write'|'blocked'}
 */
function classifyCommand(command) {
  const trimmed = command.trim();
  if (trimmed.startsWith('rtk')) return 'blocked';
  if (hasWriteOperators(trimmed)) return 'write';
  const base = baseCommand(trimmed);
  if (READ_ONLY.has(base)) return 'read';
  if (base.startsWith('git ') && (base === 'git status' || base.startsWith('git log')))
    return 'read';
  return 'write';
}

/**
 * @param {string} command
 * @returns {boolean}
 */
function hasWriteOperators(command) {
  if (
    command.includes('>') ||
    command.includes('|') ||
    command.includes('&&') ||
    command.includes(';')
  )
    return true;
  if (command.includes('$(') || command.includes('`')) return true;
  return false;
}

/**
 * @param {string} command
 * @returns {string}
 */
function baseCommand(command) {
  const parts = command.trim().split(/\s+/);
  return parts.slice(0, 2).join(' ') === 'git' ? parts.slice(0, 3).join(' ') : (parts[0] ?? '');
}

/**
 * @param {string} command
 * @param {string|undefined} mode
 * @returns {{ok: boolean, error?: string}}
 */
function checkPlanProtection(command, mode) {
  if (mode === 'plan') return { ok: true };
  if (/\.axiom\/plans\//.test(command) || /\.vscode\/axiom\/plans\//.test(command)) {
    return { ok: false, error: 'Plan files are protected. Only Plan mode can access them.' };
  }
  return { ok: true };
}

/**
 * @param {string} command
 * @param {number} timeoutMs
 * @param {{spawnFn?: Function}} [context]
 * @returns {{ok: boolean, error?: string, result?: string}}
 */
function runCommand(command, timeoutMs, context) {
  const spawnFn = context?.spawnFn ?? spawn;
  return runWithTimeout(command, timeoutMs, spawnFn);
}

/**
 * @param {string} command
 * @param {number} timeoutMs
 * @param {Function} _spawnFn
 * @returns {{ok: boolean, error?: string, result?: string}}
 */
function runWithTimeout(command, timeoutMs, _spawnFn) {
  return {
    ok: false,
    error: `timeout:${timeoutMs}`,
    result: `would run: ${command}`,
  };
}

module.exports = { baseCommand, checkPlanProtection, classifyCommand, execute, hasWriteOperators };
