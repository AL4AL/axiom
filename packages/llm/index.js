/**
 * LLM package entry point (pure JS, no `vscode` imports).
 * Wiring for Feature 17: batch-complete sound hook.
 */

const batchModule = require('./openrouter-batch');

module.exports = {
  createBatchNotifier: batchModule.createBatchNotifier,
  isBatchModel: batchModule.isBatchModel,
};
