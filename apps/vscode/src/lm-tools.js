/**
 * VS Code Language Model tools registration.
 * Uses `vscode.lm?.registerTool` defensively; falls back to a no-op.
 * `vscode` is injected so tests can mock it.
 */

/** @type {Array<{name: string, description: string, parameters: string[]}>} */
const LM_TOOL_DEFS = [
  { name: 'read_files', description: 'Read workspace files.', parameters: ['path'] },
  { name: 'search_codebase', description: 'Search the codebase.', parameters: ['query'] },
  { name: 'run_commands', description: 'Run shell commands.', parameters: ['command'] },
  { name: 'write_file', description: 'Write a file.', parameters: ['path', 'content'] },
  { name: 'edit_file', description: 'Apply a diff patch.', parameters: ['path', 'patch'] },
  { name: 'web_fetch', description: 'Fetch a URL.', parameters: ['url'] },
  { name: 'web_search', description: 'Search the web.', parameters: ['query'] },
];

/**
 * Builds the vscode.lm tool definition for one entry.
 * @param {{name: string, description: string, parameters: string[]}} def - Tool def.
 * @returns {{name: string, description: string, parameters: string[]}} LM tool entry.
 */
function toLmTool(def) {
  return { name: def.name, description: def.description, parameters: [...def.parameters] };
}

/**
 * Registers Axiom tools as `vscode.lm` tools.
 * @param {any} vscode - Injected vscode API (or mock).
 * @param {Array<{name: string, invoke?: Function}>} [tools] - Executable tools to register.
 * @returns {{registered: string[], disposables: Array<any>}} Registration outcome.
 */
function registerLmTools(vscode, tools) {
  const registerTool = vscode?.lm?.registerTool;
  /** @type {string[]} */
  const registered = [];
  /** @type {Array<any>} */
  const disposables = [];
  const defs = LM_TOOL_DEFS.map(toLmTool);
  for (const def of defs) {
    if (typeof registerTool !== 'function') continue;
    const tool = /** @type {{name: string, invoke?: Function}} */ (
      (tools ?? []).find((t) => t?.name === def.name) ?? { name: def.name }
    );
    const invoke = tool.invoke ?? (async () => ({ ok: true }));
    const disposable = registerTool.call(vscode.lm, def.name, {
      description: def.description,
      invoke,
    });
    disposables.push(disposable);
    registered.push(def.name);
  }
  return { registered, disposables };
}

/**
 * Lists the LM tool definitions.
 * @returns {Array<{name: string, description: string, parameters: string[]}>} Tool defs.
 */
function listLmTools() {
  return LM_TOOL_DEFS.map(toLmTool);
}

module.exports = { registerLmTools, LM_TOOL_DEFS, listLmTools };
