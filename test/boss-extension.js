/**
 * Boss extension-host checks: webview bridge, approval deny, logger,
 * terminal executor, empty message. Fast, no LLM needed.
 */
const { createWebviewProvider } = require('../apps/vscode/src/webview-provider');
const { showApprovalDialog } = require('../apps/vscode/src/approval-ui');
const { createAxiomLogger } = require('../apps/vscode/src/logger');
const { has } = require('./boss-static');
/**
 * Runs host-bridge checks against a live chat runtime.
 * @param {Function} check - check(name, ok) collector.
 * @param {any} chat - Live chat runtime.
 * @param {Record<string, Function>} executors - Tool executors map.
 * @returns {Promise<void>}
 */
async function runExtensionChecks(check, chat, executors) {
  /** @type {string[]} */
  const hits = [];
  /** @param {string} t @returns {Promise<void>} */
  const onChat = async (t) => {
    hits.push(t);
  };
  const pv = createWebviewProvider({
    onChat,
    onAction: onChat,
    onStop: async () => void hits.push('stop'),
  });
  const view = {
    webview: {
      options: {},
      html: '',
      onDidReceiveMessage: () => {},
      postMessage: async () => true,
    },
  };
  pv.resolveWebviewView(view);
  await pv.handleMessage({ type: 'chat', text: 'hi' });
  await pv.handleMessage({ type: 'stop' });
  check('stop bridge calls onStop', hits.includes('stop'));
  check(
    'webview CSP + chat bridge',
    has(pv.getHtml({ nonce: 'n1' }), 'Content-Security-Policy') && hits.includes('hi')
  );
  const deny = await showApprovalDialog(
    { window: { showQuickPick: async () => ({ value: 'deny' }) } },
    { tool: 'write_file' }
  );
  check('approval deny', deny === 'deny');
  /** @type {string[]} */
  const logs = [];
  /** @param {string} m @returns {void} */
  const appendLine = (m) => {
    logs.push(m);
  };
  const log = createAxiomLogger({ createOutputChannel: () => ({ appendLine, show() {} }) }, {});
  log.info('hi');
  check(
    'logger writes',
    logs.some((m) => m.includes('[info]'))
  );
  const term = await executors.run_commands({ fileName: 'axiom' });
  check('terminal executor', term.ok === true);
  const empty = await chat.runChat('');
  check('empty msg friendly', empty.ok === false);
  const anyChat = /** @type {Record<string, unknown>} */ (chat);
  check('14 stop()', typeof anyChat.stop === 'function' || typeof anyChat.cancel === 'function');
  check('19 retry()', typeof anyChat.retry === 'function');
  check('18 undo()', typeof anyChat.undo === 'function' || typeof anyChat.revert === 'function');
}
module.exports = { runExtensionChecks };
