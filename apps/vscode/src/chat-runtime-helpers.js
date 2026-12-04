/** Chat pipeline helpers: tool-looping callModel + orchestrator turn. No top-level vscode require. */
const core = require('../../../packages/core');
const llm = require('../../../packages/llm');
const { listToolDefs } = require('./tool-defs');
const { createOrchestrator } = require('../../../packages/orchestration/orchestrator');
const { createRoleContract } = require('../../../packages/orchestration/roles');
const { getModeTools, thinkingEffort } = require('../../../packages/orchestration/modes');
/** @param {any} models @param {string} key @param {string} fallback @returns {string} */
function roleProvider(models, key, fallback) {
  const value = models[key];
  return typeof value === 'string' && value ? value : fallback;
}
/** @param {{deps: any, setLastModel: Function}} deps @returns {{buildRouter: Function, callModel: Function}} */
function createRouter(deps) {
  const d = deps.deps ?? deps;
  function buildRouter() {
    const models = d?.readModels?.() ?? {};
    const dp = roleProvider(models, 'activeProvider', 'openrouter');
    /** @param {string} pk @param {string} mk @param {string} role @returns {{provider: string, modelId: string, temperature: number, maxTokens: null}} */
    const mk = (pk, mk, role) => ({
      provider: roleProvider(models, pk, dp),
      modelId: String(models[mk] ?? 'gpt-4o-mini'),
      temperature: createRoleContract(role).temperature,
      maxTokens: null,
    });
    /** @type {Record<string, {provider: string, modelId: string, temperature: number, maxTokens: number|null, effort?: string}>} */
    const roles = {
      thinker: mk('thinkerProvider', 'thinkerModel', 'thinker'),
      doer: mk('activeProvider', 'doerModel', 'doer'),
    };
    if (models.reviewerEnabled !== false)
      roles.reviewer = mk('reviewerProvider', 'reviewerModel', 'reviewer');
    roles.thinker.effort = thinkingEffort(/** @type {string} */ (models.thinkingLevel));
    const callStream =
      d?.callStream ?? llm.createCallStream({ fetch: globalThis.fetch, getApiKey: d?.readApiKey });
    return llm.createRoleRouter(
      { roles, providers: llm.createProviders(providerOverrides(models)) },
      { callStream }
    );
  }
  /** @param {string} role @param {object} request @returns {Promise<object>} */
  async function callModel(role, request) {
    const executors = d?.executors ?? {};
    const req = /** @type {{tools?: Array<unknown>}} */ (request);
    const wanted =
      Array.isArray(req?.tools) && req.tools.length > 0 && typeof req.tools[0] === 'string'
        ? /** @type {string[]} */ (req.tools)
        : null;
    const defs = wanted
      ? listToolDefs(Object.keys(executors).filter((n) => wanted.includes(n)))
      : listToolDefs(Object.keys(executors));
    const result = /** @type {{ok?: boolean, text?: string, error?: string}} */ (
      await buildRouter().callModel(role, {
        ...request,
        tools: core.toModelTools(/** @type {any} */ (defs)),
      })
    );
    deps.setLastModel(result);
    return result;
  }
  return { buildRouter, callModel };
}
/** @param {{deps: any, history: Array<object>, callModel: Function, runTool: Function, buildResolve: Function}} ctx @returns {Function} */
function createAgentRuntimeBuilder(ctx) {
  return function buildRuntime() {
    const deps = ctx.deps;
    const soundsConfig = deps?.readSoundsConfig?.() ?? {};
    const gate = core.createApprovalGate({ soundsConfig, resolve: ctx.buildResolve() });
    const modeValue = deps?.mode ?? deps?.readMode?.();
    const mode = typeof modeValue === 'string' && modeValue ? modeValue : 'code';
    const role = mode === 'plan' || mode === 'ask' ? 'thinker' : 'doer';
    const contract = createRoleContract(role);
    /** @type {string[]} */
    let allowed = contract.tools;
    try {
      const modeTools = getModeTools(mode, role);
      if (Array.isArray(modeTools) && modeTools.length > 0) allowed = modeTools;
    } catch {
      void 0;
    }
    const tools = listToolDefs(Object.keys(deps?.executors ?? {}))
      .map((/** @type {any} */ x) => x.name)
      .filter((/** @type {string} */ n) => allowed.includes(n));
    const config = {
      id: 'agent-1',
      role,
      systemPrompt: contract.systemPrompt,
      temperature: contract.temperature,
      tools,
      budget: {},
    };
    return core.createAgentRuntime({
      config,
      registry: core.createRegistry(),
      modelRouter: { callModel: ctx.callModel },
      toolExecutor: { run: ctx.runTool },
      approvalGate: gate,
      contextManager: {
        shape: () => core.shapeHistory(/** @type {any} */ (ctx.history), 'agent-1'),
      },
      soundsConfig,
    });
  };
}
/** @param {unknown} error @returns {string} */
function friendlyError(error) {
  if (error === 'no-api-key') return 'No API key yet — open Axiom Settings and connect a provider.';
  if (error === 'stream-not-wired') return 'Model streaming is not wired up. Check Axiom Settings.';
  const raw =
    typeof error === 'string'
      ? error
      : String(/** @type {any} */ (error)?.message ?? error ?? 'unknown error');
  const clean = raw.replace(/\[object[^\]]*\]/g, 'error details').slice(0, 400);
  return /\[object/.test(clean)
    ? 'Could not reach the model. Check your provider. View logs.'
    : `Could not reach the model (${clean}). Check your provider. View logs.`;
}
/** @param {Record<string, unknown>} models @returns {Record<string, {baseUrl: string}>} */
function providerOverrides(models) {
  const overrides = /** @type {Record<string, {baseUrl: string}>} */ ({});
  for (const id of ['openrouter', 'llamaCpp', 'ollama']) {
    const raw = models[`${id}BaseUrl`];
    if (typeof raw === 'string' && raw.trim())
      overrides[id] = { baseUrl: raw.trim().replace(/\/+$/, '') };
  }
  return overrides;
}
/** @param {unknown} reviewText @returns {string} */
function formatSuggestion(reviewText) {
  const text = typeof reviewText === 'string' ? reviewText : '';
  if (!text.trim()) return '';
  try {
    const parsed = JSON.parse(text);
    const items = Array.isArray(parsed?.unacceptedItems) ? parsed.unacceptedItems : [];
    const parts = items
      .map((/** @type {any} */ i) => String(i?.suggestion ?? i?.issue ?? '').trim())
      .filter(Boolean);
    if (parts.length > 0) return `Suggestion: ${parts.join('; ')}`;
    if (parsed?.verdict === 'done') return '';
  } catch {
    void 0;
  }
  return /suggestion/i.test(text) ? `Suggestion: ${text.slice(0, 300)}` : '';
}
/** @param {object} request @param {Record<string, Function>} executors @returns {Array<object>} */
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
/** @param {{buildRouter: Function, executors: Record<string, Function>, runTool: Function, gate: {request: Function}, setLastModel: Function}} deps @returns {Function} */
function createLoopCallModel(deps) {
  /** @param {string} role @param {object} request @returns {Promise<object>} */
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
      const hasUnknown = single.some(
        (tc) => typeof executors[/** @type {any} */ (tc).tool] !== 'function'
      );
      if (hasUnknown) return result;
      /** @type {Array<{tc: object, res: unknown}>} */
      const results = [];
      for (const tc of single) {
        const gateResult = await deps.gate.request(tc);
        if (!gateResult.ok)
          return { ok: false, error: /** @type {any} */ (gateResult).error ?? 'denied' };
        try {
          results.push({ tc, res: await deps.runTool(tc) });
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'tool failed';
          const name = /** @type {any} */ (tc).tool ?? 'tool';
          results.push({ tc, res: `Error: ${msg} (tool ${name})` });
        }
      }
      /** @type {Array<{id: string, type: string, function: {name: string, arguments: string}}>} */
      const openAiCalls = single.map((tc, i) => {
        const rec = /** @type {{id?: string, tool?: string, input?: object}} */ (
          /** @type {unknown} */ (tc)
        );
        return {
          id: rec.id ?? `call_${turn}-${i}`,
          type: 'function',
          function: { name: rec.tool ?? 'unknown', arguments: JSON.stringify(rec.input ?? {}) },
        };
      });
      messages.push({ role: 'assistant', content: result.text ?? '', tool_calls: openAiCalls });
      for (const { tc, res } of results) {
        const content = typeof res === 'string' ? res : JSON.stringify(res ?? '');
        const callId =
          /** @type {{id?: string}} */ (/** @type {unknown} */ (tc)).id ?? `call_${turn}`;
        messages.push({ role: 'tool', content, tool_call_id: callId });
      }
    }
    return result;
  }
  return loopCallModel;
}
/** @param {{spec: string, mode: string, reviewerEnabled: boolean, callModel: Function, registry: object}} input @returns {Promise<object>} */
async function runOrchestratorTurn(input) {
  const orch = createOrchestrator({ callModel: input.callModel, registry: input.registry });
  return orch.runPipeline({
    mode: input.mode,
    spec: input.spec,
    reviewerEnabled: input.reviewerEnabled,
  });
}
/** @param {Array<{role: string, content: string}>} history @param {string} agentId @returns {string} */
function historyText(history, agentId) {
  const shaped = core.shapeHistory(/** @type {any} */ (history), agentId);
  return shaped
    .map((m) => {
      const rec = /** @type {{role: string, content: string}} */ (/** @type {unknown} */ (m));
      return `### ${rec.role}\n${rec.content}`;
    })
    .join('\n\n');
}
module.exports = {
  createLoopCallModel,
  runOrchestratorTurn,
  historyText,
  toolsForRequest,
  friendlyError,
  providerOverrides,
  formatSuggestion,
  createRouter,
  createAgentRuntimeBuilder,
};
