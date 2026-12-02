/**
 * lsp tool — goToDefinition / findReferences / hover / documentSymbol /
 * workspaceSymbol / callHierarchy. No LSP client => {ok:false, error:'no-lsp-server'}.
 * Caps 50 items.
 */

const MAX_ITEMS = 50;

/**
 * @param {{operation: string, filePath?: string, line?: number, character?: number, query?: string}} input
 * @param {{client?: object}} [context]
 * @returns {{ok: boolean, error?: string, result?: Array<unknown>}}
 */
function execute(input, context) {
  const operation = input?.operation;
  if (!operation) return { ok: false, error: 'operation is required' };
  const client = /** @type {Record<string, Function>|undefined} */ (
    /** @type {unknown} */ (context?.client)
  );
  if (!client) return { ok: false, error: 'no-lsp-server' };
  return dispatchOperation(operation, input, client);
}

/**
 * @param {string} operation
 * @param {{filePath?: string, line?: number, character?: number, query?: string}} input
 * @param {Record<string, Function>} client
 * @returns {{ok: boolean, error?: string, result?: Array<unknown>}}
 */
function dispatchOperation(operation, input, client) {
  const normalized = {
    filePath: input.filePath ?? '',
    line: input.line ?? 0,
    character: input.character ?? 0,
    query: input.query ?? '',
  };
  /** @type {Record<string, () => unknown>} */
  const map = {
    goToDefinition: () => client.goToDefinition(normalized),
    findReferences: () => client.findReferences(normalized),
    hover: () => client.hover(normalized),
    documentSymbol: () => client.documentSymbol(normalized),
    workspaceSymbol: () => client.workspaceSymbol(normalized),
    callHierarchy: () => client.callHierarchy(normalized),
  };
  const fn = map[operation];
  if (!fn) return { ok: false, error: `unknown-operation:${operation}` };
  return runClient(fn);
}

/**
 * @param {Function} fn
 * @returns {{ok: boolean, error?: string, result?: Array<unknown>}}
 */
function runClient(fn) {
  try {
    const value = fn();
    const items = Array.isArray(value) ? value.slice(0, MAX_ITEMS) : [value];
    return { ok: true, result: items };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'lsp-failed' };
  }
}

module.exports = { execute };
