const sounds = require('../core/sounds');

/**
 * OpenRouter Batch API sound hook carrier (Feature 17).
 * Fires `batch` when a batch job finishes and results are ready to replay.
 * The full batch transport (create/poll/cancel/store) is Phase 2, Step 2;
 * this file carries the completion hook so the wiring is testable today.
 */

/**
 * Batch models only expose `/api/v1/batches` (no streaming chat completions).
 * @param {unknown} modelId
 * @returns {boolean}
 */
function isBatchModel(modelId) {
  if (typeof modelId !== 'string') return false;
  return modelId.endsWith(':batch') || modelId.endsWith('-batch');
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
   * @param {object} [batchInfo] - Optional batch metadata (unused by the chime).
   * @returns {boolean} true when the batch-complete sound fired
   */
  function notifyComplete(batchInfo) {
    void batchInfo;
    return sounds.playSound('batch', soundsConfig, deps);
  }
  return { notifyComplete };
}

module.exports = { createBatchNotifier, isBatchModel };
