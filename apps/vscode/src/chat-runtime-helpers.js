/**
 * Chat pipeline helpers: tool-looping callModel + orchestrator turn.
 * Pure orchestration glue, vscode injected. No top-level vscode require.
 */
const core = require('../../../packages/core');
const { listToolDefs } = require('./tool-defs');
const { createOrchestrator } = require('../../../packages/orchestration/orchestrator');
/**
 * @param {object} request
 * @param {Record<string, Function>} executors
 * @returns {Array<object>} Model tools filtered to executors + wanted names.
 */
function toolsForRequest(request, executors) {
  const req = /** @type {{tools?: Array<unknown>}} */ (request);
  const names = Object.keys(executors ?? {});
  const wanted =
    Array.isArray(req?.tools) && req.tools.length > 0 && typeof req.tools[0] === 'string'
      ? /** @type {string[]} */ (req.tools)
      : null;
  const filtered = wanted ? names.filter((n) => wanted.includes(n)) : names;
  return core.toModelTools(/** @type {any} */ (listToolDefs(filtered)));
}
/**
 * Wraps router calls with a gated tool loop (max 8 turns).
 * Non-executor tool calls (e.g. review_feedback) return untouched so the
 * orchestrator review parser can consume them.
 * @param {{buildRouter: Function, executors: Record<string, Function>, runTool: Function, gate: {request: Function}, setLastModel: Function}} deps
 * @returns {Function} callModel(role, request).
 */
function createLoopCallModel(deps) {
  /**
   * @param {string} role
   * @param {object} request
   * @returns {Promise<object>} Final model result.
   */
  async function loopCallModel(role, request) {
    const executors = deps.executors ?? {};
    const tools = toolsForRequest(request, executors);
    /** @type {{messages?: Array<object>}} */
    const req = /** @type {any} */ (request);
    /** @type {Array<object>} */
    const messages = [...(req.messages ?? [])];
    /** @type {any} */
    let result = null;
    for (let turn = 0; turn < 8; turn += 1) {
      result = await deps.buildRouter().callModel(role, { ...request, messages, tools });
      deps.setLastModel(result);
      if (!result || result.ok === false) return result;
      const toolCalls = /** @type {Array<object>} */ (result.toolCalls ?? []);
      if (toolCalls.length === 0) return result;
      const single = [toolCalls[0]];
      const hasUnknown = toolCalls.some(
        (tc) => typeof executors[/** @type {any} */ (tc).tool] !== 'function'
      );
      if (hasUnknown) return result;
      /** @type {Array<{tc: object, res: unknown}>} */
      const results = [];
      for (const tc of toolCalls) {
        const gateResult = await deps.gate.request(tc);
        if (!gateResult.ok)
          return { ok: false, error: /** @type {any} */ (gateResult).error ?? 'denied' };
        results.push({ tc, res: await deps.runTool(tc) });
      }
      messages.push({ role: 'assistant', content: result.text ?? '', tool_calls: toolCalls });
      for (const { tc, res } of results) {
        const content = typeof res === 'string' ? res : JSON.stringify(res ?? '');
        messages.push({ role: 'tool', content, tool_call_id: /** @type {any} */ (tc).id ?? '' });
      }
    }
    return result;
  }
  return loopCallModel;
}
/**
 * Runs one orchestrator pipeline turn.
 * @param {{spec: string, mode: string, reviewerEnabled: boolean, callModel: Function, registry: object}} input
 * @returns {Promise<object>} Pipeline outcome.
 */
async function runOrchestratorTurn(input) {
  const orch = createOrchestrator({ callModel: input.callModel, registry: input.registry });
  return orch.runPipeline({
    mode: input.mode,
    spec: input.spec,
    reviewerEnabled: input.reviewerEnabled,
  });
}
/**
 * @param {Array<{role: string, content: string}>} history - User/assistant turns.
 * @param {string} agentId
 * @returns {string} Shaped history as text.
 */
function historyText(history, agentId) {
  const shaped = core.shapeHistory(/** @type {any} */ (history), agentId);
  return shaped
    .map((m) => {
      const rec = /** @type {{role: string, content: string}} */ (/** @type {unknown} */ (m));
      return `### ${rec.role}\n${rec.content}`;
    })
    .join('\n\n');
}
module.exports = { createLoopCallModel, runOrchestratorTurn, historyText, toolsForRequest };
