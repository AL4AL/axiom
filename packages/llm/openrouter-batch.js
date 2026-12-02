const fs = require('node:fs');
const path = require('node:path');
const sounds = require('../core/sounds');

/**
 * OpenRouter Batch API (Phase 2, Step 2): create, poll, cancel,
 * resume/backfill, persistent store. Strip X-OpenRouter-Cache headers
 * (unsupported on /batches); force Anthropic ttl 1h; sound on complete.
 */

const BATCH_BASE = 'https://openrouter.ai/api/v1/batches';
const POLL_INTERVAL_MS = 5000;
const TERMINAL = new Set(['completed', 'failed', 'expired', 'cancelled']);

/**
 * @param {unknown} modelId
 * @returns {boolean}
 */
function isBatchModel(modelId) {
  if (typeof modelId !== 'string') return false;
  return modelId.endsWith(':batch') || modelId.endsWith('-batch');
}

/**
 * @param {string} modelId
 * @returns {string}
 */
function stripBatchSuffix(modelId) {
  return modelId.replace(/:batch$/, '').replace(/-batch$/, '');
}

/**
 * @param {string} storePath
 * @returns {{batches: Array<object>}}
 */
function loadStore(storePath) {
  try {
    const raw = fs.readFileSync(storePath, 'utf8');
    const parsed = /** @type {{batches?: Array<Record<string, unknown>>}} */ (JSON.parse(raw));
    if (Array.isArray(parsed.batches)) {
      return { batches: /** @type {Array<object>} */ (parsed.batches) };
    }
    return { batches: [] };
  } catch {
    return { batches: [] };
  }
}

/**
 * @param {string} storePath
 * @param {{batches: Array<object>}} data
 * @returns {void}
 */
function saveStore(storePath, data) {
  fs.mkdirSync(path.dirname(storePath), { recursive: true });
  fs.writeFileSync(storePath, JSON.stringify(data, null, 2));
}

/**
 * @param {string} storePath
 * @param {{batchId: string, customId: string, sessionId: string, model: string, status?: string}} entry
 * @returns {void}
 */
function upsertBatch(storePath, entry) {
  const store = loadStore(storePath);
  const idx = store.batches.findIndex(
    (item) => /** @type {Record<string, unknown>} */ (item).customId === entry.customId
  );
  const record = {
    ...entry,
    createdAt: new Date().toISOString(),
    status: entry.status ?? 'in_progress',
  };
  if (idx >= 0) store.batches[idx] = record;
  else store.batches.push(record);
  saveStore(storePath, store);
}

/**
 * @param {string} storePath
 * @param {string} customId
 * @returns {object|null}
 */
function getBatchByCustomId(storePath, customId) {
  const store = loadStore(storePath);
  return (
    store.batches.find(
      (item) => /** @type {Record<string, unknown>} */ (item).customId === customId
    ) ?? null
  );
}

/**
 * @param {string} storePath
 * @param {string} customId
 * @returns {void}
 */
function clearBatch(storePath, customId) {
  const store = loadStore(storePath);
  store.batches = store.batches.filter(
    (item) => /** @type {Record<string, unknown>} */ (item).customId !== customId
  );
  saveStore(storePath, store);
}

/**
 * @param {{token: string, model: string, customId: string, body: object, fetch?: Function}} input
 * @returns {Promise<object>}
 */
async function createBatch(input) {
  const fetchFn = input.fetch ?? globalThis.fetch;
  const res = await fetchFn(BATCH_BASE, {
    method: 'POST',
    headers: { Authorization: `Bearer ${input.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: '/v1/chat/completions',
      model: input.model,
      requests: [{ custom_id: input.customId, body: input.body }],
    }),
  });
  if (res.status !== 202) throw new Error(`Batch create failed: ${res.status}`);
  return await res.json();
}

/**
 * @param {{token: string, batchId: string, fetch?: Function}} input
 * @returns {Promise<object>}
 */
async function getBatchStatus(input) {
  const fetchFn = input.fetch ?? globalThis.fetch;
  const res = await fetchFn(`${BATCH_BASE}/${encodeURIComponent(input.batchId)}`, {
    headers: { Authorization: `Bearer ${input.token}` },
  });
  if (res.status === 404) throw new Error('Batch not found');
  if (!res.ok) throw new Error(`Batch status failed: ${res.status}`);
  return await res.json();
}

/**
 * @param {{token: string, batchId: string, fetch?: Function, onStatus?: Function}} input
 * @returns {Promise<object>}
 */
async function pollBatch(input) {
  const fetchFn = input.fetch ?? globalThis.fetch;
  for (;;) {
    const res = await fetchFn(`${BATCH_BASE}/${encodeURIComponent(input.batchId)}`, {
      headers: { Authorization: `Bearer ${input.token}` },
    });
    if (res.status === 404) throw new Error('Batch not found');
    if (res.status === 429 || res.status >= 500) {
      await sleep(POLL_INTERVAL_MS);
      continue;
    }
    const info = await res.json();
    input.onStatus?.(info);
    if (TERMINAL.has(info.status)) return info;
    await sleep(POLL_INTERVAL_MS);
  }
}

/**
 * @param {{token: string, batchId: string, fetch?: Function}} input
 * @returns {Promise<void>}
 */
async function cancelBatch(input) {
  const fetchFn = input.fetch ?? globalThis.fetch;
  const res = await fetchFn(`${BATCH_BASE}/${encodeURIComponent(input.batchId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${input.token}` },
  });
  if (res.status === 404) return;
  if (!res.ok) throw new Error(`Batch cancel failed: ${res.status}`);
}

/**
 * @param {number} ms
 * @returns {Promise<void>}
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * @param {{soundsConfig?: object, deps?: object}} [options]
 * @returns {{notifyComplete: Function}}
 */
function createBatchNotifier(options) {
  const opts = /** @type {{soundsConfig?: object, deps?: object}} */ (options ?? {});
  const soundsConfig = opts.soundsConfig;
  const deps = opts.deps;
  /**
   * @param {object} [batchInfo]
   * @returns {boolean}
   */
  function notifyComplete(batchInfo) {
    void batchInfo;
    return sounds.playSound('batch', soundsConfig, deps);
  }
  return { notifyComplete };
}

module.exports = {
  BATCH_BASE,
  clearBatch,
  createBatch,
  createBatchNotifier,
  getBatchByCustomId,
  getBatchStatus,
  pollBatch,
  cancelBatch,
  isBatchModel,
  stripBatchSuffix,
  upsertBatch,
  loadStore,
  saveStore,
};
