/**
 * ACP server: JSON-RPC 2.0 over stdio/WS for editor interop.
 * Pure JS; transport is injected (no sockets here). No `vscode` imports.
 */

/**
 * @typedef {{jsonrpc: string, id: number|string|null, method: string, params?: object}} JsonRpcRequest
 */

/**
 * Parses a raw JSON-RPC message.
 * @param {string} raw - Raw wire text.
 * @returns {JsonRpcRequest} Parsed request.
 */
function parseMessage(raw) {
  const parsed = /** @type {JsonRpcRequest} */ (JSON.parse(raw));
  if (parsed?.jsonrpc !== '2.0') throw new Error('invalid JSON-RPC version');
  if (!parsed?.method) throw new Error('invalid JSON-RPC missing method');
  return parsed;
}

/**
 * Builds a JSON-RPC 2.0 response envelope.
 * @param {number|string|null} id - Request id.
 * @param {{result?: object, error?: string}} outcome - Result or error.
 * @returns {{jsonrpc: string, id: number|string|null, result: object|null, error: object|null}} Response.
 */
function respond(id, outcome) {
  if (outcome?.error) {
    return { jsonrpc: '2.0', id, result: null, error: { code: -32000, message: outcome.error } };
  }
  return { jsonrpc: '2.0', id, result: outcome?.result ?? {}, error: null };
}

/**
 * Routes a request method to the injected handler.
 * @param {JsonRpcRequest} request - Parsed request.
 * @param {Function|undefined} onRequest - Optional custom handler.
 * @returns {Promise<object>} Response object.
 */
async function handleRequest(request, onRequest) {
  if (typeof onRequest === 'function') {
    return respond(request.id, await onRequest(request));
  }
  const method = request.method;
  if (method === 'initialize')
    return respond(request.id, { result: { name: 'axiom-acp', v: '1.0' } });
  if (method === 'session') return respond(request.id, { result: { ok: true } });
  if (method === 'task') return respond(request.id, { result: { ok: true } });
  return respond(request.id, { error: `method-not-found:${method}` });
}

/**
 * Creates the ACP server facade.
 * @param {{onRequest?: Function}} [deps] - Server deps (custom handler).
 * @returns {{parseMessage: Function, handleRequest: Function, respond: Function, handleLine: Function}} Server.
 */
function createAcpServer(deps) {
  const onRequest = deps?.onRequest;

  /**
   * Handles one raw line and returns the response payload.
   * @param {string} raw - Raw JSON-RPC line.
   * @returns {Promise<object>} Response object.
   */
  async function handleLine(raw) {
    try {
      const request = parseMessage(raw);
      return handleRequest(request, onRequest);
    } catch (err) {
      return respond(null, {
        error: `parse-failed:${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  return { parseMessage, handleRequest, respond, handleLine };
}

/**
 * Creates a stdio line handler (reads lines, writes responses).
 * @param {{readline?: object, write?: Function, onRequest?: Function}} [deps] - Transport pieces.
 * @returns {{handleLine: Function}} Line handler binding.
 */
function createStdioHandler(deps) {
  /**
   * @param {string} text
   * @returns {void}
   */
  function writeStdout(text) {
    process.stdout.write(text);
  }
  const io = deps?.write ?? writeStdout;
  const server = createAcpServer({ onRequest: deps?.onRequest });
  /**
   * @param {string} line - One input line.
   * @returns {Promise<void>} Write outcome.
   */
  async function handleLine(line) {
    const response = await server.handleLine(line);
    io(`${JSON.stringify(response)}\n`);
  }
  return { handleLine };
}

module.exports = { createAcpServer, parseMessage, handleRequest, respond, createStdioHandler };
