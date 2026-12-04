/**
 * Tool executors: map core tool names to VS Code APIs.
 * `vscode` is injected (mock-friendly); this module never requires it directly.
 */

const runCommandTool = require('../../../packages/core/tools/run-commands');

/**
 * @typedef {{workspaceRoot: string, vscode: any, spawnFn?: Function, mode?: string, readMode?: Function, sessionId?: string, enableRtk?: boolean}} ExecutorDeps
 * @typedef {{kind: string, fileName: string, command?: string, timeoutMs?: number, workdir?: string, mode?: string}} TerminalInput
 */

/**
 * Resolves a workspace-relative path against the root.
 * @param {string} workspaceRoot - Workspace root directory.
 * @param {string} relPath - Relative path from the caller.
 * @returns {string} Joined path.
 */
function joinPath(workspaceRoot, relPath) {
  const root = workspaceRoot.replace(/\/+$/, '');
  const rel = (relPath ?? '').replace(/^\/+/, '');
  if (!rel) return root;
  return `${root}/${rel}`;
}

/**
 * Wraps a vscode.Uri.file call when the API is present.
 * @param {any} vscode - Injected vscode API (or mock).
 * @param {string} absPath - Absolute file path.
 * @returns {object} Uri value.
 */
function toUri(vscode, absPath) {
  if (vscode?.Uri?.file) return vscode.Uri.file(absPath);
  return { fsPath: absPath };
}

/**
 * Resolves the vscode API: injected mock wins, lazy host require otherwise.
 * @returns {object} vscode API module.
 */
function resolveVscode() {
  try {
    return require('vscode');
  } catch {
    return {};
  }
}

/**
 * Creates tool executor functions bound to VS Code APIs.
 * @param {ExecutorDeps} deps - Injected vscode API and workspace root.
 * @returns {Record<string, Function>} Map of tool name -> async execute fn.
 */
function createToolExecutors(deps) {
  const vscode = deps?.vscode ?? resolveVscode();
  const workspaceRoot = deps?.workspaceRoot ?? '';

  /**
   * Reads a workspace file as UTF-8 text.
   * @param {{path?: string, relPath?: string}} input - File input.
   * @returns {Promise<string>} File text.
   */
  async function readWorkspaceFile(input) {
    const rel = input?.path ?? input?.relPath ?? '';
    const uri = toUri(vscode, joinPath(workspaceRoot, rel));
    const data = await vscode.workspace.fs.readFile(uri);
    return Buffer.from(data).toString('utf8');
  }

  /**
   * Writes a workspace file as UTF-8 text.
   * @param {{path?: string, relPath?: string, content?: string}} input - File input.
   * @returns {Promise<{ok: boolean, path: string}>} Write outcome.
   */
  async function writeWorkspaceFile(input) {
    const rel = input?.path ?? input?.relPath ?? '';
    const abs = joinPath(workspaceRoot, rel);
    await vscode.workspace.fs.writeFile(toUri(vscode, abs), Buffer.from(input?.content ?? ''));
    return { ok: true, path: rel };
  }

  /**
   * Runs a command for real via the core tool (file-backed output, structured
   * result). Falls back to a visible terminal when no command is given.
   * @param {TerminalInput} input - Terminal input.
   * @returns {Promise<{ok: boolean, fileName?: string, result?: string, exit?: number|null, timeout?: boolean, truncated?: boolean, outputPath?: string, isWrite?: boolean}>} Terminal outcome.
   */
  async function runCommands(input) {
    if (typeof input?.command === 'string' && input.command.trim().length > 0) {
      const modeFromFn = typeof deps?.readMode === 'function' ? deps.readMode() : undefined;
      return runCommandTool.execute(
        { command: input.command, timeoutMs: input.timeoutMs, workdir: input.workdir },
        {
          cwd: workspaceRoot,
          spawnFn: deps?.spawnFn,
          mode: input.mode ?? modeFromFn ?? deps?.mode,
          sessionId: deps?.sessionId,
          enableRtk: deps?.enableRtk,
        }
      );
    }
    return runInTerminal(input ?? {});
  }

  /**
   * Opens a visible terminal (create + show).
   * @param {TerminalInput} input - Terminal input.
   * @returns {Promise<{ok: boolean, fileName: string}>} Terminal outcome.
   */
  async function runInTerminal(input) {
    const name = input?.fileName ?? 'axiom';
    const terminal = vscode.window.createTerminal({ name, cwd: workspaceRoot });
    if (typeof terminal.show === 'function') terminal.show();
    return { ok: true, fileName: name };
  }

  return {
    read_files: readWorkspaceFile,
    write_file: writeWorkspaceFile,
    edit_file: writeWorkspaceFile,
    edit: writeWorkspaceFile,
    run_commands: runCommands,
    terminal: runInTerminal,
  };
}

/** @type {string[]} */
const ExecutorToolNames = ['read_files', 'write_file', 'edit_file', 'run_commands', 'terminal'];

module.exports = { createToolExecutors, ExecutorToolNames };
