/**
 * Chat webview provider: nonce-CSP HTML, postMessage helpers, message routing.
 * `vscode` is injected; no top-level require so tests can mock it.
 * Visuals live in webview-style / webview-script; this file assembles them.
 */

const crypto = require('node:crypto');
const { chatCss } = require('./webview-style');
const { chatScript } = require('./webview-script');

/**
 * Generates a per-load nonce for script/style tags.
 * @returns {string} Nonce string.
 */
function makeNonce() {
  return crypto.randomBytes(16).toString('base64');
}

/**
 * Builds the Axiom-mark inline SVG (diamond).
 * @param {number} size - Pixels.
 * @returns {string} SVG markup.
 */
function markSvg(size) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true"><polygon points="8,1.5 14.5,8 8,14.5 1.5,8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><polygon points="8,5 11,8 8,11 5,8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
}

/**
 * Picker markup for one role (Kilo-style: button + searchable popover).
 * @param {string} role - Role id (thinker | doer | reviewer).
 * @param {string} label - Visible label.
 * @returns {string} Picker markup.
 */
function pickerHtml(role, label) {
  const chev =
    '<svg class="model-chev" width="10" height="10" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 4l4 5H4l4-5z"/></svg>';
  const lines = [
    `<div class="model-pick" data-role="${role}">`,
    `<span class="model-label">${label}</span>`,
    `<button type="button" class="model-btn" id="${role}Btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="${role}Pop" aria-label="${label} model">`,
    `<span class="model-cur" id="${role}Cur">Loading models…</span>${chev}</button>`,
    `<div class="model-pop" id="${role}Pop" hidden role="dialog" aria-label="${label} model">`,
    '<div class="model-search-wrap"><input class="model-search" id="',
    `${role}Search" type="text" placeholder="Search models…" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="${role}List" aria-label="Search ${label} models"></div>`,
    `<div class="model-list" id="${role}List" role="listbox" aria-label="${label} models"></div>`,
    '</div></div>',
  ];
  return lines.join('');
}

/**
 * @returns {string} Body markup.
 */
function chatBody() {
  const lines = [
    '<div class="app">',
    '<header class="topbar"><button id="newTask" class="chip">New task</button><button id="stop" class="chip">Stop</button></header>',
    '<div class="stepper" aria-label="pipeline steps"><span class="step">Thinker</span><span>→</span><span class="step">Doer</span><span>→</span><span class="step">Reviewer</span></div>',
    '<section class="plan-card" id="planCard" hidden><h2>Plan</h2><div class="plan-body"></div></section>',
    '<section class="done-card" id="doneCard" hidden><h2>Done</h2><button id="viewFiles" class="chip">View files</button></section>',
    '<div class="history-panel"><input id="history-search" placeholder="Search history"><div id="history-list"></div></div>',
    '<div class="row"><label>Log filter <select id="log-filter"><option>All</option><option>info</option><option>warn</option><option>error</option></select></label><button id="revert" class="chip">Revert</button><button id="retry" class="chip">Retry</button></div>',
    '<div id="approval-card" class="approval-card" hidden></div>',
    '<main id="messages" class="messages">',
    '<section id="empty" class="empty">',
    markSvg(44),
    '<h1>Ask Axiom anything</h1>',
    '<p>Code, explain, refactor, or debug — without leaving your editor. Choose a starter or type below.</p>',
    '<div class="chips">',
    '<button class="chip">Explain this file</button>',
    '<button class="chip">Fix the failing test</button>',
    '<button class="chip">Plan a refactor</button>',
    '<button class="chip">Write docs</button>',
    '</div>',
    '</section>',
    '</main>',
    '<footer class="composer">',
    '<div class="mode-row"><div class="segmented" role="tablist" aria-label="Mode"><button id="mode-code" class="chip mode-btn" data-mode="code" aria-pressed="true">Code</button><button id="mode-debug" class="chip mode-btn" data-mode="debug" aria-pressed="false">Debug</button><button id="mode-plan" class="chip mode-btn" data-mode="plan" aria-pressed="false">Plan</button><button id="mode-ask" class="chip mode-btn" data-mode="ask" aria-pressed="false">Ask</button></div><label class="think-pick">Thinking <select id="thinkingLevel"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></label><span class="think-hint">reasoning effort</span></div>',
    '<div class="model-row">',
    pickerHtml('thinker', 'Thinker'),
    pickerHtml('doer', 'Doer'),
    pickerHtml('reviewer', 'Reviewer'),
    '</div>',
    '<div id="model-fetch-status" class="model-fetch-status" aria-live="polite" aria-atomic="true">',
    '<span id="model-fetch-message">Checking providers and preparing model lists…</span>',
    '<div class="model-fetch-progress" role="progressbar" aria-label="Fetching provider models"><span></span></div>',
    '<span id="model-fetch-elapsed">Elapsed: 0s</span>',
    '</div>',
    '<div class="input-box">',
    '<textarea id="input" rows="1" placeholder="Message Axiom… (Enter to send)"></textarea>',
    '<button id="send" class="send-btn" title="Send" aria-label="Send" disabled>',
    '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8 8 2.5 13.5 8M8 2.5V13.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    '</button>',
    '<input type="file" id="attach" hidden>',
    '</div>',
    '<div class="hint"><span>Enter to send · Shift+Enter for new line</span><span id="status" class="status"></span></div>',
    '</footer>',
    '</div>',
  ];
  return lines.join('');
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
    `<style nonce="${nonce}">${chatCss()}</style>`,
    '</head><body>',
    chatBody(),
    `<script nonce="${nonce}">${chatScript()}</script>`,
    '</body></html>',
  ];
  return lines.join('');
}

/**
 * @param {{vscode?: any, viewId?: string, onChat?: Function, onAttach?: Function, onAction?: Function, onStop?: Function, onModel?: Function}} deps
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
  if (msg?.type === 'stop') {
    if (typeof deps?.onStop === 'function') await deps.onStop();
  }
  if (msg?.type === 'newTask' || msg?.type === 'openSettings' || msg?.type === 'showLogs') {
    if (typeof deps?.onAction === 'function') await deps.onAction(msg.type);
  }
  if (
    msg?.type === 'selectModel' ||
    msg?.type === 'modelsRequest' ||
    msg?.type === 'setMode' ||
    msg?.type === 'setThinkingLevel'
  ) {
    if (typeof deps?.onModel === 'function')
      await deps.onModel(
        /** @type {{type?: string, role?: string, provider?: string, modelId?: string, disabled?: boolean, mode?: string, thinkingLevel?: string}} */ (
          msg
        )
      );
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
 * @param {{vscode?: any, viewId?: string, onChat?: Function, onAttach?: Function, onAction?: Function, onStop?: Function, onModel?: Function, onResolve?: Function}} deps - Provider deps.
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
      webviewView.webview.options = {
        enableScripts: true,
        localResourceRoots: [],
        retainContextWhenHidden: true,
      };
      webviewView.webview.html = provider.getHtml({ nonce: makeNonce() });
      if (typeof deps?.onResolve === 'function') deps.onResolve();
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
     * Routes an incoming webview message (chat/send/attach/actions).
     * @param {{type?: string, text?: string}} msg - Incoming message.
     * @returns {Promise<void>} Handler outcome.
     */
    async handleMessage(msg) {
      return buildHandleMessage(deps ?? {}, msg);
    },
  };
  return provider;
}

module.exports = { createWebviewProvider, buildChatHtml, makeNonce, markSvg };
