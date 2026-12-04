/**
 * Model-facing tool definitions for the six VS Code file/terminal
 * executors. Passed via `toModelTools` in the chat turn loop so the
 * model can plan tool calls with real JSON schemas.
 */

/** @type {Array<{name: string, description: string, inputSchema: object}>} */
const TOOL_DEFS = [
  {
    name: 'read_files',
    description: 'Read the contents of a workspace file.',
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Workspace-relative path.' } },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description: 'Write full contents to a workspace file.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Workspace-relative path.' },
        content: { type: 'string', description: 'Full file contents.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'edit_file',
    description: 'Replace a file with new contents (diff edits go through the diff tool).',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Workspace-relative path.' },
        content: { type: 'string', description: 'Full file contents.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'run_commands',
    description: 'Run a shell command and return its output.',
    inputSchema: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Command to run.' },
        timeoutMs: {
          type: 'number',
          description: 'Timeout in milliseconds (default 120000, max 600000).',
        },
        workdir: { type: 'string', description: 'Working directory (default workspace root).' },
      },
      required: ['command'],
    },
  },
  {
    name: 'edit',
    description: 'Write full contents to a workspace file (edit alias).',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Workspace-relative path.' },
        content: { type: 'string', description: 'Full file contents.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'terminal',
    description: 'Open a visible terminal (terminal alias).',
    inputSchema: {
      type: 'object',
      properties: { fileName: { type: 'string', description: 'Terminal name.' } },
      required: [],
    },
  },
];

/**
 * @param {string[]} names - Executor names to expose.
 * @returns {Array<{name: string, description: string, inputSchema: object}>} Filtered defs.
 */
function listToolDefs(names) {
  return TOOL_DEFS.filter((def) => (names ?? []).includes(def.name));
}

module.exports = { TOOL_DEFS, listToolDefs };
