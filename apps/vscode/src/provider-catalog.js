/**
 * Provider catalog for the Settings Providers page and the chat model
 * selector. All three providers share the OpenAI-compatible wire protocol
 * (POST {baseUrl}/chat/completions, GET {baseUrl}/models), so the LLM layer
 * needs no per-provider code — only endpoints and keys.
 */

/**
 * @typedef {{id: string, label: string, kind: 'cloud'|'local', defaultBaseUrl: string, needsKey: boolean, secret: string|null, keyHint: string, desc: string}} ProviderDef
 */

/** @type {ProviderDef[]} */
const PROVIDERS = [
  {
    id: 'openrouter',
    label: 'OpenRouter',
    kind: 'cloud',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    needsKey: true,
    secret: 'axiom.apiKey',
    keyHint: 'API key (sk-or-…) — stored in SecretStorage only.',
    desc: 'Cloud — hundreds of models behind one key.',
  },
  {
    id: 'llamaCpp',
    label: 'llama.cpp',
    kind: 'local',
    defaultBaseUrl: 'http://localhost:8080/v1',
    needsKey: false,
    secret: 'axiom.apiKey.llamaCpp',
    keyHint: 'API key — only if the server was started with --api-key, else blank.',
    desc: 'Local — llama.cpp server serving a GGUF model.',
  },
  {
    id: 'ollama',
    label: 'Ollama',
    kind: 'local',
    defaultBaseUrl: 'http://localhost:11434/v1',
    needsKey: false,
    secret: null,
    keyHint: 'Ollama needs no key — just a reachable server.',
    desc: 'Local — Ollama serving pulled models.',
  },
];

/**
 * Looks up a provider definition by id.
 * @param {string} id - Provider id (openrouter | llamaCpp | ollama).
 * @returns {ProviderDef|undefined} Provider definition or undefined.
 */
function getProvider(id) {
  return PROVIDERS.find((entry) => entry.id === id);
}

/**
 * SecretStorage key for a provider's API key (null when keyless).
 * @param {string} id - Provider id.
 * @returns {string|null} Secret name or null.
 */
function secretKeyFor(id) {
  return getProvider(id)?.secret ?? null;
}

/**
 * Normalizes a base URL (trims whitespace and trailing slashes).
 * @param {string} url - Raw base URL input.
 * @returns {string} Cleaned URL (no trailing slash).
 */
function normalizeBaseUrl(url) {
  return String(url ?? '')
    .trim()
    .replace(/\/+$/, '');
}

/**
 * Effective base URL for a provider (saved value or the default).
 * @param {string} id - Provider id.
 * @param {{}} [saved] - Saved `axiom.providers` object.
 * @returns {string} Effective base URL.
 */
function baseUrlFor(id, saved) {
  const def = getProvider(id);
  const record = /** @type {Record<string, unknown>} */ (saved ?? {});
  const savedUrl = record[`${id}BaseUrl`];
  const fallback = def?.defaultBaseUrl ?? '';
  return typeof savedUrl === 'string' && savedUrl.trim() ? normalizeBaseUrl(savedUrl) : fallback;
}

/**
 * Config key holding a provider's base URL.
 * @param {string} id - Provider id.
 * @returns {string} Settings key.
 */
function baseUrlKeyFor(id) {
  return `${id}BaseUrl`;
}

/**
 * Config key holding a provider's enable flag (inside `axiom.providers`).
 * @param {string} id - Provider id.
 * @returns {string} Settings key.
 */
function enabledKeyFor(id) {
  return `${id}Enabled`;
}

/**
 * Whether a provider is enabled. Only Ollama is on by default; the others
 * stay off until the user flips their switch (explicit false wins).
 * @param {string} id - Provider id.
 * @param {{}} [saved] - Saved `axiom.providers` object.
 * @returns {boolean} Enabled state.
 */
function isProviderEnabled(id, saved) {
  const record = /** @type {Record<string, unknown>} */ (saved ?? {});
  const value = record[enabledKeyFor(id)];
  if (typeof value === 'boolean') return value;
  return id === 'ollama';
}

/**
 * Merge-writes `axiom.providers` (one object setting). VS Code rejects
 * nested writes like `axiom.providers.<key>` as unregistered, so every
 * partial update must read the object, patch it, and write it back whole.
 * @param {any} vscode - Injected VS Code API.
 * @param {Record<string, unknown>} patch - Fields to merge.
 * @returns {Promise<void>} Write outcome.
 */
function updateProvidersConfig(vscode, patch) {
  const cfg = vscode.workspace.getConfiguration('axiom');
  const current = /** @type {Record<string, unknown>} */ (cfg.get('providers') ?? {});
  return cfg.update('providers', { ...current, ...patch }, vscode.ConfigurationTarget.Global);
}

/**
 * Checks which providers already have a saved key in SecretStorage, so the
 * settings page can show placeholder dots instead of a blank field.
 * @param {{get: Function}} secrets - Extension secrets store.
 * @returns {Promise<Record<string, boolean>>} Per-provider hasKey flags.
 */
async function hasSavedKeys(secrets) {
  /** @type {Record<string, boolean>} */
  const out = {};
  for (const def of PROVIDERS) {
    if (!def.secret) {
      out[def.id] = false;
      continue;
    }
    const value = await secrets.get(def.secret);
    out[def.id] = Boolean(value && String(value).length > 0);
  }
  return out;
}

module.exports = {
  PROVIDERS,
  getProvider,
  secretKeyFor,
  normalizeBaseUrl,
  baseUrlFor,
  baseUrlKeyFor,
  enabledKeyFor,
  isProviderEnabled,
  updateProvidersConfig,
  hasSavedKeys,
};
