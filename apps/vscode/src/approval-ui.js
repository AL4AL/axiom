/**
 * Approval UI: allow/deny/ask quick-pick dialog for tool calls.
 * `vscode` is injected so tests can pass a mock; no top-level require.
 */

/**
 * Maps a tool name to a one-line action verb for the prompt.
 * @param {string} tool - Tool name.
 * @returns {string} Verb phrase.
 */
function toolVerb(tool) {
  if (tool.startsWith('run_') || tool === 'run-commands') return 'run commands';
  if (tool.startsWith('write') || tool.startsWith('edit')) return 'modify files';
  if (tool.startsWith('read')) return 'read files';
  return `use ${tool}`;
}

/**
 * Builds the human-readable approval message for a tool call.
 * @param {{tool: string, input?: object}} request - Tool call request.
 * @returns {string} Approval prompt text.
 */
function buildApprovalMessage(request) {
  const tool = request?.tool ?? 'unknown';
  const detail = JSON.stringify(request?.input ?? {});
  const preview = detail.length > 140 ? `${detail.slice(0, 140)}…` : detail;
  return `Axiom: ${toolVerb(tool)}? (${tool})\n${preview}\n\nAllow once, deny, or ask to decide later.`;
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
  /** @type {Array<{label: string, value: 'allow'|'deny'|'ask', detail: string}>} */
  const picks = [
    { label: '✓ Allow once', value: 'allow', detail: 'Proceed with this call.' },
    { label: '✕ Deny', value: 'deny', detail: 'Block this call and continue.' },
    { label: '? Ask later', value: 'ask', detail: 'File a question instead.' },
  ];
  const choice = await quickPick.call(vscode.window, picks, {
    placeHolder: message,
    matchOnDetail: true,
  });
  if (!choice) return undefined;
  return /** @type {'allow'|'deny'|'ask'} */ (choice.value);
}

module.exports = { showApprovalDialog, buildApprovalMessage, toolVerb };
