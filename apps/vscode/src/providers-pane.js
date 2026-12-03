const { PROVIDERS, baseUrlFor } = require('./provider-catalog');

/**
 * Settings Providers page: one setup card per supported provider
 * (OpenRouter cloud, llama.cpp local, Ollama local). Each card edits its
 * own key/base URL and fetches its own model list. Fragment only — the
 * shell script wires the controls with one `acquireVsCodeApi`.
 */

/**
 * @param {import('./provider-catalog').ProviderDef} def - Provider definition.
 * @returns {string} Key field (empty for keyless providers like Ollama).
 */
function keyField(def) {
  if (!def.secret) return '';
  const id = `apiKey-${def.id}`;
  return `<label class="field">${def.keyHint} <input type="password" id="${id}" autocomplete="off" spellcheck="false" placeholder="sk-or-…"></label>`;
}

/**
 * @param {import('./provider-catalog').ProviderDef} def - Provider definition.
 * @param {Record<string, unknown>|undefined} saved - Saved providers config.
 * @returns {string} One provider card.
 */
function providerCard(def, saved) {
  const baseUrl = baseUrlFor(def.id, saved);
  const kind = def.kind === 'local' ? 'local' : 'cloud';
  const lines = [
    '<section class="card">',
    `<h2>${def.label} <span class="hint">(${kind})</span></h2>`,
    `<p class="hint">${def.desc}</p>`,
    keyField(def),
    `<label class="field">Base URL <input type="text" id="baseUrl-${def.id}" value="${baseUrl}" spellcheck="false"></label>`,
    `<div class="actions"><button id="fetch-${def.id}" class="secondary">Fetch models</button> <button id="test-${def.id}" class="secondary">Test connection</button> <button id="save-${def.id}">Save provider</button></div>`,
    `<ul id="models-${def.id}" class="models"></ul>`,
    '</section>',
  ];
  return lines.join('');
}

/**
 * All provider cards.
 * @param {{}} [saved] - Saved `axiom.providers` object.
 * @returns {string} Fragment HTML.
 */
function renderProvidersPane(saved) {
  return PROVIDERS.map((def) => providerCard(def, saved)).join('');
}

module.exports = { renderProvidersPane };
