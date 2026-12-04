const { PROVIDERS, baseUrlFor, isProviderEnabled } = require('./provider-catalog');

/**
 * Settings Providers page: one setup card per supported provider
 * (OpenRouter cloud, llama.cpp local, Ollama local). Each card edits its
 * own key/base URL and fetches its own model list. Fragment only — the
 * shell script wires the controls with one `acquireVsCodeApi`.
 */

/**
 * @param {import('./provider-catalog').ProviderDef} def - Provider definition.
 * @param {boolean} [hasKey] - Whether SecretStorage already holds a key (rendered as placeholder dots, never the key itself).
 * @param {boolean} [enabled] - Whether the provider is switched on.
 * @returns {string} Key field (empty for keyless providers like Ollama).
 */
function keyField(def, hasKey, enabled) {
  if (!def.secret) return '';
  const id = `apiKey-${def.id}`;
  const placeholder = hasKey ? '••••••••••' : 'sk-or-…';
  const dis = enabled ? '' : ' disabled';
  return `<label class="field">${def.keyHint} <input type="password" id="${id}" autocomplete="off" spellcheck="false" placeholder="${placeholder}"${dis}></label>`;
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
  const enabled = isProviderEnabled(def.id, saved);
  const dis = enabled ? '' : ' disabled';
  const checked = enabled ? ' checked' : '';
  const cardClass = enabled ? 'card' : 'card disabled';
  const lines = [
    `<section class="${cardClass}" data-provider="${def.id}" aria-disabled="${String(!enabled)}">`,
    `<h2>${def.label} <span class="hint">(${kind})</span></h2>`,
    `<p class="hint">${def.desc}</p>`,
    `<label class="row"><input type="checkbox" id="enabled-${def.id}"${checked}> Enabled</label>`,
    keyField(def, hasKey, enabled),
    `<label class="field">Base URL <input type="text" id="baseUrl-${def.id}" value="${baseUrl}" spellcheck="false"${dis}></label>`,
    `<div class="actions"><button id="fetch-${def.id}" class="secondary"${dis}>Fetch models</button> <button id="test-${def.id}" class="secondary"${dis}>Test connection</button> <button id="save-${def.id}"${dis}>Save provider</button></div>`,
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
  const cfg = /** @type {Record<string, unknown>} */ (saved ?? {});
  const action = typeof cfg.defaultAction === 'string' ? cfg.defaultAction : 'ask';
  const opt = (/** @type {string} */ v, /** @type {string} */ label) =>
    `<option${action === v ? ' selected' : ''}>${label}</option>`;
  const head = `<section class="card providers-head"><span class="connected-dot" aria-label="Connected"></span><span>Connected</span><button type="button" class="eye" aria-label="show key" title="Show key">eye</button><label class="field">Permission <select id="permission">${opt('ask', 'Ask each time')}${opt('auto', 'Auto allow')}${opt('deny', 'Deny')}</select></label></section>`;
  return (
    head + PROVIDERS.map((def) => providerCard(def, saved, Boolean(hasKeys?.[def.id]))).join('')
  );
}

module.exports = { renderProvidersPane };
