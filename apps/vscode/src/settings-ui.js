const crypto = require('node:crypto');
const core = require('../../../packages/core');

/**
 * Settings UI: sounds section (Phase 8 surface, Feature 17 slice).
 * `renderSoundsForm` is pure HTML so it stays unit-testable without VS Code.
 * The Test button relays `axiom.testSound` (`play('complete')`).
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
    panel.webview.html = renderSoundsForm(readConfig(), nonce);
    panel.webview.onDidReceiveMessage((message) => {
      if (message?.type === 'test') core.playSound('complete', readConfig());
      if (message?.type === 'save') {
        vscode.workspace
          .getConfiguration('axiom.sounds')
          .update(message.value, vscode.ConfigurationTarget.Global);
      }
    });
  });
  return command;
}

module.exports = { renderSoundsForm, registerSettingsUi };
