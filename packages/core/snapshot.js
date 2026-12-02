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
 * @returns {{track: Function, restore: Function, diff: Function, patch: Function, revert: Function}}
 */
function createSnapshotService(options) {
  const spawnFn = options.spawnFn;
  const cwd = options.cwd;
  /**
   * @param {string[]} args
   * @returns {Promise<SpawnResult>}
   */
  function run(args) {
    return spawnFn('git', args, { cwd });
  }
  /**
   * @param {{message?: string}} [opts]
   * @returns {Promise<string>}
   */
  async function track(opts) {
    const message = opts?.message ?? 'axiom snapshot';
    await run(['add', '-A']);
    const writeTree = await run(['write-tree']);
    const hash = writeTree.stdout.trim();
    await run(['commit-tree', hash, '-m', message]).catch(() => undefined);
    return hash;
  }
  /**
   * @param {string} hash
   * @returns {Promise<void>}
   */
  async function restore(hash) {
    await run(['read-tree', '-u', '--reset', hash]);
  }
  /**
   * @param {string} hash
   * @returns {Promise<string>}
   */
  async function diff(hash) {
    const result = await run(['diff', hash]);
    return result.stdout;
  }
  /**
   * @param {string} hash
   * @returns {Promise<string[]>}
   */
  async function patch(hash) {
    const result = await run(['diff', '--name-only', '-z', hash]);
    return result.stdout.split('\0').filter((entry) => entry.length > 0);
  }
  /**
   * @param {{files?: string[], hash?: string}} patches
   * @returns {Promise<{ok: boolean, files: string[]}>}
   */
  async function revert(patches) {
    const files = patches.files ?? [];
    if (patches.hash) {
      await run(['checkout', patches.hash, '--', ...files]);
    } else {
      await run(['checkout', '--', ...files]);
    }
    return { ok: true, files };
  }
  return { track, restore, diff, patch, revert };
}

module.exports = { createSnapshotService };
