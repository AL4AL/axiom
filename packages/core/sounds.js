const childProcess = require('node:child_process');
const nodeFs = require('node:fs');

/**
 * Sound notifications (Feature 17): 4 kinds only, fire-and-forget, never throws.
 * Pure core package (Node builtins only, no `vscode`). Runtime only, no session log.
 */

const SoundKinds = ['complete', 'needsYou', 'error', 'batch'];

const darwinFiles = {
  complete: '/System/Library/Sounds/Glass.aiff',
  batch: '/System/Library/Sounds/Glass.aiff',
  needsYou: '/System/Library/Sounds/Ping.aiff',
  error: '/System/Library/Sounds/Basso.aiff',
};

const linuxFiles = {
  complete: '/usr/share/sounds/freedesktop/stereo/complete.oga',
  batch: '/usr/share/sounds/freedesktop/stereo/complete.oga',
  needsYou: '/usr/share/sounds/freedesktop/stereo/dialog.oga',
  error: '/usr/share/sounds/freedesktop/stereo/error.oga',
};

const windowsSounds = {
  complete: 'Asterisk',
  batch: 'Asterisk',
  needsYou: 'Exclamation',
  error: 'Hand',
};

const linuxPlayers = ['paplay', 'aplay', 'pw-play'];

/**
 * @typedef {{enabled: boolean, onComplete: boolean, onNeedsYou: boolean, onError: boolean, onBatchComplete: boolean, cooldownMs: number|null, volume: number|null}} SoundsConfig
 * @typedef {{enabled?: boolean, onComplete?: boolean, onNeedsYou?: boolean, onError?: boolean, onBatchComplete?: boolean, cooldownMs?: number|null, volume?: number|null}} SoundsRaw
 * @typedef {{spawn?: Function, platform?: string, exists?: Function, now?: Function}} SoundDeps
 * @typedef {'complete'|'needsYou'|'error'|'batch'} SoundKind
 * @typedef {{command: string, args: string[]}} PlayerTarget
 */

/**
 * @param {string} candidate
 * @returns {boolean}
 */
function defaultExists(candidate) {
  if (!candidate) return false;
  if (candidate.includes('/')) return nodeFs.existsSync(candidate);
  if (candidate === 'powershell') return true;
  const dirs = ['/usr/bin', '/bin', '/usr/local/bin'];
  return dirs.some((dir) => nodeFs.existsSync(`${dir}/${candidate}`));
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function toBooleanOrTrue(value) {
  return value === undefined || value === null ? true : Boolean(value);
}

/**
 * Normalizes raw `axiom.sounds` config (missing fields use schema defaults).
 * Explicit `null` for cooldownMs/volume is honored (off / system default).
 * @param {SoundsRaw} [raw]
 * @returns {SoundsConfig}
 */
function parseSoundsConfig(raw) {
  const input = /** @type {SoundsRaw} */ (raw ?? {});
  return {
    enabled: toBooleanOrTrue(input.enabled),
    onComplete: toBooleanOrTrue(input.onComplete),
    onNeedsYou: toBooleanOrTrue(input.onNeedsYou),
    onError: toBooleanOrTrue(input.onError),
    onBatchComplete: toBooleanOrTrue(input.onBatchComplete),
    cooldownMs: input.cooldownMs === undefined ? 1000 : input.cooldownMs,
    volume: input.volume === undefined ? 50 : input.volume,
  };
}

/**
 * Picks the built-in system sound. Volume applies on macOS only; others ignore it.
 * @param {SoundKind} kind
 * @param {string} platform - e.g. 'darwin', 'linux', 'win32'
 * @param {number|null} [volume]
 * @param {Function} [exists] - (candidate) => boolean for Linux player fallback
 * @returns {PlayerTarget|null} null for unknown platform/kind
 */
function resolvePlayer(platform, kind, volume, exists) {
  if (!SoundKinds.includes(kind)) return null;
  const existsFn = exists ?? defaultExists;
  if (platform === 'darwin') {
    const args = [];
    if (typeof volume === 'number' && Number.isFinite(volume)) {
      args.push('-v', String(Math.min(100, Math.max(0, volume)) / 100));
    }
    args.push(darwinFiles[kind]);
    return { command: 'afplay', args };
  }
  if (platform === 'linux') {
    const command = linuxPlayers.find((player) => existsFn(player)) ?? linuxPlayers[0];
    return { command, args: [linuxFiles[kind]] };
  }
  if (platform === 'win32') {
    const script = `[System.Media.SystemSounds]::${windowsSounds[kind]}.Play()`;
    return { command: 'powershell', args: ['-Command', script] };
  }
  return null;
}

/**
 * Guard clauses: unknown kind, master toggle, per-kind toggle, global cooldown.
 * @param {string} kind
 * @param {SoundsConfig} config
 * @param {number} nowMs
 * @param {number} lastPlayedAt
 * @returns {boolean}
 */
function shouldPlay(kind, config, nowMs, lastPlayedAt) {
  if (!SoundKinds.includes(kind)) return false;
  if (!config.enabled) return false;
  if (kind === 'complete' && !config.onComplete) return false;
  if (kind === 'needsYou' && !config.onNeedsYou) return false;
  if (kind === 'error' && !config.onError) return false;
  if (kind === 'batch' && !config.onBatchComplete) return false;
  const cooldown = config.cooldownMs;
  if (cooldown !== null && cooldown !== undefined && nowMs - lastPlayedAt < cooldown) return false;
  return true;
}

/**
 * @param {string} command
 * @param {string[]} args
 * @param {Function} spawnFn
 * @returns {boolean} true when spawn was invoked (cooldown may be recorded)
 */
function attemptSpawn(command, args, spawnFn) {
  try {
    const child = spawnFn(command, args, { detached: true, stdio: 'ignore' });
    if (child && typeof child.unref === 'function') child.unref();
    if (child && typeof child.on === 'function') child.on('error', () => {});
    return true;
  } catch {
    return false;
  }
}

/**
 * Enabled + per-kind + cooldown, then fire-and-forget spawn. Never throws.
 * @param {SoundKind} kind
 * @param {SoundsConfig} config
 * @param {SoundDeps} deps
 * @param {number} nowMs
 * @param {number} lastPlayedAt
 * @returns {boolean}
 */
function fireSound(kind, config, deps, nowMs, lastPlayedAt) {
  if (!shouldPlay(kind, config, nowMs, lastPlayedAt)) return false;
  const platform = deps.platform ?? process.platform;
  const target = resolvePlayer(platform, kind, config.volume, deps.exists);
  if (!target) return false;
  const spawnFn = deps.spawn ?? childProcess.spawn.bind(childProcess);
  return attemptSpawn(target.command, target.args, spawnFn);
}

/**
 * Isolated player with its own cooldown state (preferred in tests).
 * @param {SoundsRaw} [configInput]
 * @param {SoundDeps} [depsInput]
 * @returns {{play: Function}}
 */
function createSoundPlayer(configInput, depsInput) {
  const config = parseSoundsConfig(configInput);
  const deps = /** @type {SoundDeps} */ (depsInput ?? {});
  let lastPlayedAt = Number.NEGATIVE_INFINITY;
  /**
   * @param {SoundKind} kind
   * @returns {boolean} true when a sound was fired
   */
  function play(kind) {
    try {
      const nowFn = deps.now ?? Date.now;
      const nowMs = nowFn();
      if (!fireSound(kind, config, deps, nowMs, lastPlayedAt)) return false;
      lastPlayedAt = nowMs;
      return true;
    } catch {
      return false;
    }
  }
  return { play };
}

let lastPlayedAt = Number.NEGATIVE_INFINITY;

/**
 * Shared default player: cooldown is global across kinds (max one chime per second).
 * @param {SoundKind} kind
 * @param {SoundsRaw} [configInput]
 * @param {SoundDeps} [depsInput]
 * @returns {boolean} true when a sound was fired
 */
function playSound(kind, configInput, depsInput) {
  try {
    const config = parseSoundsConfig(configInput);
    const deps = /** @type {SoundDeps} */ (depsInput ?? {});
    const nowFn = deps.now ?? Date.now;
    const nowMs = nowFn();
    if (!fireSound(kind, config, deps, nowMs, lastPlayedAt)) return false;
    lastPlayedAt = nowMs;
    return true;
  } catch {
    return false;
  }
}

/**
 * Test hook: forgets the shared cooldown timestamp.
 * @returns {void}
 */
function resetCooldown() {
  lastPlayedAt = Number.NEGATIVE_INFINITY;
}

module.exports = {
  SoundKinds,
  createSoundPlayer,
  parseSoundsConfig,
  playSound,
  resetCooldown,
  resolvePlayer,
};
