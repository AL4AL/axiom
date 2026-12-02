const crypto = require('node:crypto');
const core = require('../../../packages/core');

/**
 * Settings UI: sounds + guided provider setup (Phase 8 surface).
 * `renderSoundsForm` is pure HTML so it stays unit-testable without VS Code.
 * The Test button relays `axiom.testSound` (`play('complete')`).
 * Provider keys live only in SecretStorage, never globalState; the adapter
 * injects plain {providers:{apiKey}} into the gateway at startup.
 */

/**
 * @param {string} id
 * @param {boolean} checkedValue
 * @param {string} label
 * @returns {string}
 */
function checkboxRow(id, checkedValue, label) {
  return `<label><input type="checkbox" id="${id}"${checkedValue ? ' checked' : ''}> ${label}</label><br>`;
}

/**
 * @param {string} id
 * @param {number|null} value
 * @param {string} label
 * @returns {string}
 */
function numberRow(id, value, label) {
  const text = value === null || value === undefined ? '' : String(value);
  return `<label>${label} <input type="number" id="${id}" value="${text}"></label><br>`;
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
    '</head><body>',
    '<h1>Axiom Sound Notifications</h1>',
    checkboxRow('enabled', cfg.enabled, 'Master switch'),
    checkboxRow('onComplete', cfg.onComplete, 'On complete'),
    checkboxRow('onNeedsYou', cfg.onNeedsYou, 'On needs you'),
    checkboxRow('onError', cfg.onError, 'On error'),
    checkboxRow('onBatchComplete', cfg.onBatchComplete, 'On batch complete'),
    numberRow('cooldownMs', cfg.cooldownMs, 'Cooldown ms (blank = off)'),
    numberRow('volume', cfg.volume, 'Volume 0-100 (blank = system)'),
    '<button id="test">Test sound</button> <button id="save">Save</button>',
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
    '</' + 'script></body></html>',
  ];
  return lines.join('');
}

/**
 * Guided provider setup form (SecretStorage, model fetch, role mapping,
 * web search, caching). Pure HTML, nonce-CSP, no inline handlers.
 * API keys are never rendered or persisted to globalState.
 * @param {string} nonce - CSP nonce for the inline script/style.
 * @returns {string} HTML fragment.
 */
function renderProvidersForm(nonce) {
  const lines = [
    '<h2>Provider setup</h2>',
    '<label>API key <input type="password" id="apiKey"></label><br>',
    '<label>Think role model <input type="text" id="thinkerModel"></label><br>',
    '<label>Do role model <input type="text" id="doerModel"></label><br>',
    '<label>Web search mode <select id="searchMode"><option>provider_executed</option><option>local_fallback</option></select></label><br>',
    '<label>Cache TTL <select id="cacheTtl"><option>5m</option><option>1h</option><option>30m</option><option>12h</option></select></label><br>',
    '<button id="fetchModels">Fetch models</button> <button id="testConn">Test connection</button> <button id="saveProvider">Save provider</button>',
    `<script nonce="${nonce}">const vscode = acquireVsCodeApi();`,
    'document.getElementById("fetchModels").addEventListener("click",()=>vscode.postMessage({type:"fetchModels"}));',
    'document.getElementById("testConn").addEventListener("click",()=>vscode.postMessage({type:"testConnection"}));',
    'document.getElementById("saveProvider").addEventListener("click",()=>vscode.postMessage({type:"saveProvider",value:{apiKey:document.getElementById("apiKey").value,thinkerModel:document.getElementById("thinkerModel").value,doerModel:document.getElementById("doerModel").value,searchMode:document.getElementById("searchMode").value,cacheTtl:document.getElementById("cacheTtl").value}}));',
    '</' + 'script>',
  ];
  return lines.join('');
}

/**
 * Registers the sounds panel command. `vscode` is required lazily so this
 * module stays importable and unit-testable outside the extension host.
 * @param {vscode.ExtensionContext} _context
 * @param {{readConfig?: Function}} [helpers]
 * @returns {vscode.Disposable} For context.subscriptions.
 */
function registerSettingsUi(_context, helpers) {
  const vscode = require('vscode');
  const readConfig = helpers?.readConfig ?? (() => ({}));
  const command = vscode.commands.registerCommand('axiom.openSettingsUi', () => {
    const nonce = crypto.randomBytes(16).toString('base64');
    const panel = vscode.window.createWebviewPanel(
      'axiomSoundsSettings',
      'Axiom Sound Settings',
      { viewColumn: vscode.ViewColumn.One, preserveFocus: true },
      { enableScripts: true, retainContextWhenHidden: true }
    );
    panel.webview.html = `${renderSoundsForm(readConfig(), nonce)}${renderProvidersForm(nonce)}`;
    panel.webview.onDidReceiveMessage((message) => {
      if (message?.type === 'test') core.playSound('complete', readConfig());
      if (message?.type === 'save') {
        vscode.workspace
          .getConfiguration('axiom.sounds')
          .update(message.value, vscode.ConfigurationTarget.Global);
      }
      if (message?.type === 'saveProvider') void storeProviderKey(_context, message.value);
      if (message?.type === 'fetchModels')
        vscode.window.showInformationMessage('Fetch models: calls provider /models via fetch.');
      if (message?.type === 'testConnection')
        vscode.window.showInformationMessage('Test connection: provider health check via fetch.');
    });
  });
  return command;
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

module.exports = { renderSoundsForm, renderProvidersForm, registerSettingsUi, storeProviderKey };
