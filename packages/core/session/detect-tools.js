/**
 * Detect archive tools needed for session export/import by probing
 * zip / tar / gzip / git on PATH via injected spawnFn.
 */

/**
 * @typedef {{stdout: string, stderr: string, code: number}} SpawnResult
 * @typedef {(cmd: string, args: string[], opts: {cwd: string}) => Promise<SpawnResult>} SpawnFn
 * @typedef {{zip: boolean, tar: boolean, gzip: boolean, git: boolean}} ArchiveTools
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
 * @returns {Promise<ArchiveTools>}
 */
async function detectArchiveTools(options) {
  const spawnFn = options.spawnFn;
  return {
    zip: await hasBin('zip', spawnFn),
    tar: await hasBin('tar', spawnFn),
    gzip: await hasBin('gzip', spawnFn),
    git: await hasBin('git', spawnFn),
  };
}

module.exports = { detectArchiveTools };
