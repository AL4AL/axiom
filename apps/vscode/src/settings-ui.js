const crypto = require('node:crypto');
const core = require('../../../packages/core');
const {
  FORM_CSS,
  renderSettingsPanel,
  renderProvidersPane,
  renderModelsPane,
  renderSoundsSection,
} = require('./settings-shell');
const { renderSidebar } = require('./settings-nav');
const catalog = require('./provider-catalog');
const {
  getProvider,
  secretKeyFor,
  normalizeBaseUrl,
  hasSavedKeys,
  enabledKeyFor,
  updateProvidersConfig,
} = catalog;
const { fetchProviderModels } = require('./provider-fetch');

/** Standalone sounds document (the live panel serves the same section via the shell). @param {{enabled?: boolean, onComplete?: boolean, onNeedsYou?: boolean, onError?: boolean, onBatchComplete?: boolean, cooldownMs?: number|null, volume?: number|null}} raw Saved sounds config. @param {string} nonce CSP nonce. @returns {string} Full HTML document. */
function renderSoundsForm(raw, nonce) {
  const lines = [
    '<!DOCTYPE html><html><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src https: data:">`,
    `<style nonce="${nonce}">${FORM_CSS}</style>`,
    '</head><body><div class="wrap">',
    renderSoundsSection(raw),
    `<script nonce="${nonce}">const vscode = acquireVsCodeApi();`,
    'function read(){const n=id=>{const v=document.getElementById(id).value;return v===""?null:Number(v)};',
    'return {enabled:document.getElementById("enabled").checked,',
    'onComplete:document.getElementById("onComplete").checked,',
    'onNeedsYou:document.getElementById("onNeedsYou").checked,',
    'onError:document.getElementById("onError").checked,',
    'onBatchComplete:document.getElementById("onBatchComplete").checked,',
    'cooldownMs:n("cooldownMs"), volume:n("volume")} }',
    'document.getElementById("test").addEventListener("click",()=>vscode.postMessage({type:"test"}));',
    'document.getElementById("save").addEventListener("click",()=>vscode.postMessage({type:"save",value:read()}));',
    '</' + 'script></div></body></html>',
  ];
  return lines.join('');
}

/** Legacy provider form (kept for validation tests). @param {string} nonce CSP nonce. @param {{thinkerModel?: string, doerModel?: string, searchMode?: string, cacheTtl?: string}} [providers] Saved mapping. @returns {string} HTML fragment. */
function renderProvidersForm(nonce, providers) {
  const thinker = providers?.thinkerModel ?? '';
  const doer = providers?.doerModel ?? '';
  const searchMode = providers?.searchMode ?? 'provider_executed';
  const cacheTtl = providers?.cacheTtl ?? '5m';
  const lines = [
    '<section class="card">',
    '<h2>Provider setup</h2>',
    '<p class="hint">API key is stored in SecretStorage only — never in settings or logs.</p>',
    '<label class="field">API key <input type="password" id="apiKey" autocomplete="off" spellcheck="false" placeholder="sk-or-…"></label>',
    `<label class="field">Think role model <input type="text" id="thinkerModel" value="${thinker}" placeholder="e.g. openai/gpt-4o"></label>`,
    `<label class="field">Do role model <input type="text" id="doerModel" value="${doer}" placeholder="e.g. openai/gpt-4o-mini"></label>`,
    `<label class="field">Web search mode <select id="searchMode"><option${searchMode === 'provider_executed' ? ' selected' : ''}>provider_executed</option><option${searchMode === 'local_fallback' ? ' selected' : ''}>local_fallback</option></select></label>`,
    `<label class="field">Cache TTL <select id="cacheTtl">${['5m', '1h', '30m', '12h'].map((ttl) => `<option${ttl === cacheTtl ? ' selected' : ''}>${ttl}</option>`).join('')}</select></label>`,
    '<div class="actions"><button id="fetchModels" class="secondary">Fetch models</button> <button id="testConn" class="secondary">Test connection</button> <button id="saveProvider">Save provider</button></div>',
    '<ul id="models" class="models"></ul>',
    `</section><script nonce="${nonce}">`,
    'document.getElementById("fetchModels").addEventListener("click",()=>vscode.postMessage({type:"fetchModels"}));',
    'document.getElementById("testConn").addEventListener("click",()=>vscode.postMessage({type:"testConnection"}));',
    'document.getElementById("saveProvider").addEventListener("click",()=>vscode.postMessage({type:"saveProvider",value:{apiKey:document.getElementById("apiKey").value,thinkerModel:document.getElementById("thinkerModel").value,doerModel:document.getElementById("doerModel").value,searchMode:document.getElementById("searchMode").value,cacheTtl:document.getElementById("cacheTtl").value}}));',
    'window.addEventListener("message",e=>{const d=e.data||{};if(d.type!=="models")return;',
    'const list=document.getElementById("models");list.replaceChildren();',
    '(d.models||[]).slice(0,50).forEach(m=>{const li=document.createElement("li");li.textContent=(m&&m.id)||String(m);list.append(li)});});',
    '</' + 'script>',
  ];
  return lines.join('');
}

/** Fetches /models for one provider (typed key wins, else the saved secret). @param {{secrets: {get: Function}}} context Extension context. @param {string} providerId Provider id. @param {string} [baseUrl] Form base URL. @param {string} [formKey] Form key. @returns {Promise<{ok: boolean, models?: Array<unknown>, error?: string}>} Outcome. */
async function fetchModels(context, providerId, baseUrl, formKey) {
  const id = providerId ?? 'openrouter';
  const secret = secretKeyFor(id);
  const saved = secret ? /** @type {string} */ (await context.secrets.get(secret)) : '';
  const apiKey = formKey || saved || '';
  const url = baseUrl || getProvider(id)?.defaultBaseUrl || '';
  return fetchProviderModels({
    providerId: id,
    baseUrl: url,
    apiKey,
    fetchImpl: globalThis.fetch,
    timeoutMs: 8000,
  });
}

/** Registers the sounds panel command (`vscode` lazy so the module stays testable). @param {vscode.ExtensionContext} _context Extension context. @param {{readConfig?: Function, readProvidersConfig?: Function, onProvidersChanged?: Function}} [helpers] Injected readers. @returns {vscode.Disposable} Command. */
function registerSettingsUi(_context, helpers) {
  const vscode = require('vscode');
  const readConfig = helpers?.readConfig ?? (() => ({}));
  const readProvidersConfig = helpers?.readProvidersConfig ?? (() => ({}));
  const command = vscode.commands.registerCommand('axiom.openSettingsUi', async () => {
    const nonce = crypto.randomBytes(16).toString('base64');
    const panel = vscode.window.createWebviewPanel(
      'axiomSettings',
      'Axiom Settings',
      { viewColumn: vscode.ViewColumn.One, preserveFocus: true },
      { enableScripts: true, retainContextWhenHidden: true }
    );
    const hasKeys = await hasSavedKeys(_context.secrets).catch(() => ({}));
    const html = renderSettingsPanel({
      sidebarHtml: renderSidebar('providers'),
      panes: {
        providers: renderProvidersPane(readProvidersConfig(), hasKeys),
        models: renderModelsPane(readProvidersConfig()),
        notifications: renderSoundsSection(readConfig()),
      },
      activeId: 'providers',
      nonce,
    });
    panel.webview.html = html;
    /** @param {string} provider @param {string} op @param {boolean} ok @param {string|undefined} [error] */
    const postResult = (provider, op, ok, error) =>
      panel.webview.postMessage({ type: 'providerResult', provider, op, ok, error });
    panel.webview.onDidReceiveMessage((message) => {
      if (message?.type === 'test') core.playSound('complete', readConfig());
      if (message?.type === 'save') {
        vscode.workspace
          .getConfiguration('axiom')
          .update('sounds', message.value, vscode.ConfigurationTarget.Global);
      }
      const providerId = message?.provider ?? message?.value?.provider ?? 'openrouter';
      const formKey = message?.apiKey ?? message?.value?.apiKey;
      const formBaseUrl = message?.baseUrl ?? message?.value?.baseUrl;
      if (message?.type === 'toggleProvider') handleToggle(vscode, helpers, postResult, message);
      if (message?.type === 'saveProvider') {
        const target = message?.provider ?? message?.value?.provider ?? '';
        void saveProvider(_context, message.value ?? message)
          .then(() => {
            helpers?.onProvidersChanged?.();
            postResult(target, 'save', true);
          })
          .catch((error) => {
            const text = error instanceof Error ? error.message : String(error);
            postResult(target, 'save', false, text);
            vscode.window.showErrorMessage(`Could not save provider: ${text}`);
          });
      }
      if (message?.type === 'fetchModels')
        void fetchModels(_context, providerId, formBaseUrl, formKey).then((result) => {
          if (result.ok)
            panel.webview.postMessage({
              type: 'models',
              provider: providerId,
              models: result.models,
            });
          const text = result.ok ? `Fetched ${result.models?.length ?? 0} models.` : result.error;
          vscode.window.showInformationMessage(String(text ?? 'Fetch failed.'));
          postResult(providerId, 'fetch', result.ok, result.error);
        });
      if (message?.type === 'testConnection')
        void fetchModels(_context, providerId, formBaseUrl, formKey).then((result) => {
          const text = result.ok ? 'Connection OK.' : result.error;
          vscode.window.showInformationMessage(String(text ?? 'Connection failed.'));
          postResult(providerId, 'test', result.ok, result.error);
        });
    });
  });
  return command;
}

/** Persists one enable toggle to `axiom.providers`. @param {any} vscode VS Code API. @param {{onProvidersChanged?: Function}|undefined} helpers Injected hooks. @param {Function} postResult Result poster. @param {{provider?: string, enabled?: boolean}} message Toggle message. @returns {void} */
function handleToggle(vscode, helpers, postResult, message) {
  const id = message?.provider ?? '';
  const on = Boolean(message?.enabled);
  updateProvidersConfig(vscode, { [enabledKeyFor(id)]: on })
    .then(() => {
      helpers?.onProvidersChanged?.();
      postResult(id, 'toggle', true);
    })
    .catch((error) => {
      const text = error instanceof Error ? error.message : String(error);
      postResult(id, 'toggle', false, text);
      vscode.window.showErrorMessage(`Could not switch provider: ${text}`);
    });
}

/** Saves one provider card: key to SecretStorage only; base URL + mapping (and the enable flag) merge into `axiom.providers`. @param {{secrets: {store: Function}}} context Extension context. @param {{provider?: string, apiKey?: string, baseUrl?: string, enabled?: boolean, thinkerModel?: string, doerModel?: string, searchMode?: string, cacheTtl?: string, mode?: string, thinkingLevel?: string, defaultAction?: string}} value Provider form value. @returns {Promise<void>} Save outcome. */
async function saveProvider(context, value) {
  const vscode = require('vscode');
  await storeProviderKey(context, value);
  /** @type {Record<string, string>} */
  const defaults = {
    thinkerModel: 'gpt-4o-mini',
    doerModel: 'gpt-4o-mini',
    searchMode: 'provider_executed',
    cacheTtl: '5m',
  };
  /** @type {Record<string, unknown>} */
  const patch = {};
  for (const [key, fallback] of Object.entries(defaults)) {
    if (!value || !(key in value)) continue;
    const posted = value[/** @type {'thinkerModel'|'doerModel'|'searchMode'|'cacheTtl'} */ (key)];
    patch[key] = posted || fallback;
  }
  if (value?.mode && ['plan', 'code', 'ask', 'debug'].includes(value.mode)) patch.mode = value.mode;
  if (value?.thinkingLevel && ['low', 'medium', 'high'].includes(value.thinkingLevel))
    patch.thinkingLevel = value.thinkingLevel;
  if (value?.defaultAction && ['ask', 'auto', 'deny'].includes(value.defaultAction))
    patch.defaultAction = value.defaultAction;
  if (value?.baseUrl !== undefined) {
    const id = value.provider ?? 'openrouter';
    patch[`${id}BaseUrl`] =
      normalizeBaseUrl(value.baseUrl) || getProvider(id)?.defaultBaseUrl || '';
  }
  if (value?.enabled !== undefined && value?.provider)
    patch[enabledKeyFor(value.provider)] = Boolean(value.enabled);
  if (Object.keys(patch).length > 0) await updateProvidersConfig(vscode, patch);
  vscode.window.showInformationMessage('Provider saved.');
}

/** Persists the provider API key to SecretStorage only (keyless providers store nothing). @param {{secrets: {store: Function}}} context Extension context. @param {{provider?: string, apiKey?: string}} value Provider form value. @returns {Promise<void>} Store outcome. */
function storeProviderKey(context, value) {
  const secret = secretKeyFor(value?.provider ?? 'openrouter');
  const key = String(value?.apiKey ?? '');
  if (!secret || !key) return Promise.resolve();
  return context.secrets.store(secret, key);
}

module.exports = {
  renderSoundsForm,
  renderProvidersForm,
  registerSettingsUi,
  storeProviderKey,
  saveProvider,
  fetchModels,
  FORM_CSS,
};
