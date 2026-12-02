/**
 * Detect diff-related tools (diff / patch / git / delta) by probing
 * PATH via the injected spawnFn.
 */

/**
 * @typedef {{stdout: string, stderr: string, code: number}} SpawnResult
 * @typedef {(cmd: string, args: string[], opts: {cwd: string}) => Promise<SpawnResult>} SpawnFn
 * @typedef {{diff: boolean, patch: boolean, git: boolean, delta: boolean}} DiffTools
 */

/**
 * @param {string} bin
 * @param {SpawnFn} spawnFn
 * @returns {Promise<boolean>}
 */
async function hasBin(bin, spawnFn) {
  try {
    const result = await spawnFn(bin, ['--version'], { cwd: process.cwd() });
    return result.code === 0;
  } catch {
    return false;
  }
}

/**
 * @param {{spawnFn: SpawnFn}} options
 * @returns {Promise<DiffTools>}
 */
async function detectDiffTools(options) {
  const spawnFn = options.spawnFn;
  return {
    diff: await hasBin('diff', spawnFn),
    patch: await hasBin('patch', spawnFn),
    git: await hasBin('git', spawnFn),
    delta: await hasBin('delta', spawnFn),
  };
}

module.exports = { detectDiffTools };
