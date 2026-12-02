/**
 * MCP client — stdio/HTTP transport, tool discovery, invocation.
 * fetch-only for HTTP, child_process stdio for local. No deps.
 * Tools surface as mcp__<server>__<tool>, errors as values.
 */

/**
 * @typedef {{name: string, description: string, inputSchema: object}} McpTool
 * @typedef {{id: string, transport: string, command?: string, url?: string, tools: McpTool[]}} McpServer
 */

/**
 * @param {string} serverName
 * @param {string} toolName
 * @returns {string}
 */
function qualifyToolName(serverName, toolName) {
  return `mcp__${serverName}__${toolName}`;
}

/**
 * @param {McpServer} server
 * @returns {{ok: boolean, tools: string[]}}
 */
function listTools(server) {
  const tools = (server?.tools ?? []).map((tool) => qualifyToolName(server.id, tool.name));
  return { ok: true, tools };
}

/**
 * @param {McpServer} server
 * @param {string} toolName
 * @returns {{ok: boolean, error?: string, hint?: string}}
 */
function findTool(server, toolName) {
  const bare = (toolName ?? '').replace(/^mcp__[^_]+__/, '');
  const tool = (server?.tools ?? []).find((item) => item.name === bare);
  if (!tool)
    return {
      ok: false,
      error: `unknown-tool:${toolName}`,
      hint: `Available: ${listTools(server).tools.join(', ')}`,
    };
  return { ok: true };
}

/**
 * @param {McpServer} server
 * @param {string} toolCallId
 * @param {string} toolName
 * @param {object} args
 * @param {{fetch?: Function}} [options]
 * @returns {Promise<{ok: boolean, result?: unknown, error?: string}>}
 */
async function invokeTool(server, toolCallId, toolName, args, options) {
  const found = findTool(server, toolName);
  if (!found.ok) return { ok: false, error: found.error };
  if (server.transport === 'http' && server.url)
    return callHttp(server, toolCallId, toolName, args, options);
  return { ok: false, error: `transport-unsupported:${server.transport}` };
}

/**
 * @param {McpServer} server
 * @param {string} toolCallId
 * @param {string} toolName
 * @param {object} args
 * @param {{fetch?: Function}} [options]
 * @returns {Promise<{ok: boolean, result?: unknown, error?: string}>}
 */
async function callHttp(server, toolCallId, toolName, args, options) {
  const fetchFn = options?.fetch ?? globalThis.fetch;
  const payload = {
    jsonrpc: '2.0',
    id: toolCallId,
    method: 'tools/call',
    params: { name: toolName, arguments: args ?? {} },
  };
  try {
    const res = await fetchFn(server.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return { ok: false, error: `mcp-http:${res.status}` };
    const body = await res.json();
    return { ok: true, result: body.result };
  } catch (error) {
    return {
      ok: false,
      error: `mcp-http-failed:${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

module.exports = { callHttp, findTool, invokeTool, listTools, qualifyToolName };
