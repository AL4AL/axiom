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
 * @param {string} title - Document title.
 * @returns {string} Body markup.
 */
function chatBody(title) {
  const lines = [
    '<div class="app">',
    '<header class="topbar">',
    `<span class="mark" aria-hidden="true">${markSvg(18)}</span>`,
    `<span class="title">${title}</span>`,
    '<span class="subtitle">Chat</span>',
    '<span class="spacer"></span>',
    '<button class="icon-btn" data-action="newTask" title="New task" aria-label="New task"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>',
    '<button class="icon-btn" data-action="openSettings" title="Settings" aria-label="Settings"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 1v2.5M8 12.5V15M1 8h2.5M12.5 8H15M3 3l1.7 1.7M11.3 11.3 13 13M13 3l-1.7 1.7M4.7 11.3 3 13" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg></button>',
    '<button class="icon-btn" data-action="showLogs" title="Show logs" aria-label="Show logs"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="4" width="11" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5 8h6M5 10.5h3.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg></button>',
    '</header>',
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
    chatBody(title),
    `<script nonce="${nonce}">${chatScript()}</script>`,
    '</body></html>',
  ];
  return lines.join('');
}

/**
 * @param {{vscode?: any, viewId?: string, onChat?: Function, onAttach?: Function, onAction?: Function}} deps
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
  if (msg?.type === 'newTask' || msg?.type === 'openSettings' || msg?.type === 'showLogs') {
    if (typeof deps?.onAction === 'function') await deps.onAction(msg.type);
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
 * @param {{vscode?: any, viewId?: string, onChat?: Function, onAttach?: Function, onAction?: Function}} deps - Provider deps.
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
