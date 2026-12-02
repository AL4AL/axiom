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
 * @param {{mode?: string, spawnFn?: Function, cwd?: string, enableRtk?: boolean}} [context]
 * @returns {Promise<{ok: boolean, error?: string, result?: string, isWrite?: boolean}>}
 */
async function execute(input, context) {
  const command = input?.command;
  if (!command) return { ok: false, error: 'command is required' };
  const protection = checkPlanProtection(command, context?.mode);
  if (!protection.ok) return protection;
  const classification = classifyCommand(command);
  if (classification === 'blocked') return { ok: false, error: 'blocked command' };
  const isWrite = classification === 'write';
  return runCommand(command, input.timeoutMs ?? 30000, context ?? {}, isWrite);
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
 * @param {{spawnFn?: Function, cwd?: string, enableRtk?: boolean}} context
 * @param {boolean} isWrite
 * @returns {Promise<{ok: boolean, error?: string, result?: string, isWrite?: boolean}>}
 */
async function runCommand(command, timeoutMs, context, isWrite) {
  const spawnFn = context.spawnFn ?? spawn;
  const cwd = context.cwd ?? process.cwd();
  const rtkPrefix = context.enableRtk ? 'rtk ' : '';
  return runWithTimeout(`${rtkPrefix}${command}`, timeoutMs, spawnFn, cwd, isWrite);
}

/**
 * Runs a shell one-shot with timeout, capturing stdout/stderr.
 * Result caps: 8000 head + 2000 tail chars per plan per-tool caps.
 * @param {string} command
 * @param {number} timeoutMs
 * @param {Function} spawnFn
 * @param {string} cwd
 * @param {boolean} isWrite
 * @returns {Promise<{ok: boolean, error?: string, result?: string, isWrite?: boolean}>}
 */
function runWithTimeout(command, timeoutMs, spawnFn, cwd, isWrite) {
  return new Promise((resolve) => {
    const child = spawnFn('sh', ['-c', command], { cwd });
    /** @type {string[]} */
    const parts = [];
    child.stdout?.on(
      'data',
      /** @param {Buffer|string} chunk */ (chunk) => parts.push(String(chunk))
    );
    child.stderr?.on(
      'data',
      /** @param {Buffer|string} chunk */ (chunk) => parts.push(String(chunk))
    );
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      resolve({
        ok: false,
        error: `timeout:${timeoutMs}`,
        isWrite,
        result: capOutput(parts.join('')),
      });
    }, timeoutMs);
    child.on(
      'error',
      /** @param {Error} err */ (err) => {
        clearTimeout(timer);
        resolve({ ok: false, error: err.message, isWrite });
      }
    );
    child.on(
      'close',
      /** @param {number|null} code */ (code) => {
        clearTimeout(timer);
        resolve({
          ok: code === 0,
          error: code === 0 ? undefined : `exit:${code}`,
          isWrite,
          result: capOutput(parts.join('')),
        });
      }
    );
  });
}

/**
 * Applies 8000 head + 2000 tail caps with truncation marker.
 * @param {string} text
 * @returns {string}
 */
function capOutput(text) {
  if (text.length <= 10000) return text;
  return `${text.slice(0, 8000)}\n...[truncated]\n${text.slice(-2000)}`;
}

module.exports = { baseCommand, checkPlanProtection, classifyCommand, execute, hasWriteOperators };
