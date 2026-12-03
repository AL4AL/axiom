const { PROVIDERS, baseUrlFor, secretKeyFor } = require('./provider-catalog');
const { fetchProviderModels } = require('./provider-fetch');

/**
 * Builds the chat model catalog: for every configured provider, its model
 * list becomes a selector group. Configured means reachable — OpenRouter
 * needs a saved key, locals need a live server. Fetches run in parallel.
 */

/**
 * @param {typeof PROVIDERS[number]} def - Provider definition.
 * @param {{}} cfg - Saved `axiom.providers`.
 * @param {string} apiKey - Resolved key ('' when keyless or unset).
 * @param {Function} fetchImpl - Injected fetch.
 * @returns {Promise<{provider: string, label: string, models: string[]}|null>} Group or null.
 */
async function fetchGroup(def, cfg, apiKey, fetchImpl) {
  if (def.needsKey && !apiKey) return null;
  const result = await fetchProviderModels({
    providerId: def.id,
    baseUrl: baseUrlFor(def.id, cfg),
    apiKey,
    fetchImpl,
    timeoutMs: 3000,
  });
  if (!result.ok || !result.models?.length) return null;
  return { provider: def.id, label: def.label, models: result.models };
}

/**
 * @param {{getProviders?: Function, getSecret?: Function, fetchImpl?: Function}} [deps] - Injected readers.
 * @returns {Promise<{groups: Array<{provider: string, label: string, models: string[]}>, active: {provider: string, modelId: string}}>} Catalog.
 */
async function buildModelCatalog(deps) {
  const cfg = /** @type {Record<string, unknown>} */ (deps?.getProviders?.() ?? {});
  const groups = await Promise.all(
    PROVIDERS.map(async (def) => {
      const apiKey = /** @type {string} */ (await deps?.getSecret?.(def.id)) ?? '';
      return fetchGroup(def, cfg, apiKey, deps?.fetchImpl ?? globalThis.fetch);
    })
  );
  return {
    groups: groups.filter((group) => group !== null),
    active: {
      provider: typeof cfg.activeProvider === 'string' ? cfg.activeProvider : 'openrouter',
      modelId: typeof cfg.doerModel === 'string' ? cfg.doerModel : '',
    },
  };
}

/**
 * Keeps the chat model selector in sync: resolves provider keys, pushes the
 * catalog to the chat webview, and persists selector picks (active provider
 * + chat model) to `axiom.providers`. `vscode` and `post` are injected so
 * this stays importable and unit-testable outside the extension host.
 * @param {{vscode?: any, context?: {secrets: {get: Function, store: Function}}, getProviders?: Function, post?: Function}} [deps] - Injected deps.
 * @returns {{readApiKey: Function, push: Function, handleMessage: Function}} Sync helpers.
 */
function createModelSync(deps) {
  const vscode = deps?.vscode;
  const context = deps?.context;
  /**
   * Resolves a provider's API key from SecretStorage ('' for keyless locals).
   * @param {string} providerId - Provider id.
   * @returns {Promise<string>} Key or empty.
   */
  async function readApiKey(providerId) {
    const secret = secretKeyFor(providerId ?? 'openrouter');
    if (!secret || !context?.secrets) return '';
    return (await context.secrets.get(secret)) ?? '';
  }
  /**
   * Pushes the catalog (provider groups + active selection) to the chat view.
   * @returns {Promise<void>} Push outcome.
   */
  async function push() {
    const catalog = await buildModelCatalog({
      getProviders: deps?.getProviders,
      getSecret: readApiKey,
      fetchImpl: globalThis.fetch,
    });
    await deps?.post?.({ type: 'models', ...catalog });
  }
  /**
   * Handles chat model selector messages from the webview.
   * @param {{type?: string, provider?: string, modelId?: string}} msg - Webview message.
   * @returns {Promise<void>} Handler outcome.
   */
  async function handleMessage(msg) {
    if (msg?.type === 'selectModel') {
      const config = vscode.workspace.getConfiguration('axiom.providers');
      await config.update(
        'activeProvider',
        msg.provider ?? 'openrouter',
        vscode.ConfigurationTarget.Global
      );
      await config.update('doerModel', msg.modelId ?? '', vscode.ConfigurationTarget.Global);
    }
    await push();
  }
  return { readApiKey, push, handleMessage };
}

module.exports = { buildModelCatalog, createModelSync };
