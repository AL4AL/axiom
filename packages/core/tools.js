/**
 * Tool interface (Discussion #5): single execute signature.
 * Tools are pure execute(input, context) => Promise<{ok, ...}>.
 * Errors as values for controls flow; exceptions only for bugs.
 * Truncation caps live here so shape() sends small, execute saves small.
 */

/**
 * @typedef {{ok: boolean, error?: string, result?: unknown, truncated?: boolean}} ToolResult
 * @typedef {{name: string, description: string, inputSchema: object, execute: Function}} ToolDef
 */

/**
 * @param {string} text
 * @param {number} maxChars
 * @returns {string}
 */
function truncateText(text, maxChars) {
  if (typeof text !== 'string') return text;
  if (maxChars <= 0 || text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}\n...[truncated, full output in log]`;
}

/**
 * @param {string} text
 * @param {number} headChars
 * @param {number} tailChars
 * @returns {string}
 */
function truncateHeadTail(text, headChars, tailChars) {
  if (typeof text !== 'string' || text.length <= headChars + tailChars) return text;
  return `${text.slice(0, headChars)}\n...[truncated]\n${text.slice(-tailChars)}`;
}

/**
 * @param {ToolDef[]} tools
 * @param {string} name
 * @returns {ToolDef|null}
 */
function findTool(tools, name) {
  return (tools ?? []).find((tool) => tool.name === name) ?? null;
}

/**
 * @param {ToolDef[]} tools
 * @param {string} name
 * @returns {boolean}
 */
function hasTool(tools, name) {
  return findTool(tools, name) !== null;
}

/**
 * @param {ToolDef[]} tools
 * @returns {Array<{name: string, description: string, inputSchema: object}>}
 */
function toModelTools(tools) {
  return (tools ?? []).map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
  }));
}

/**
 * Fingerprints name+args for loop detection (3x same => park).
 * @param {string} name
 * @param {object} args
 * @returns {string}
 */
function fingerprint(name, args) {
  return `${name}:${JSON.stringify(args ?? {})}`;
}

module.exports = { findTool, fingerprint, hasTool, toModelTools, truncateHeadTail, truncateText };
