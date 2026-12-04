/**
 * Boss static UX checks (26 items). Pure builders + source greps.
 */
const fs = require('node:fs');
const path = require('node:path');
const { buildChatHtml } = require('../apps/vscode/src/webview-provider');
const { chatCss } = require('../apps/vscode/src/webview-style');
const { chatScript } = require('../apps/vscode/src/webview-script');
const { buildApprovalMessage } = require('../apps/vscode/src/approval-ui');
const { buildDiffHtml, parseUnifiedDiff } = require('../apps/vscode/src/diff-review');
const { renderProvidersPane } = require('../apps/vscode/src/providers-pane');
const { renderSoundsSection } = require('../apps/vscode/src/settings-shell');
const { friendlyError } = require('../apps/vscode/src/chat-runtime');
const { ExecutorToolNames } = require('../apps/vscode/src/tool-executors');
/** @param {string} h @param {string} n @returns {boolean} */
function has(h, n) {
  return h.includes(n);
}
/** Runs all static UX checks. @param {Function} check - check(name, ok) collector. @returns {void} */
function runStaticChecks(check) {
  const html = buildChatHtml({ nonce: 'boss' });
  const css = chatCss();
  const script = chatScript();
  const providers = renderProvidersPane({}, {});
  const sounds = renderSoundsSection({});
  const approval = buildApprovalMessage({ tool: 'write_file', input: { path: 'a.js' } });
  const termApproval = buildApprovalMessage({ tool: 'run_commands', input: { fileName: 'axiom' } });
  const D = 'diff --git a/a.js b/a.js\n--- a/a.js\n+++ b/a.js\n@@ -1 +1 @@\n-x\n+hello a';
  const diff = buildDiffHtml(parseUnifiedDiff(D));
  const rtSrc = fs.readFileSync(`${__dirname}/../apps/vscode/src/chat-runtime.js`, 'utf8');
  const extSrc = fs.readFileSync(`${__dirname}/../apps/vscode/src/extension.js`, 'utf8');
  const provSrc = fs.readFileSync(`${__dirname}/../apps/vscode/src/webview-provider.js`, 'utf8');
  check('1 Connected + eye', has(providers, 'Connected') && has(providers, 'eye'));
  check('2 price + check', has(script, 'Free') && has(css, '.model-check'));
  check('3 New task', has(html, 'newTask') && has(html, 'New task'));
  check('4 hint Enter/Shift', has(html, 'Message Axiom') && has(html, 'Shift+Enter'));
  check('5 no dead ctx chips', !has(html, 'ctx-chip') && !has(html, 'whole workspace'));
  check('6 segmented Ask', has(html, 'mode-code') && has(html, 'Ask'));
  check('7 plan-card', has(script, 'plan-card') || has(html, 'plan-card'));
  check('8 stepper', has(html, 'stepper') && has(css, '.stepper'));
  check('9 approval-card', has(approval, 'Allow once') && has(rtSrc, 'approval-card'));
  check('10 terminal orange', has(termApproval, 'run commands') && has(css, 'approval-terminal'));
  check('11 diff line nums', has(diff, 'data-line') && has(diff, ':1"'));
  check(
    '12 T/D/R labels',
    has(script, 'Thinker') && has(script, 'Doer') && has(script, 'Reviewer')
  );
  check('13 Suggestion:', has(rtSrc, 'Suggestion:') && !has(rtSrc, 'JSON.stringify(unaccepted'));
  check(
    '14 Stop wired',
    has(html, 'id="stop"') &&
      has(provSrc, "msg?.type === 'stop'") &&
      has(extSrc, 'onStop') &&
      has(rtSrc, 'function stop()')
  );
  check('15 queue not busy', has(rtSrc, 'queue') && !has(rtSrc, "'busy'"));
  check('16 done-card', has(html, 'done-card') && has(html, 'View files'));
  check('17 file:line links', has(rtSrc, 'file:line') && has(script, 'data-file'));
  check('18 Revert', has(html, 'Revert') && has(script, 'revert'));
  check('19 Retry', has(html, 'Retry') && has(rtSrc, 'retry'));
  check('20 no [object', !has(friendlyError('config:[object Object]'), '[object'));
  check('21 Ask/Auto/Deny', has(extSrc, 'defaultAction') && has(providers, 'Ask each time'));
  check('22 no dead reviewer pill', !has(script, 'Reviewer off') && !has(html, 'reviewer-off'));
  check('23 history search', has(html, 'history-search') && has(html, 'history-list'));
  check('24 log filter', has(extSrc, 'showLogs') && has(html, 'log-filter'));
  check('25 Listen', has(sounds, 'Listen') && has(sounds, 'Test sound'));
  check('26 try-dots', has(css, '.try-dots') && has(css, 'Try 1/3'));
  check('no edit dup', !ExecutorToolNames.includes('edit'));
  check(
    'ext wired',
    has(extSrc, 'registerWebviewViewProvider') &&
      has(extSrc, 'badge.show()') &&
      has(extSrc, 'snapshot.track')
  );
}
module.exports = { runStaticChecks, has };
