/** Chat turn loop: AgentRuntime + role router + executors + approval. History last-5. `vscode` injected. */
const core = require('../../../packages/core');
const llm = require('../../../packages/llm');
const approvalUi = require('./approval-ui');
const { listToolDefs } = require('./tool-defs');
const { createRoleContract } = require('../../../packages/orchestration/roles');
const { getModeTools } = require('../../../packages/orchestration/modes');
const { createLoopCallModel, runOrchestratorTurn, historyText } = require('./chat-runtime-helpers');
/** Friendly copy for well-known model errors. @param {string} error @returns {string} */
function friendlyError(error) {
  if (error === 'no-api-key') return 'No API key yet — open Axiom Settings and connect a provider.';
  if (error === 'stream-not-wired') return 'Model streaming is not wired up. Check Axiom Settings.';
  return `Could not reach the model (${error}). Check your provider and connection.`;
}
/** Provider baseUrl overrides. @param {Record<string, unknown>} models @returns {Record<string, {baseUrl: string}>} */
function providerOverrides(models) {
  /** @type {Record<string, {baseUrl: string}>} */
  const overrides = {};
  for (const id of ['openrouter', 'llamaCpp', 'ollama']) {
    const raw = models[`${id}BaseUrl`];
    if (typeof raw === 'string' && raw.trim())
      overrides[id] = { baseUrl: raw.trim().replace(/\/+$/, '') };
  }
  return overrides;
}
/**
 * Creates the chat runtime.
 * @param {{vscode?: any, provider?: any, executors?: Record<string, Function>, readApiKey?: Function, readModels?: Function, readSoundsConfig?: Function, callStream?: Function, onTurnStart?: Function, mode?: string, readMode?: Function}} [deps] - Injected deps.
 * @returns {{runChat: Function, clear: Function, history: Array<object>}} Runtime.
 */ function createChatRuntime(deps) {
  const vscode = deps?.vscode;
  const history = /** @type {Array<object>} */ ([]);
  let busy = false;
  let lastModel = /** @type {{ok?: boolean, text?: string, error?: string} | null} */ (null);
  let toolNotes = /** @type {string[]} */ ([]);
  /** Saved provider id for a config key. @param {any} models @param {string} key @param {string} fallback @returns {string} */
  function roleProvider(models, key, fallback) {
    const value = models[key];
    return typeof value === 'string' && value ? value : fallback;
  }
  /** @returns {{callModel: Function}} Fresh router bound to current settings. */
  function buildRouter() {
    const models = deps?.readModels?.() ?? {};
    const doerProvider = roleProvider(models, 'activeProvider', 'openrouter');
    /** @type {Record<string, {provider: string, modelId: string, temperature: number, maxTokens: number|null}>} */
    const roles = {
      thinker: {
        provider: roleProvider(models, 'thinkerProvider', doerProvider),
        modelId: models.thinkerModel ?? 'gpt-4o-mini',
        temperature: createRoleContract('thinker').temperature,
        maxTokens: null,
      },
      doer: {
        provider: doerProvider,
        modelId: models.doerModel ?? 'gpt-4o-mini',
        temperature: createRoleContract('doer').temperature,
        maxTokens: null,
      },
    };
    if (models.reviewerEnabled !== false) {
      roles.reviewer = {
        provider: roleProvider(models, 'reviewerProvider', doerProvider),
        modelId: models.reviewerModel ?? 'gpt-4o-mini',
        temperature: createRoleContract('reviewer').temperature,
        maxTokens: null,
      };
    }
    const callStream =
      deps?.callStream ??
      llm.createCallStream({ fetch: globalThis.fetch, getApiKey: deps?.readApiKey });
    return llm.createRoleRouter(
      { roles, providers: llm.createProviders(providerOverrides(models)) },
      { callStream }
    );
  }
  /** @param {string} role @param {object} request @returns {Promise<object>} Model result. */
  async function callModel(role, request) {
    const executors = deps?.executors ?? {};
    const req = /** @type {{tools?: Array<unknown>}} */ (request);
    const wanted =
      Array.isArray(req?.tools) && req.tools.length > 0 && typeof req.tools[0] === 'string'
        ? /** @type {string[]} */ (req.tools)
        : null;
    const defs = wanted
      ? listToolDefs(Object.keys(executors).filter((n) => wanted.includes(n)))
      : listToolDefs(Object.keys(executors));
    const tools = core.toModelTools(/** @type {any} */ (defs));
    const result = /** @type {{ok?: boolean, text?: string, error?: string}} */ (
      await buildRouter().callModel(role, { ...request, tools })
    );
    lastModel = result;
    return result;
  }
  /** @returns {string} Active mode. */
  function readMode() {
    const value = deps?.mode ?? deps?.readMode?.();
    return typeof value === 'string' && value ? value : 'code';
  }
  /** @returns {{run: Function}} Fresh agent runtime for one turn. */
  function buildRuntime() {
    const soundsConfig = deps?.readSoundsConfig?.() ?? {};
    const gate = core.createApprovalGate({ soundsConfig, resolve: buildResolve() });
    const mode = readMode();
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
    const tools = toolDefsNames().filter((n) => allowed.includes(n));
    return core.createAgentRuntime({
      config: {
        id: 'agent-1',
        role,
        systemPrompt: contract.systemPrompt,
        temperature: contract.temperature,
        tools,
        budget: {},
      },
      registry: core.createRegistry(),
      modelRouter: { callModel },
      toolExecutor: { run: runTool },
      approvalGate: gate,
      contextManager: { shape: () => core.shapeHistory(/** @type {any} */ (history), 'agent-1') },
      soundsConfig,
    });
  }
  /** @returns {string[]} Executor tool names. */
  function toolDefsNames() {
    return listToolDefs(Object.keys(deps?.executors ?? {})).map((def) => def.name);
  }
  /** @returns {Function} Approval resolve mapping quick-pick to gate result. */
  function buildResolve() {
    /** @param {object} toolCall @returns {Promise<object>} Gate result. */
    async function resolve(toolCall) {
      const request = /** @type {{tool: string}} */ (toolCall);
      const choice = await approvalUi.showApprovalDialog(vscode, request);
      if (choice === 'allow') return { ok: true, tool: request.tool };
      return { ok: false, error: `denied:${request.tool}`, tool: request.tool };
    }
    return resolve;
  }
  /** @param {object} toolCall @returns {Promise<object>} Tool result. */
  async function runTool(toolCall) {
    const call = /** @type {{tool: string, input?: object}} */ (toolCall);
    const fn = deps?.executors?.[call.tool];
    toolNotes.push(call.tool);
    if (typeof fn !== 'function') return { ok: false, error: `unknown-tool:${call.tool}` };
    return fn(call.input ?? {});
  }
  /** @param {object} message @returns {Promise<boolean>} Delivered. */
  async function post(message) {
    return deps?.provider?.postMessage(message).catch(() => false);
  }
  /** Runs one user turn through the model and posts the reply. @param {string} text @returns {Promise<{ok: boolean, error?: string, text?: string}>} */
  async function runChat(text) {
    if (!text?.trim()) return { ok: false, error: 'empty-message' };
    if (busy) return { ok: false, error: 'busy' };
    busy = true;
    lastModel = null;
    toolNotes = [];
    try {
      return await runTurn(text);
    } finally {
      busy = false;
    }
  }
  /** @param {string} text @returns {Promise<{ok: boolean, error?: string, text?: string}>} */
  async function runTurn(text) {
    if (typeof deps?.onTurnStart === 'function') await deps.onTurnStart().catch(() => null);
    history.push({ role: 'user', content: text });
    await post({ type: 'status', text: 'Thinking…' });
    const mode = readMode();
    if (mode === 'code' || mode === 'debug') return runPipelineTurn(text, mode);
    const out = await buildRuntime().run({ input: {} });
    return settle(out);
  }
  /** @param {string} text @param {string} mode @returns {Promise<{ok: boolean, error?: string, text?: string}>} */
  async function runPipelineTurn(text, mode) {
    const soundsConfig = deps?.readSoundsConfig?.() ?? {};
    const gate = core.createApprovalGate({ soundsConfig, resolve: buildResolve() });
    const loopCallModel = createLoopCallModel({
      buildRouter,
      executors: deps?.executors ?? {},
      runTool,
      gate,
      setLastModel: (/** @type {any} */ r) => {
        lastModel = r;
      },
    });
    const models = deps?.readModels?.() ?? {};
    const reviewerEnabled = models.reviewerEnabled !== false;
    const prior = historyText(/** @type {any} */ (history.slice(0, -1)), 'agent-1');
    const spec = prior ? `Context:\n${prior}\nTask:\n${text}` : text;
    try {
      /** @type {{result: string, status: string}} */
      const pipeline = /** @type {any} */ (
        await runOrchestratorTurn({
          spec,
          mode,
          reviewerEnabled,
          callModel: loopCallModel,
          registry: core.createRegistry(),
        })
      );
      lastModel = pipeline.result
        ? { ok: true, text: pipeline.result }
        : { ok: false, error: pipeline.status };
      return await settle({ ok: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'interrupted';
      if (!lastModel || lastModel.ok !== false) lastModel = { ok: false, error: msg };
      return await settle({ ok: false, error: msg });
    }
  }
  /** @param {{ok?: boolean, error?: string} | undefined} out @returns {Promise<{ok: boolean, error?: string, text?: string}>} */
  async function settle(out) {
    const failed = out?.ok === false || (lastModel && lastModel.ok === false);
    if (failed) {
      const error = lastModel?.error ?? out?.error ?? 'interrupted';
      await post({ text: friendlyError(String(error)), role: 'error' });
      await post({ type: 'status', text: '' });
      return { ok: false, error: String(error) };
    }
    return await finishTurn();
  }
  /** @returns {Promise<{ok: boolean, text?: string}>} */
  async function finishTurn() {
    const text =
      typeof lastModel?.text === 'string' && lastModel.text ? lastModel.text : '(no reply)';
    history.push({ role: 'assistant', content: text });
    if (toolNotes.length > 0)
      await post({ text: `Tools executed: ${toolNotes.join(', ')}`, role: 'system' });
    await post({ text, role: 'assistant' });
    await post({ type: 'status', text: '' });
    return { ok: true, text };
  }
  /** Clears conversation history and the webview. @returns {Promise<boolean>} Delivered. */
  async function clear() {
    history.length = 0;
    return post({ type: 'clear' });
  }
  return { runChat, clear, history };
}
module.exports = { createChatRuntime, friendlyError };
