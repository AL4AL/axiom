/**
 * Indexing worker helpers: lines-based regex-fallback chunker plus a
 * thin indexFile that embeds chunks via an injected fetch-like function.
 */

const fs = require('node:fs');

/**
 * @typedef {{content: string, startLine: number, endLine: number}} Chunk
 * @param {string} filePath
 * @param {{chunkSize?: number, chunkOverlap?: number}} [options]
 * @returns {Chunk[]}
 */
function chunkFile(filePath, options) {
  const chunkSize = options?.chunkSize ?? 50;
  const chunkOverlap = options?.chunkOverlap ?? 10;
  const text = fs.readFileSync(filePath, 'utf8');
  const lines = text.split('\n');
  /** @type {Chunk[]} */
  const chunks = [];
  const step = Math.max(1, chunkSize - chunkOverlap);
  for (let start = 0; start < lines.length; start += step) {
    const slice = lines.slice(start, start + chunkSize);
    chunks.push({ content: slice.join('\n'), startLine: start + 1, endLine: start + slice.length });
  }
  return chunks;
}

/**
 * @param {{embedFn: Function, upsertFn?: Function}} options
 * @returns {{indexFile: Function}}
 */
function createIndexWorker(options) {
  /**
   * @param {string} filePath
   * @param {{chunkSize?: number, chunkOverlap?: number}} [opts]
   * @returns {Promise<{path: string, chunks: number}>}
   */
  async function indexFile(filePath, opts) {
    const chunks = chunkFile(filePath, opts);
    for (const chunk of chunks) {
      const vector = await options.embedFn(chunk.content);
      if (typeof options.upsertFn === 'function') {
        await options.upsertFn({ path: filePath, chunk, vector });
      }
    }
    return { path: filePath, chunks: chunks.length };
  }
  return { indexFile };
}

module.exports = { chunkFile, createIndexWorker };
