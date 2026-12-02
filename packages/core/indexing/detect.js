/**
 * Detect available indexing tools by probing PATH with a which-like
 * spawn call. Returns which vector DB adapter, tree-sitter and
 * embedding provider are usable on this machine.
 */

/**
 * @typedef {{stdout: string, stderr: string, code: number}} SpawnResult
 * @typedef {(cmd: string, args: string[], opts: {cwd: string}) => Promise<SpawnResult>} SpawnFn
 * @typedef {{vectorDb: string | null, treeSitter: boolean, embedding: string | null}} DetectResult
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
 * @param {{spawnFn: SpawnFn, env?: Record<string, string>}} options
 * @returns {Promise<DetectResult>}
 */
async function detectTools(options) {
  const spawnFn = options.spawnFn;
  const sqlite = await hasBin('sqlite3', spawnFn);
  const qdrant = await hasBin('qdrant', spawnFn);
  const weaviate = await hasBin('weaviate', spawnFn);
  const milvus = await hasBin('milvus', spawnFn);
  const treeSitter = await hasBin('tree-sitter', spawnFn);
  const ollama = await hasBin('ollama', spawnFn);
  const vectorDb = sqlite
    ? 'sqlite-vec'
    : qdrant
      ? 'qdrant'
      : weaviate
        ? 'weaviate'
        : milvus
          ? 'milvus'
          : null;
  return { vectorDb, treeSitter, embedding: ollama ? 'ollama' : null };
}

module.exports = { detectTools, hasBin };
