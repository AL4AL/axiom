/**
 * Explicit model registry (Feature 3/13) — no string sniffing.
 * Unknown model => all supports false (safe block). Small-record source.
 */

/**
 * @typedef {{modelId: string, promptCache: string, responseCache: boolean, batchCacheSupported: boolean, contextWindow: number, minCacheableTokens: number, supportsVision: boolean, supportsAudio: boolean, supportsVideo: boolean, supportsFile: boolean, maxImagesPerRequest: number}} ModelEntry
 */

/**
 * @returns {ModelEntry}
 */
function emptyEntry() {
  return {
    modelId: '',
    promptCache: 'none',
    responseCache: false,
    batchCacheSupported: false,
    contextWindow: 128000,
    minCacheableTokens: 1024,
    supportsVision: false,
    supportsAudio: false,
    supportsVideo: false,
    supportsFile: false,
    maxImagesPerRequest: 0,
  };
}

const SeedEntries = [
  {
    modelId: 'anthropic/claude-sonnet-4',
    promptCache: 'anthropic',
    responseCache: true,
    batchCacheSupported: true,
    contextWindow: 200000,
    minCacheableTokens: 2048,
    supportsVision: true,
    supportsAudio: false,
    supportsVideo: false,
    supportsFile: true,
    maxImagesPerRequest: 20,
  },
  {
    modelId: 'openai/gpt-5',
    promptCache: 'openai',
    responseCache: false,
    batchCacheSupported: true,
    contextWindow: 128000,
    minCacheableTokens: 1024,
    supportsVision: true,
    supportsAudio: true,
    supportsVideo: false,
    supportsFile: true,
    maxImagesPerRequest: 50,
  },
  {
    modelId: 'google/gemini-1.5-pro',
    promptCache: 'google-explicit',
    responseCache: false,
    batchCacheSupported: false,
    contextWindow: 2000000,
    minCacheableTokens: 2048,
    supportsVision: true,
    supportsAudio: true,
    supportsVideo: true,
    supportsFile: true,
    maxImagesPerRequest: 10,
  },
  {
    modelId: 'qwen3-4b-instruct-2507',
    promptCache: 'none',
    responseCache: false,
    batchCacheSupported: false,
    contextWindow: 128000,
    minCacheableTokens: 0,
    supportsVision: false,
    supportsAudio: false,
    supportsVideo: false,
    supportsFile: false,
    maxImagesPerRequest: 0,
  },
  {
    modelId: 'lfm3-1.7b',
    promptCache: 'none',
    responseCache: false,
    batchCacheSupported: false,
    contextWindow: 256000,
    minCacheableTokens: 0,
    supportsVision: false,
    supportsAudio: false,
    supportsVideo: false,
    supportsFile: false,
    maxImagesPerRequest: 0,
  },
];

/**
 * @param {ModelEntry[]} seed
 * @returns {{get: Function, getContextWindow: Function, register: Function}}
 */
function createModelRegistry(seed) {
  const entries = seed ?? SeedEntries;
  /** @type {Map<string, ModelEntry>} */
  const store = new Map();
  for (const entry of entries) store.set(entry.modelId, entry);
  /**
   * @param {string} modelId
   * @returns {ModelEntry}
   */
  function get(modelId) {
    const found = store.get(modelId);
    if (found) return found;
    return { ...emptyEntry(), modelId };
  }
  /**
   * @param {string} modelId
   * @returns {number}
   */
  function getContextWindow(modelId) {
    const entry = get(modelId);
    return entry.contextWindow > 0 ? entry.contextWindow : 128000;
  }
  /**
   * @param {ModelEntry} entry
   * @returns {void}
   */
  function register(entry) {
    store.set(entry.modelId, entry);
  }
  return { get, getContextWindow, register };
}

module.exports = { SeedEntries, createModelRegistry, emptyEntry };
