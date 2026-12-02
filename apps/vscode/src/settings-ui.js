const crypto = require('node:crypto');
const core = require('../../../packages/core');

/**
 * Settings UI: sounds + guided provider setup (Phase 8 surface).
 * `renderSoundsForm` is pure HTML so it stays unit-testable without VS Code.
 * The Test button relays `axiom.testSound` (`play('complete')`).
 * Provider keys live only in SecretStorage, never globalState; the adapter
 * injects plain {providers:{apiKey}} into the gateway at startup.
 */

const FORM_CSS = [
  'body{margin:0;padding:20px;font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);color:var(--vscode-foreground);background:var(--vscode-editor-background)}',
  '.wrap{max-width:640px;margin:0 auto;display:flex;flex-direction:column;gap:16px}',
  '.card{border:1px solid var(--vscode-widget-border);border-radius:8px;padding:16px;background:var(--vscode-sideBar-background,var(--vscode-editor-background))}',
  '.card h1{margin:0 0 4px;font-size:16px}',
  '.card h2{margin:0 0 10px;font-size:14px}',
  '.hint{color:var(--vscode-descriptionForeground);font-size:12px;margin:0 0 8px}',
  '.row{display:flex;align-items:center;gap:8px;padding:6px 0;cursor:pointer}',
  '.row input{accent-color:var(--vscode-focusBorder);width:16px;height:16px;flex-shrink:0}',
  '.field{display:block;padding:6px 0;font-size:12px;color:var(--vscode-descriptionForeground)}',
  '.field input,.field select{display:block;width:100%;margin-top:4px;padding:6px 8px;background:var(--vscode-input-background);border:1px solid var(--vscode-input-border,var(--vscode-widget-border));border-radius:4px;color:var(--vscode-input-foreground);font:inherit;font-size:13px;box-sizing:border-box}',
  '.field input:focus,.field select:focus{outline:1px solid var(--vscode-focusBorder);outline-offset:0}',
  '.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}',
  'button{padding:6px 14px;border-radius:4px;border:1px solid transparent;background:var(--vscode-button-background);color:var(--vscode-button-foreground);cursor:pointer;font:inherit;font-size:13px}',
  'button:hover{background:var(--vscode-button-hoverBackground)}',
  'button.secondary{background:var(--vscode-button-secondaryBackground);color:var(--vscode-button-secondaryForeground)}',
  'button.secondary:hover{background:var(--vscode-button-secondaryHoverBackground,var(--vscode-button-secondaryBackground))}',
  'button:focus-visible{outline:1px solid var(--vscode-focusBorder);outline-offset:1px}',
  '.models{max-height:160px;overflow:auto;margin:10px 0 0;padding-left:22px;color:var(--vscode-descriptionForeground);font-size:12px}',
].join('\n');

/**
 * @param {string} id
 * @param {boolean} checkedValue
 * @param {string} label
 * @returns {string}
 */
function checkboxRow(id, checkedValue, label) {
  const checked = checkedValue ? ' checked' : '';
  return `<label class="row"><input type="checkbox" id="${id}"${checked}> ${label}</label>`;
}

/**
 * @param {string} id
 * @param {number|null} value
 * @param {string} label
 * @returns {string}
 */
function numberRow(id, value, label) {
  const text = value === null || value === undefined ? '' : String(value);
  return `<label class="field">${label} <input type="number" id="${id}" value="${text}"></label>`;
}

/**
 * @param {{enabled?: boolean, onComplete?: boolean, onNeedsYou?: boolean, onError?: boolean, onBatchComplete?: boolean, cooldownMs?: number|null, volume?: number|null}} raw
 * @param {string} nonce - CSP nonce for the inline script/style.
 * @returns {string} Full HTML document (no remote resources, no inline handlers).
 */
function renderSoundsForm(raw, nonce) {
  const cfg = core.parseSoundsConfig(raw);
  const lines = [
    '<!DOCTYPE html><html><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src https: data:">`,
    `<style nonce="${nonce}">${FORM_CSS}</style>`,
    '</head><body><div class="wrap">',
    '<section class="card">',
    '<h1>Axiom Sound Notifications</h1>',
    '<p class="hint">Play a sound when tasks finish, need you, or error.</p>',
    checkboxRow('enabled', cfg.enabled, 'Master switch'),
    checkboxRow('onComplete', cfg.onComplete, 'On complete'),
    checkboxRow('onNeedsYou', cfg.onNeedsYou, 'On needs you'),
    checkboxRow('onError', cfg.onError, 'On error'),
    checkboxRow('onBatchComplete', cfg.onBatchComplete, 'On batch complete'),
    numberRow('cooldownMs', cfg.cooldownMs, 'Cooldown ms (blank = off)'),
    numberRow('volume', cfg.volume, 'Volume 0-100 (blank = system)'),
    '<div class="actions"><button id="test">Test sound</button> <button id="save" class="secondary">Save</button></div>',
    '</section>',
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

/**
 * Guided provider setup form (SecretStorage, model fetch, role mapping,
 * web search, caching). Pure HTML, nonce-CSP, no inline handlers.
 * API keys are never rendered or persisted to globalState.
 * The script reuses the `vscode` API handle from the sounds script —
 * calling acquireVsCodeApi() twice in one webview throws in the host.
 * @param {string} nonce - CSP nonce for the inline script/style.
 * @param {{thinkerModel?: string, doerModel?: string, searchMode?: string, cacheTtl?: string}} [providers] - Current saved mapping.
 * @returns {string} HTML fragment.
 */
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
    '(d.models||[]).slice(0,50).forEach(m=>{const li=document.createElement("li");li.textContent=m;list.append(li)});});',
    '</' + 'script>',
  ];
  return lines.join('');
}

/**
 * Fetches the model list for the saved provider via /models.
 * @param {{secrets: {get: Function}}} context - Extension context with secrets.
 * @returns {Promise<{ok: boolean, models?: string[], error?: string}>} Outcome.
 */
async function fetchModels(context) {
  const key = /** @type {string} */ (await context.secrets.get('axiom.apiKey')) ?? '';
  if (!key) return { ok: false, error: 'Save your API key first.' };
  const res = await fetch('https://openrouter.ai/api/v1/models', {
    headers: { Authorization: `Bearer ${key}` },
  }).catch(() => null);
  if (!res?.ok) return { ok: false, error: 'Fetch failed — check the key and connection.' };
  const body = /** @type {{data?: Array<{id?: string}>}} */ (await res.json().catch(() => ({})));
  const models = (body.data ?? [])
    .map((entry) => entry.id ?? '')
    .filter(Boolean)
    .slice(0, 50);
  return { ok: true, models };
}

/**
 * Registers the sounds panel command. `vscode` is required lazily so this
 * module stays importable and unit-testable outside the extension host.
 * @param {vscode.ExtensionContext} _context
 * @param {{readConfig?: Function, readProvidersConfig?: Function}} [helpers]
 * @returns {vscode.Disposable} For context.subscriptions.
 */
function registerSettingsUi(_context, helpers) {
  const vscode = require('vscode');
  const readConfig = helpers?.readConfig ?? (() => ({}));
  const readProvidersConfig = helpers?.readProvidersConfig ?? (() => ({}));
  const command = vscode.commands.registerCommand('axiom.openSettingsUi', () => {
    const nonce = crypto.randomBytes(16).toString('base64');
    const panel = vscode.window.createWebviewPanel(
      'axiomSettings',
      'Axiom Settings',
      { viewColumn: vscode.ViewColumn.One, preserveFocus: true },
      { enableScripts: true, retainContextWhenHidden: true }
    );
    const base = renderSoundsForm(readConfig(), nonce);
    const providers = renderProvidersForm(nonce, readProvidersConfig());
    panel.webview.html = base.replace('</body></html>', `${providers}</body></html>`);
    panel.webview.onDidReceiveMessage((message) => {
      if (message?.type === 'test') core.playSound('complete', readConfig());
      if (message?.type === 'save') {
        vscode.workspace
          .getConfiguration('axiom')
          .update('sounds', message.value, vscode.ConfigurationTarget.Global);
      }
      if (message?.type === 'saveProvider') void saveProvider(_context, message.value);
      if (message?.type === 'fetchModels')
        void fetchModels(_context).then((result) => {
          if (result.ok) panel.webview.postMessage({ type: 'models', models: result.models });
          const text = result.ok ? `Fetched ${result.models?.length ?? 0} models.` : result.error;
          vscode.window.showInformationMessage(String(text ?? 'Fetch failed.'));
        });
      if (message?.type === 'testConnection')
        void fetchModels(_context).then((result) => {
          const text = result.ok ? 'Connection OK.' : result.error;
          vscode.window.showInformationMessage(String(text ?? 'Connection failed.'));
        });
    });
  });
  return command;
}

/**
 * Saves the provider form: the API key goes to SecretStorage only,
 * the role model mapping persists to `axiom.providers` settings.
 * @param {{secrets: {store: Function}}} context - Extension context with secrets.
 * @param {{apiKey?: string, thinkerModel?: string, doerModel?: string, searchMode?: string, cacheTtl?: string}} value - Provider form value.
 * @returns {Promise<void>} Save outcome.
 */
async function saveProvider(context, value) {
  const vscode = require('vscode');
  await storeProviderKey(context, value);
  /** @type {Record<string, string>} */
  const providers = {
    thinkerModel: value?.thinkerModel ?? 'gpt-4o-mini',
    doerModel: value?.doerModel ?? 'gpt-4o-mini',
    reviewerModel: 'gpt-4o-mini',
    searchMode: value?.searchMode ?? 'provider_executed',
    cacheTtl: value?.cacheTtl ?? '5m',
  };
  const config = vscode.workspace.getConfiguration('axiom.providers');
  for (const [key, entry] of Object.entries(providers)) {
    await config.update(key, entry, vscode.ConfigurationTarget.Global);
  }
  vscode.window.showInformationMessage('Provider saved.');
}

/**
 * Persists the provider API key to SecretStorage only. Keys never touch
 * globalState or packages/llm. The adapter injects {providers:{apiKey}}
 * into the gateway at startup.
 * @param {{secrets: {store: Function}}} context - Extension context with secrets.
 * @param {{apiKey?: string}} value - Provider form value.
 * @returns {Promise<void>} Store outcome.
 */
function storeProviderKey(context, value) {
  const key = String(value?.apiKey ?? '');
  if (!key) return Promise.resolve();
  return context.secrets.store('axiom.apiKey', key);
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
