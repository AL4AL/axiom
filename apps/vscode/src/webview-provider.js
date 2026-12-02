/**
 * Chat webview provider: nonce-CSP HTML, postMessage helpers, message routing.
 * `vscode` is injected; no top-level require so tests can mock it.
 */

const crypto = require('node:crypto');

/**
 * Generates a per-load nonce for script/style tags.
 * @returns {string} Nonce string.
 */
function makeNonce() {
  return crypto.randomBytes(16).toString('base64');
}

/**
 * Builds the nonce-CSP HTML template (local resources only, no inline handlers).
 * @param {{nonce?: string, csp?: string, title?: string}} options - Template options.
 * @returns {string} Full HTML document.
 */
function buildChatHtml(options) {
  const nonce = options?.nonce ?? makeNonce();
  const title = options?.title ?? 'Axiom Chat';
  const csp =
    options?.csp ??
    `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src https: data:;`;
  const lines = [
    '<!DOCTYPE html><html><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
    `<title>${title}</title>`,
    `<style nonce="${nonce}">body{font-family:sans-serif;margin:8px}</style>`,
    '</head><body>',
    '<div id="log"></div>',
    '<input id="input" placeholder="Message Axiom">',
    '<button id="send">Send</button>',
    '<input type="file" id="attach">',
    `<script nonce="${nonce}">const vscode=acquireVsCodeApi();`,
    'const log=id=>document.getElementById(id);',
    'log("send").addEventListener("click",()=>{vscode.postMessage({type:"chat",text:log("input").value});});',
    'log("attach").addEventListener("change",()=>vscode.postMessage({type:"attach"}));',
    'window.addEventListener("message",e=>{log("log").textContent+=e.data.text||"";});',
    '</' + 'script></body></html>',
  ];
  return lines.join('');
}

/**
 * @param {{vscode?: any, viewId?: string, onChat?: Function, onAttach?: Function}} deps
 * @param {{type?: string, text?: string}} msg
 * @returns {Promise<void>}
 */
async function buildHandleMessage(deps, msg) {
  if (msg?.type === 'chat' || msg?.type === 'send') {
    if (typeof deps?.onChat === 'function') await deps.onChat(msg.text ?? '');
  }
  if (msg?.type === 'attach') {
    if (typeof deps?.onAttach === 'function') await deps.onAttach();
  }
}

/**
 * @param {object|null} currentView
 * @param {object} message
 * @returns {Promise<boolean>}
 */
async function buildPostMessage(currentView, message) {
  if (!currentView) return false;
  return /** @type {{webview: {postMessage: Function}}} */ (
    /** @type {unknown} */ (currentView)
  ).webview.postMessage(message);
}

/**
 * Creates the webview provider for a sidebar view.
 * @param {{vscode?: any, viewId?: string, onChat?: Function, onAttach?: Function}} deps - Provider deps.
 * @returns {{viewId: string, getHtml: Function, postMessage: Function, handleMessage: Function, resolveWebviewView: Function}} Provider.
 */
function createWebviewProvider(deps) {
  const viewId = deps?.viewId ?? 'axiom.chat';
  /** @type {object|null} */
  let currentView = null;

  const provider = {
    viewId,
    /** @param {any} webviewView - VS Code webview view.
     * @returns {void} */
    resolveWebviewView(webviewView) {
      currentView = webviewView;
      webviewView.webview.options = { enableScripts: true, localResourceRoots: [] };
      webviewView.webview.html = provider.getHtml({ nonce: makeNonce() });
      webviewView.webview.onDidReceiveMessage(
        /** @param {unknown} msg */ (msg) =>
          provider.handleMessage(
            /** @type {{type?: string, text?: string}} */ (/** @type {unknown} */ (msg))
          )
      );
    },
    /**
     * Returns the chat HTML with nonce CSP.
     * @param {{nonce?: string, csp?: string}} [options] - Template options.
     * @returns {string} HTML document.
     */
    getHtml(options) {
      return buildChatHtml({ nonce: options?.nonce, csp: options?.csp });
    },
    /**
     * Posts a message into the webview when a view is resolved.
     * @param {object} message - Message payload.
     * @returns {Promise<boolean>} True when delivered.
     */
    async postMessage(message) {
      return buildPostMessage(currentView, message);
    },
    /**
     * Routes an incoming webview message (chat/send/attach).
     * @param {{type?: string, text?: string}} msg - Incoming message.
     * @returns {Promise<void>} Handler outcome.
     */
    async handleMessage(msg) {
      return buildHandleMessage(deps ?? {}, msg);
    },
  };
  return provider;
}

module.exports = { createWebviewProvider, buildChatHtml, makeNonce };
