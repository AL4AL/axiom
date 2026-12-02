/**
 * Persistent snapshot index under .axiom/snapshots/{projectId}/{worktreeHash}/.
 * JSON files only, fs injected for testability. No git knowledge here.
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * @typedef {{projectId: string, worktreeHash: string, baseDir?: string}} StoreOptions
 * @typedef {{ts: number, hash: string, turn?: number, label?: string}} Entry
 */

/**
 * @param {StoreOptions} options
 * @returns {{appendEntry: Function, readIndex: Function, prune: Function, lockDir: Function}}
 */
function createSnapshotStore(options) {
  const baseDir = options.baseDir ?? '.axiom/snapshots';
  /**
   * @param {string} projectId
   * @param {string} worktreeHash
   * @returns {string}
   */
  function dirFor(projectId, worktreeHash) {
    return path.join(baseDir, projectId, worktreeHash);
  }
  /**
   * @param {string} projectId
   * @param {string} worktreeHash
   * @param {Entry} entry
   * @returns {Entry}
   */
  function appendEntry(projectId, worktreeHash, entry) {
    const dir = dirFor(projectId, worktreeHash);
    fs.mkdirSync(dir, { recursive: true });
    const line = `${JSON.stringify(entry)}\n`;
    fs.appendFileSync(path.join(dir, 'index.jsonl'), line);
    return entry;
  }
  /**
   * @param {string} projectId
   * @param {string} worktreeHash
   * @returns {Entry[]}
   */
  function readIndex(projectId, worktreeHash) {
    const file = path.join(dirFor(projectId, worktreeHash), 'index.jsonl');
    if (!fs.existsSync(file)) return [];
    const text = fs.readFileSync(file, 'utf8');
    /** @type {Entry[]} */
    const entries = [];
    for (const line of text.split('\n')) {
      if (line.trim().length === 0) continue;
      entries.push(/** @type {Entry} */ (JSON.parse(line)));
    }
    return entries;
  }
  /**
   * @param {string} projectId
   * @param {string} worktreeHash
   * @param {number} retentionDays
   * @param {number} [now]
   * @returns {number}
   */
  function prune(projectId, worktreeHash, retentionDays, now) {
    const cutoff = (now ?? Date.now()) - retentionDays * 86400000;
    const kept = readIndex(projectId, worktreeHash).filter((entry) => entry.ts >= cutoff);
    const file = path.join(dirFor(projectId, worktreeHash), 'index.jsonl');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, kept.map((entry) => `${JSON.stringify(entry)}\n`).join(''));
    return kept.length;
  }
  /**
   * @param {string} projectId
   * @param {string} worktreeHash
   * @returns {{release: Function}}
   */
  function lockDir(projectId, worktreeHash) {
    const dir = path.join(dirFor(projectId, worktreeHash), 'lock');
    fs.mkdirSync(dir, { recursive: true });
    /**
     * @returns {void}
     */
    function release() {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    return { release };
  }
  return { appendEntry, readIndex, prune, lockDir };
}

module.exports = { createSnapshotStore };
