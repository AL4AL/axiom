/**
 * run_commands: allowlist + per-subcommand scan + file-backed output.
 * Axiom customizations on OpenCode/Kilo shell pattern: allowlist, rtk, plan guard.
 * No OS sandbox (Codex Seatbelt/seccomp not adopted); policy gates execution.
 * Timeout kills with 3s SIGTERM->SIGKILL grace; background move not built.
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const READ_ONLY = new Set('ls cat grep rg find head tail wc diff'.split(' '));
READ_ONLY.add('git status');
READ_ONLY.add('git log');
READ_ONLY.add('git diff');
const DENIED = ['eval', 'mkfs', 'git reset --hard', 'git clean -f'];
const ENV_KEEP = new Set('PATH,HOME,SHELL,TERM,LANG,TMPDIR,TEMP,TMP,USER,LOGNAME'.split(','));
const DEFAULT_TIMEOUT_MS = 120000;
const MAX_TIMEOUT_MS = 600000;
const KILL_GRACE_MS = 3000;
const CAP_CHARS = 10000;
/** @typedef {{ok: boolean, result?: string, exit?: number|null, timeout?: boolean, truncated?: boolean, outputPath?: string, isWrite?: boolean, error?: string, signal?: string}} RunCommandResult */
/**
 * @param {any} input
 * @param {any} ctx
 * @returns {Promise<RunCommandResult>}
 */
async function execute(input, ctx) {
  const command = input?.command;
  if (!command) return { ok: false, error: 'command is required' };
  const protection = checkPlanProtection(command, ctx?.mode);
  if (!protection.ok) return protection;
  const kind = classifyCommand(command);
  if (kind === 'blocked') return { ok: false, error: 'blocked command' };
  return runCommand(
    command,
    clampTimeout(input.timeoutMs),
    ctx ?? {},
    kind === 'write',
    input.workdir ?? ''
  );
}
/** @param {string} command @returns {'read'|'write'|'blocked'} */
function classifyCommand(command) {
  if (/^(curl|wget)\b.*\|\s*(sh|bash)\b/.test(command.trim())) return 'blocked';
  /** @type {'read'|'write'} */
  let overall = 'read';
  for (const sub of splitSubcommands(command)) {
    const kind = classifyOne(sub);
    if (kind === 'blocked') return 'blocked';
    if (kind === 'write') overall = 'write';
  }
  return overall;
}
/** @param {string} sub @returns {'read'|'write'|'blocked'} */
function classifyOne(sub) {
  const cmd = sub.trim();
  if (!cmd) return 'read';
  if (cmd.includes('$(') || cmd.includes('`') || cmd.includes('>')) return 'write';
  const base = baseCommand(cmd);
  if (DENIED.some((p) => base === p || base.startsWith(p))) return 'blocked';
  return READ_ONLY.has(base) ? 'read' : 'write';
}
/** @param {string} command @returns {string[]} */
function splitSubcommands(command) {
  const parts = command.split(/&&|\|\||;|\|/);
  return parts.map((s) => s.trim()).filter(Boolean);
}
/** @param {string} command @returns {boolean} */
function hasWriteOperators(command) {
  return classifyCommand(command) !== 'read';
}
/** @param {string} command @returns {string} */
function baseCommand(command) {
  const parts = command.trim().split(/\s+/).filter(Boolean);
  const tokens = [];
  for (const part of parts) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(part) || part === 'sudo') continue;
    tokens.push(part);
  }
  return tokens[0] === 'git' ? tokens.slice(0, 2).join(' ') : (tokens[0] ?? '');
}
/** @param {string} command @param {string|undefined} mode @returns {{ok: boolean, error?: string}} */
function checkPlanProtection(command, mode) {
  if (mode === 'plan') return { ok: true };
  const hit = /\.axiom\/plans\//.test(command) || /\.vscode\/axiom\/plans\//.test(command);
  return hit
    ? { ok: false, error: 'Plan files are protected. Only Plan mode can access them.' }
    : { ok: true };
}
/** @param {number|undefined} ms @returns {number} */
function clampTimeout(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return DEFAULT_TIMEOUT_MS;
  return Math.min(Math.floor(ms), MAX_TIMEOUT_MS);
}
/** @param {any} ctx @returns {Record<string, string>} */
function buildEnv(ctx) {
  /** @type {Record<string, string>} */
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (ENV_KEEP.has(key) || key.startsWith('LC_')) env[key] = value ?? '';
  }
  env.AXIOM = '1';
  env.AI_AGENT = 'axiom';
  if (ctx.sessionId) env.AXIOM_SESSION_ID = ctx.sessionId;
  if (ctx.env) Object.assign(env, ctx.env);
  return env;
}
/** @param {any} child @param {string} sig @returns {void} */
function killGroup(child, sig) {
  try {
    if (child?.pid && process.platform !== 'win32') {
      try {
        process.kill(-child.pid, sig);
        return;
      } catch {}
    }
    if (typeof child?.kill === 'function') child.kill(sig);
  } catch {}
}
/** @param {string} workdir @param {string|undefined} baseCwd @returns {string} */
function resolveWorkdir(workdir, baseCwd) {
  const base = baseCwd ?? process.cwd();
  const target = workdir ? path.resolve(base, workdir) : base;
  try {
    return fs.statSync(target).isDirectory()
      ? target
      : `Working directory is not a directory: ${target}`;
  } catch {
    return `Working directory is not a directory: ${target}`;
  }
}
/** @param {string} cmd @param {number} ms @param {any} ctx @param {boolean} isWrite @param {string} workdir @returns {Promise<RunCommandResult>} */
async function runCommand(cmd, ms, ctx, isWrite, workdir) {
  const cwd = resolveWorkdir(workdir, ctx.cwd);
  if (cwd.startsWith('Working directory')) return { ok: false, error: cwd, isWrite };
  const full = `${ctx.enableRtk ? 'rtk ' : ''}${cmd}`;
  return runWithTimeout(full, ms, ctx.spawnFn ?? spawn, cwd, isWrite, ctx);
}
/** @param {string} cmd @param {number} ms @param {Function} spawnFn @param {string} cwd @param {boolean} isWrite @param {any} ctx @returns {Promise<RunCommandResult>} */
function runWithTimeout(cmd, ms, spawnFn, cwd, isWrite, ctx) {
  return new Promise((resolve) => {
    /** @type {import('node:child_process').ChildProcess} */
    const child = spawnFn('sh', ['-c', cmd], {
      cwd,
      stdin: 'ignore',
      detached: process.platform !== 'win32',
      env: buildEnv(ctx),
    });
    /** @type {string[]} */
    const chunks = [];
    let total = 0;
    let tail = '';
    let settled = false;
    let timedOut = false;
    let file = '';
    /** @type {import('node:fs').WriteStream | null} */
    let stream = null;
    /**
     * @param {string} text
     * @param {boolean} cut
     * @returns {string}
     */
    const finish = (text, cut) =>
      cut
        ? `${text}\n...[truncated] Full output saved to: ${file}\nUse Read with offset/limit.`
        : text || '(no output)';
    const spill = () => {
      const dir = ctx.outputDir ?? path.join(os.tmpdir(), 'axiom-outputs');
      fs.mkdirSync(dir, { recursive: true });
      file = `${dir}/axiom-${Date.now()}-${Math.floor(Math.random() * 1e6)}.out`;
      stream = fs.createWriteStream(file);
      for (const part of chunks) stream.write(part);
    };
    /** @param {Buffer} chunk */
    const onData = (chunk) => {
      const text = String(chunk);
      chunks.push(text);
      total += text.length;
      tail = `${tail}${text}`.slice(-CAP_CHARS);
      if (stream) stream.write(text);
      else if (total > CAP_CHARS) spill();
    };
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    /** @param {number | null} code @param {string | null} signal */
    const settle = (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const cut = total > CAP_CHARS;
      const base = {
        isWrite,
        timeout: false,
        truncated: cut,
        outputPath: cut ? file : undefined,
        result: finish(cut ? tail : chunks.join(''), cut),
      };
      if (stream) stream.end();
      if (timedOut) {
        resolve({
          ...base,
          ok: false,
          exit: code ?? null,
          timeout: true,
          error: `timeout:${ms}ms. Retry with a larger timeout.`,
        });
        return;
      }
      if (signal) {
        resolve({ ...base, ok: false, exit: code ?? null, signal, error: `signal:${signal}` });
        return;
      }
      resolve({
        ...base,
        ok: code === 0,
        exit: code,
        error: code === 0 ? undefined : `exit:${code}`,
      });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killGroup(child, 'SIGTERM');
      setTimeout(() => killGroup(child, 'SIGKILL'), KILL_GRACE_MS);
    }, ms);
    child.on('error', (err) => {
      settled = true;
      clearTimeout(timer);
      resolve({
        ok: false,
        error: err instanceof Error ? err.message : 'spawn failed',
        isWrite,
        exit: null,
      });
    });
    child.on('close', (code, signal) => settle(code, signal));
  });
}
module.exports = {
  DEFAULT_TIMEOUT_MS,
  MAX_TIMEOUT_MS,
  baseCommand,
  buildEnv,
  checkPlanProtection,
  classifyCommand,
  clampTimeout,
  execute,
  hasWriteOperators,
  splitSubcommands,
};
