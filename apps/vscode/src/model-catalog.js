const {
  PROVIDERS,
  baseUrlFor,
  secretKeyFor,
  isProviderEnabled,
  updateProvidersConfig,
} = require('./provider-catalog');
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
 * @param {Function|undefined} onFetchStart - Called once the provider request starts.
 * @returns {Promise<{provider: string, label: string, models: Array<{id: string, name: string, contextLength: number|null, promptPrice: number|null, completionPrice: number|null}>}|null>} Group or null.
 */
async function fetchGroup(def, cfg, apiKey, fetchImpl, onFetchStart) {
  if (!isProviderEnabled(def.id, cfg)) return null;
  if (def.needsKey && !apiKey) return null;
  if (typeof onFetchStart === 'function') await onFetchStart(def.id);
  const result = await fetchProviderModels({
    providerId: def.id,
    baseUrl: baseUrlFor(def.id, cfg),
    apiKey,
    fetchImpl,
    timeoutMs: 15000,
  });
  if (!result.ok || !result.models?.length) return null;
  return { provider: def.id, label: def.label, models: result.models };
}

/**
 * @param {{getProviders?: Function, getSecret?: Function, fetchImpl?: Function, onFetchStart?: Function}} [deps] - Injected readers.
 * @returns {Promise<{groups: Array<{provider: string, label: string, models: Array<unknown>}>, active: {thinker: object, doer: object, reviewer: object|null}}>} Catalog.
 */
async function buildModelCatalog(deps) {
  const cfg = /** @type {Record<string, unknown>} */ (deps?.getProviders?.() ?? {});
  const groups = await Promise.all(
    PROVIDERS.map(async (def) => {
      const apiKey = /** @type {string} */ (await deps?.getSecret?.(def.id)) ?? '';
      return fetchGroup(def, cfg, apiKey, deps?.fetchImpl ?? globalThis.fetch, deps?.onFetchStart);
    })
  );
  return {
    groups: groups.filter((group) => group !== null),
    active: {
      thinker: roleActive(cfg, 'thinker'),
      doer: { provider: providerOf(cfg, 'activeProvider'), modelId: modelOf(cfg, 'doerModel') },
      reviewer: reviewerActive(cfg),
    },
  };
}

/**
 * @param {Record<string, unknown>} cfg - Saved providers config.
 * @param {string} key - Config key for a provider id.
 * @returns {string} Provider id or the default.
 */
function providerOf(cfg, key) {
  const value = cfg[key];
  return typeof value === 'string' && value ? value : 'openrouter';
}

/**
 * @param {Record<string, unknown>} cfg - Saved providers config.
 * @param {string} key - Config key for a model id.
 * @returns {string} Model id or empty.
 */
function modelOf(cfg, key) {
  const value = cfg[key];
  return typeof value === 'string' ? value : '';
}

/**
 * Active thinker selection (its own provider, falling back to the doer one).
 * @param {Record<string, unknown>} cfg - Saved providers config.
 * @param {string} role - Role ('thinker' or 'reviewer').
 * @returns {{provider: string, modelId: string}} Active thinker.
 */
function roleActive(cfg, role) {
  const providerKey = role === 'thinker' ? 'thinkerProvider' : 'reviewerProvider';
  const modelKey = role === 'thinker' ? 'thinkerModel' : 'reviewerModel';
  const provider =
    typeof cfg[providerKey] === 'string' && cfg[providerKey]
      ? /** @type {string} */ (cfg[providerKey])
      : providerOf(cfg, 'activeProvider');
  return { provider, modelId: modelOf(cfg, modelKey) };
}

/**
 * Active reviewer selection (null when disabled).
 * @param {Record<string, unknown>} cfg - Saved providers config.
 * @returns {{provider: string, modelId: string}|null} Active reviewer or null.
 */
function reviewerActive(cfg) {
  if (cfg.reviewerEnabled === false) return null;
  return roleActive(cfg, 'reviewer');
}

/**
 * Builds the active role selection from the current saved config.
 * @param {Record<string, unknown>} cfg - Saved providers config.
 * @returns {{thinker: object, doer: object, reviewer: object|null}} Active selection.
 */
function activeFrom(cfg) {
  return {
    thinker: roleActive(cfg, 'thinker'),
    doer: { provider: providerOf(cfg, 'activeProvider'), modelId: modelOf(cfg, 'doerModel') },
    reviewer: reviewerActive(cfg),
  };
}

/**
 * Keeps the chat model selector in sync: resolves provider keys, pushes the
 * catalog to the chat webview, and persists selector picks (active provider
 * + chat model) to `axiom.providers`. The last good catalog is cached, so a
 * recreated webview renders instantly from cache while a silent background
 * fetch refreshes it; `vscode` and `post` are injected so this stays
 * importable and unit-testable outside the extension host.
 * @param {{vscode?: any, context?: {secrets: {get: Function, store: Function}}, getProviders?: Function, post?: Function}} [deps] - Injected deps.
 * @returns {{readApiKey: Function, push: Function, handleMessage: Function}} Sync helpers.
 */
function createModelSync(deps) {
  const vscode = deps?.vscode;
  const context = deps?.context;
  /** @type {{groups: Array<{provider: string, label: string, models: Array<unknown>}>, active: {thinker: object, doer: object, reviewer: object|null}}|null} */
  let cached = null;
  let seq = 0;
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
   * Posts a catalog snapshot to the chat view.
   * @param {{groups: Array<{provider: string, label: string, models: Array<unknown>}>, active: {thinker: object, doer: object, reviewer: object|null}}} catalog - Catalog to post.
   * @returns {Promise<void>} Post outcome.
   */
  async function postCatalog(catalog) {
    await deps?.post?.({ type: 'models', ...catalog });
  }
  /**
   * Posts model-fetch status for the chat picker.
   * @param {object} message - Loading state payload.
   * @returns {Promise<void>} Post outcome.
   */
  async function postLoading(message) {
    await deps?.post?.({ type: 'modelsLoading', ...message });
  }
  /**
   * Pushes the catalog (provider groups + active selection) to the chat view.
   * Serves the cached snapshot immediately (with freshly-read active, so a
   * just-changed selection is never reverted), then refreshes from the
   * providers in the background. Only the latest push applies.
   * @returns {Promise<void>} Push outcome.
   */
  async function push() {
    const now = deps?.getProviders?.() ?? {};
    if (cached) await postCatalog({ groups: cached.groups, active: activeFrom(now) });
    const mine = ++seq;
    const startedAt = Date.now();
    const fetching = new Set();
    await postLoading({ active: true, startedAt, providers: [] });
    const fresh = await buildModelCatalog({
      getProviders: deps?.getProviders,
      getSecret: readApiKey,
      fetchImpl: globalThis.fetch,
      onFetchStart: async (/** @type {string} */ providerId) => {
        if (mine !== seq) return;
        fetching.add(providerId);
        await postLoading({ active: true, startedAt, providers: [...fetching] });
      },
    });
    if (mine !== seq) return;
    const latest = activeFrom(deps?.getProviders?.() ?? {});
    cached =
      fresh.groups.length > 0 || !cached
        ? { groups: fresh.groups, active: latest }
        : { groups: cached.groups, active: latest };
    await postCatalog(cached);
    const refreshCount = fresh.groups.reduce((count, group) => count + group.models.length, 0);
    await postLoading({
      active: false,
      startedAt,
      elapsedMs: Date.now() - startedAt,
      providers: [...fetching],
      modelCount: cached.groups.reduce((count, group) => count + group.models.length, 0),
      refreshCount,
    });
  }
  /**
   * Handles chat model selector messages from the webview. Each select owns
   * one role: thinker/doer map to their model + provider (doer's provider is
   * `activeProvider`); reviewer additionally toggles `reviewerEnabled`.
   * @param {{type?: string, role?: string, provider?: string, modelId?: string, disabled?: boolean}} msg - Webview message.
   * @returns {Promise<void>} Handler outcome.
   */
  async function handleMessage(msg) {
    if (msg?.type === 'selectModel') await persistRole(msg);
    await push();
  }
  /**
   * Persists one role selection. `doer` uses `activeProvider` for back-compat.
   * @param {{role?: string, provider?: string, modelId?: string, disabled?: boolean}} msg - Selection message.
   * @returns {Promise<void>} Persist outcome.
   */
  async function persistRole(msg) {
    const role = msg.role ?? 'doer';
    if (msg.disabled) {
      await updateProvidersConfig(vscode, { reviewerEnabled: false });
      return;
    }
    const keys =
      role === 'thinker'
        ? ['thinkerModel', 'thinkerProvider']
        : role === 'reviewer'
          ? ['reviewerModel', 'reviewerProvider']
          : ['doerModel', 'activeProvider'];
    const patch = {
      [keys[0]]: msg.modelId ?? '',
      [keys[1]]: msg.provider ?? 'openrouter',
    };
    const next = role === 'reviewer' ? { ...patch, reviewerEnabled: true } : patch;
    await updateProvidersConfig(vscode, next);
  }
  return { readApiKey, push, handleMessage };
}

module.exports = { buildModelCatalog, createModelSync };
