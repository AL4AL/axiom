/**
 * Approval UI: allow/deny/ask quick-pick dialog for tool calls.
 * `vscode` is injected so tests can pass a mock; no top-level require.
 */

/**
 * Builds the human-readable approval message for a tool call.
 * @param {{tool: string, input?: object}} request - Tool call request.
 * @returns {string} Approval prompt text.
 */
function buildApprovalMessage(request) {
  const tool = request?.tool ?? 'unknown';
  const detail = JSON.stringify(request?.input ?? {});
  const preview = detail.length > 120 ? `${detail.slice(0, 120)}...` : detail;
  return `Axiom approval: allow ${tool}?\n${preview}`;
}

/**
 * Shows the approval dialog and resolves to the user choice.
 * @param {any} vscode - Injected vscode API (or mock).
 * @param {{tool: string, input?: object}} request - Tool call request.
 * @returns {Promise<'allow'|'deny'|'ask'|undefined>} User choice.
 */
async function showApprovalDialog(vscode, request) {
  const quickPick = vscode?.window?.showQuickPick;
  if (typeof quickPick !== 'function') return undefined;
  const message = buildApprovalMessage(request);
  /** @type {Array<{label: string, value: 'allow'|'deny'|'ask'}>} */
  const picks = [
    { label: 'Allow', value: 'allow' },
    { label: 'Deny', value: 'deny' },
    { label: 'Ask', value: 'ask' },
  ];
  const choice = await quickPick.call(vscode.window, picks, { placeHolder: message });
  if (!choice) return undefined;
  return /** @type {'allow'|'deny'|'ask'} */ (choice.value);
}

module.exports = { showApprovalDialog, buildApprovalMessage };
