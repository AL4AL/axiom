/**
 * Role router — callModel(role, request).
 * Loop names a role only; mapping to provider/model is config.
 * Fail-fast typed errors, no silent fallback. Batch models delegate.
 */

const { isBatchModel, resolveRoleEndpoint } = require('./providers');

/**
 * @typedef {{provider: 'openrouter'|'llamaCpp'|'ollama'|string, modelId: string, temperature: number, maxTokens: number|null, effort?: string|null}} RoleProfile
 * @typedef {{roles: Record<string, RoleProfile>, providers: Record<string, object>}} GatewayConfig
 */

/**
 * @param {GatewayConfig} config
 * @param {{callStream: Function, callBatch?: Function}} deps
 * @returns {{callModel: Function}}
 */
function createRoleRouter(config, deps) {
  /**
   * @param {string} role
   * @param {object} request
   * @returns {Promise<object>} normalized model result or typed error
   */
  async function callModel(role, request) {
    const profile = config?.roles?.[role];
    if (!profile) return { ok: false, retryable: false, error: `unknown-role:${role}` };
    const providers = /** @type {Record<string, import('./providers').ProviderConfig>} */ (
      config.providers ?? {}
    );
    const endpoint = resolveRoleEndpoint(
      /** @type {import('./providers').RoleProfile} */ (profile),
      providers
    );
    if (!endpoint.ok) return { ok: false, retryable: false, error: endpoint.error };
    if (isBatchModel(profile.modelId) && deps.callBatch) {
      return deps.callBatch({ profile, request });
    }
    if (typeof deps.callStream !== 'function') {
      return { ok: false, retryable: false, error: 'stream-not-wired' };
    }
    return deps.callStream({ profile, baseUrl: endpoint.baseUrl, request });
  }
  return { callModel };
}

module.exports = { createRoleRouter };
