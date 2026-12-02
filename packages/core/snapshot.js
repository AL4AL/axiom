/**
 * Snapshot service — thin wrappers around git via injected spawnFn.
 * track() returns a tree hash, restore() uses git read-tree,
 * diff() uses git diff, patch() lists changed files, revert() applies
 * reverse patches. All git calls go through the injected spawnFn so
 * tests can stub without a real repository.
 */

/**
 * @typedef {{stdout: string, stderr: string, code: number}} SpawnResult
 * @typedef {(cmd: string, args: string[], opts: {cwd: string}) => Promise<SpawnResult>} SpawnFn
 * @typedef {{spawnFn: SpawnFn, cwd: string}} SnapshotOptions
 */

/**
 * @param {SnapshotOptions} options
 * @param {string[]} args
 * @returns {Promise<SpawnResult>}
 */
function buildRun(options, args) {
  return options.spawnFn('git', args, { cwd: options.cwd });
}

/**
 * @param {SnapshotOptions} options
 * @param {{message?: string}} [opts]
 * @returns {Promise<string>}
 */
async function buildTrack(options, opts) {
  const message = opts?.message ?? 'axiom snapshot';
  await buildRun(options, ['add', '-A']);
  const writeTree = await buildRun(options, ['write-tree']);
  const hash = writeTree.stdout.trim();
  await buildRun(options, ['commit-tree', hash, '-m', message]).catch(() => undefined);
  return hash;
}

/**
 * @param {SnapshotOptions} options
 * @param {{files?: string[], hash?: string}} patches
 * @returns {Promise<{ok: boolean, files: string[]}>}
 */
async function buildRevert(options, patches) {
  const files = patches.files ?? [];
  if (patches.hash) {
    await buildRun(options, ['checkout', patches.hash, '--', ...files]);
  } else {
    await buildRun(options, ['checkout', '--', ...files]);
  }
  return { ok: true, files };
}

/**
 * @param {SnapshotOptions} options
 * @returns {{track: Function, restore: Function, diff: Function, patch: Function, revert: Function}}
 */
function createSnapshotService(options) {
  /**
   * @param {{message?: string}} [opts]
   * @returns {Promise<string>}
   */
  async function track(opts) {
    return buildTrack(options, opts);
  }
  /**
   * @param {string} hash
   * @returns {Promise<void>}
   */
  async function restore(hash) {
    await buildRun(options, ['read-tree', '-u', '--reset', hash]);
  }
  /**
   * @param {string} hash
   * @returns {Promise<string>}
   */
  async function diff(hash) {
    const result = await buildRun(options, ['diff', hash]);
    return result.stdout;
  }
  /**
   * @param {string} hash
   * @returns {Promise<string[]>}
   */
  async function patch(hash) {
    const result = await buildRun(options, ['diff', '--name-only', '-z', hash]);
    return result.stdout.split('\0').filter((entry) => entry.length > 0);
  }
  /**
   * @param {{files?: string[], hash?: string}} patches
   * @returns {Promise<{ok: boolean, files: string[]}>}
   */
  async function revert(patches) {
    return buildRevert(options, patches);
  }
  return { track, restore, diff, patch, revert };
}

module.exports = { createSnapshotService };
