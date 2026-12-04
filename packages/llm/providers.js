/**
 * Provider configurations (Phase 2).
 * Single OpenAI-compatible adapter handles OpenRouter, llama.cpp, Ollama.
 * Pure JS, fetch-only, no `http2`. Unknown provider fails fast.
 */

/**
 * @typedef {'openrouter'|'llamaCpp'|'ollama'} ProviderId
 * @typedef {{baseUrl: string, adapter: string}} ProviderConfig
 * @typedef {{provider: ProviderId, modelId: string, temperature: number, maxTokens: number|null, effort?: string|null}} RoleProfile
 */

const ProviderDefaults = {
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', adapter: 'openaiCompatible' },
  llamaCpp: { baseUrl: 'http://localhost:8080/v1', adapter: 'openaiCompatible' },
  ollama: { baseUrl: 'http://localhost:11434/v1', adapter: 'openaiCompatible' },
};

/**
 * @param {Record<string, Partial<ProviderConfig>>?} overrides
 * @returns {Record<string, ProviderConfig>}
 */
function createProviders(overrides) {
  const providers = /** @type {Record<string, ProviderConfig>} */ ({ ...ProviderDefaults });
  if (!overrides) return providers;
  for (const [key, value] of Object.entries(overrides)) {
    providers[key] = { ...providers[key], ...value };
  }
  return providers;
}

/**
 * @param {Record<string, ProviderConfig>} providers
 * @param {string} providerId
 * @returns {{ok: boolean, config?: ProviderConfig, error?: string}}
 */
function resolveProvider(providers, providerId) {
  const config = providers?.[providerId];
  if (!config) return { ok: false, error: `unknown-provider:${providerId}` };
  return { ok: true, config };
}

/**
 * @param {RoleProfile} profile
 * @param {Record<string, ProviderConfig>} providers
 * @returns {{ok: boolean, baseUrl?: string, error?: string}}
 */
function resolveRoleEndpoint(profile, providers) {
  const resolved = resolveProvider(providers, profile.provider);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  return { ok: true, baseUrl: resolved.config?.baseUrl };
}

/**
 * @param {string} modelId
 * @returns {boolean}
 */
function isBatchModel(modelId) {
  if (typeof modelId !== 'string') return false;
  return modelId.endsWith(':batch') || modelId.endsWith('-batch');
}

/**
 * @param {string} batchModelId
 * @returns {string}
 */
function stripBatchSuffix(batchModelId) {
  return batchModelId.replace(/:batch$/, '').replace(/-batch$/, '');
}

module.exports = {
  ProviderDefaults,
  createProviders,
  isBatchModel,
  resolveProvider,
  resolveRoleEndpoint,
  stripBatchSuffix,
};
