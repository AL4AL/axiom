const { PROVIDERS, baseUrlFor } = require('./provider-catalog');

/**
 * Settings Providers page: one setup card per supported provider
 * (OpenRouter cloud, llama.cpp local, Ollama local). Each card edits its
 * own key/base URL and fetches its own model list. Fragment only — the
 * shell script wires the controls with one `acquireVsCodeApi`.
 */

/**
 * @param {import('./provider-catalog').ProviderDef} def - Provider definition.
 * @param {boolean} [hasKey] - Whether SecretStorage already holds a key (rendered as placeholder dots, never the key itself).
 * @returns {string} Key field (empty for keyless providers like Ollama).
 */
function keyField(def, hasKey) {
  if (!def.secret) return '';
  const id = `apiKey-${def.id}`;
  const placeholder = hasKey ? '••••••••••' : 'sk-or-…';
  return `<label class="field">${def.keyHint} <input type="password" id="${id}" autocomplete="off" spellcheck="false" placeholder="${placeholder}"></label>`;
}

/**
 * @param {import('./provider-catalog').ProviderDef} def - Provider definition.
 * @param {Record<string, unknown>|undefined} saved - Saved providers config.
 * @param {boolean} [hasKey] - Whether a key is already saved.
 * @returns {string} One provider card.
 */
function providerCard(def, saved, hasKey) {
  const baseUrl = baseUrlFor(def.id, saved);
  const kind = def.kind === 'local' ? 'local' : 'cloud';
  const lines = [
    '<section class="card">',
    `<h2>${def.label} <span class="hint">(${kind})</span></h2>`,
    `<p class="hint">${def.desc}</p>`,
    keyField(def, hasKey),
    `<label class="field">Base URL <input type="text" id="baseUrl-${def.id}" value="${baseUrl}" spellcheck="false"></label>`,
    `<div class="actions"><button id="fetch-${def.id}" class="secondary">Fetch models</button> <button id="test-${def.id}" class="secondary">Test connection</button> <button id="save-${def.id}">Save provider</button></div>`,
    `<p id="status-${def.id}" class="status" role="status" aria-live="polite"></p>`,
    `<ul id="models-${def.id}" class="models"></ul>`,
    '</section>',
  ];
  return lines.join('');
}

/**
 * All provider cards.
 * @param {{}} [saved] - Saved `axiom.providers` object.
 * @param {Record<string, boolean>} [hasKeys] - Per-provider saved-key flags (from SecretStorage presence).
 * @returns {string} Fragment HTML.
 */
function renderProvidersPane(saved, hasKeys) {
  return PROVIDERS.map((def) => providerCard(def, saved, Boolean(hasKeys?.[def.id]))).join('');
}

module.exports = { renderProvidersPane };
