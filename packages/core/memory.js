/**
 * Memory store: append-only JSONL at {dir}/{projectId}.jsonl.
 * fs is injected for testability; entries are {type, content, confidence, tags, ts}.
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * @typedef {{type: string, content: string, confidence?: number, tags?: string[]}} MemoryInput
 * @typedef {MemoryInput & {ts: number}} MemoryEntry
 * @typedef {{fs?: typeof fs, dir?: string, projectId?: string}} MemoryOptions
 */

/**
 * @param {MemoryOptions} [options]
 * @returns {{append: Function, list: Function, readAll: Function}}
 */
function createMemoryStore(options) {
  const fsImpl = /** @type {typeof fs} */ (options?.fs ?? fs);
  const dir = options?.dir ?? '.axiom/memory';
  const projectId = options?.projectId ?? 'default';
  /**
   * @returns {string}
   */
  function file() {
    return path.join(dir, `${projectId}.jsonl`);
  }
  /**
   * @param {MemoryInput} entry
   * @returns {MemoryEntry}
   */
  function append(entry) {
    const full = { ...entry, ts: Date.now() };
    fsImpl.mkdirSync(dir, { recursive: true });
    fsImpl.appendFileSync(file(), `${JSON.stringify(full)}\n`);
    return full;
  }
  /**
   * @param {{type?: string}} [filter]
   * @returns {MemoryEntry[]}
   */
  function list(filter) {
    return readAll().filter((entry) => !filter?.type || entry.type === filter.type);
  }
  /**
   * @returns {MemoryEntry[]}
   */
  function readAll() {
    if (!fsImpl.existsSync(file())) return [];
    /** @type {MemoryEntry[]} */
    const entries = [];
    const text = fsImpl.readFileSync(file(), 'utf8');
    for (const line of text.split('\n')) {
      if (line.trim().length === 0) continue;
      entries.push(/** @type {MemoryEntry} */ (JSON.parse(line)));
    }
    return entries;
  }
  return { append, list, readAll };
}

module.exports = { createMemoryStore };
