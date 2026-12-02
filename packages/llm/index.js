/**
 * LLM package entry point (pure JS, no `vscode` imports).
 * Exports provider configs, registry, compatible adapter, router, MCP, batch.
 */

const providers = require('./providers');
const registry = require('./models-registry');
const adapter = require('./openai-compatible');
const router = require('./role-router');
const mcp = require('./mcp-client');
const batch = require('./openrouter-batch');
const stream = require('./stream');

module.exports = {
  ProviderDefaults: providers.ProviderDefaults,
  createProviders: providers.createProviders,
  resolveProvider: providers.resolveProvider,
  resolveRoleEndpoint: providers.resolveRoleEndpoint,
  isBatchModel: batch.isBatchModel,
  stripBatchSuffix: batch.stripBatchSuffix,
  createModelRegistry: registry.createModelRegistry,
  SeedEntries: registry.SeedEntries,
  buildRequest: adapter.buildRequest,
  buildHeaders: adapter.buildHeaders,
  classifyError: adapter.classifyError,
  parseSseLine: adapter.parseSseLine,
  parseTTL: adapter.parseTTL,
  createCallStream: stream.createCallStream,
  asOpenAiTools: stream.asOpenAiTools,
  createRoleRouter: router.createRoleRouter,
  qualifyToolName: mcp.qualifyToolName,
  listMcpTools: mcp.listTools,
  invokeMcpTool: mcp.invokeTool,
  createBatch: batch.createBatch,
  pollBatch: batch.pollBatch,
  cancelBatch: batch.cancelBatch,
  getBatchStatus: batch.getBatchStatus,
  upsertBatch: batch.upsertBatch,
  getBatchByCustomId: batch.getBatchByCustomId,
  clearBatch: batch.clearBatch,
  createBatchNotifier: batch.createBatchNotifier,
};
