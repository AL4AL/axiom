/**
 * Chat turn loop: wires the real AgentRuntime + role router + VS Code
 * executors + approval dialog + provider for chat messages. History is
 * kept in memory and shaped (last-5 verbatim) per context manager.
 * `vscode` is injected; no top-level require so tests can mock it.
 */

const core = require('../../../packages/core');
const llm = require('../../../packages/llm');
const approvalUi = require('./approval-ui');
const { listToolDefs } = require('./tool-defs');

/** Friendly copy for well-known model errors. */
function friendlyError(/** @type {string} */ error) {
  if (error === 'no-api-key') return 'No API key yet — open Axiom Settings and connect a provider.';
  if (error === 'stream-not-wired') return 'Model streaming is not wired up. Check Axiom Settings.';
  return `Could not reach the model (${error}). Check your provider and connection.`;
}

/**
 * Provider baseUrl overrides from saved config (saved values only).
 * @param {Record<string, unknown>} models - Saved providers config.
 * @returns {Record<string, {baseUrl: string}>} Provider overrides.
 */
function providerOverrides(models) {
  /** @type {Record<string, {baseUrl: string}>} */
  const overrides = {};
  for (const id of ['openrouter', 'llamaCpp', 'ollama']) {
    const raw = models[`${id}BaseUrl`];
    if (typeof raw === 'string' && raw.trim()) {
      overrides[id] = { baseUrl: raw.trim().replace(/\/+$/, '') };
    }
  }
  return overrides;
}

/**
 * Creates the chat runtime.
 * @param {{vscode?: any, provider?: any, executors?: Record<string, Function>, readApiKey?: Function, readModels?: Function, readSoundsConfig?: Function, callStream?: Function, onTurnStart?: Function}} [deps] - Injected deps.
 * @returns {{runChat: Function, clear: Function, history: Array<object>}} Runtime.
 */
function createChatRuntime(deps) {
  const vscode = deps?.vscode;
  /** @type {Array<object>} */
  const history = [];
  let busy = false;
  /** @type {{ok?: boolean, text?: string, error?: string} | null} */
  let lastModel = null;
  /** @type {string[]} */
  let toolNotes = [];

  /** Saved provider id for a config key (fallback for per-role providers). */
  function roleProvider(
    /** @type {Record<string, unknown>} */ models,
    /** @type {string} */ key,
    /** @type {string} */ fallback
  ) {
    const value = models[key];
    return typeof value === 'string' && value ? value : fallback;
  }

  /**
   * @returns {{callModel: Function}} Fresh router bound to current settings.
   */
  function buildRouter() {
    const models = deps?.readModels?.() ?? {};
    const doerProvider = roleProvider(models, 'activeProvider', 'openrouter');
    /** @type {Record<string, {provider: string, modelId: string, temperature: number, maxTokens: number|null}>} */
    const roles = {
      thinker: {
        provider: roleProvider(models, 'thinkerProvider', doerProvider),
        modelId: models.thinkerModel ?? 'gpt-4o-mini',
        temperature: 0.2,
        maxTokens: null,
      },
      doer: {
        provider: doerProvider,
        modelId: models.doerModel ?? 'gpt-4o-mini',
        temperature: 0.4,
        maxTokens: null,
      },
    };
    if (models.reviewerEnabled !== false) {
      roles.reviewer = {
        provider: roleProvider(models, 'reviewerProvider', doerProvider),
        modelId: models.reviewerModel ?? 'gpt-4o-mini',
        temperature: 0.2,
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

  /**
   * @param {string} role
   * @param {object} request
   * @returns {Promise<object>} Model result.
   */
  async function callModel(role, request) {
    const executors = deps?.executors ?? {};
    const tools = core.toModelTools(/** @type {any} */ (listToolDefs(Object.keys(executors))));
    const result = /** @type {{ok?: boolean, text?: string, error?: string}} */ (
      await buildRouter().callModel(role, { ...request, tools })
    );
    lastModel = result;
    return result;
  }

  /**
   * @returns {{run: Function}} Fresh agent runtime for one turn.
   */
  function buildRuntime() {
    const soundsConfig = deps?.readSoundsConfig?.() ?? {};
    const gate = core.createApprovalGate({ soundsConfig, resolve: buildResolve() });
    return core.createAgentRuntime({
      config: { id: 'agent-1', role: 'doer', tools: toolDefsNames(), budget: {} },
      registry: core.createRegistry(),
      modelRouter: { callModel },
      toolExecutor: { run: runTool },
      approvalGate: gate,
      contextManager: { shape: () => core.shapeHistory(/** @type {any} */ (history), 'agent-1') },
      soundsConfig,
    });
  }

  /**
   * @returns {string[]} Executor tool names.
   */
  function toolDefsNames() {
    return listToolDefs(Object.keys(deps?.executors ?? {})).map((def) => def.name);
  }

  /**
   * @returns {Function} Approval resolve mapping quick-pick to gate result.
   */
  function buildResolve() {
    /**
     * @param {object} toolCall
     * @returns {Promise<object>} Gate result.
     */
    async function resolve(toolCall) {
      const request = /** @type {{tool: string, input?: object}} */ (toolCall);
      const choice = await approvalUi.showApprovalDialog(vscode, request);
      if (choice === 'allow') return { ok: true, tool: request.tool };
      return { ok: false, error: `denied:${request.tool}`, tool: request.tool };
    }
    return resolve;
  }

  /**
   * @param {object} toolCall
   * @returns {Promise<object>} Tool result.
   */
  async function runTool(toolCall) {
    const call = /** @type {{tool: string, input?: object}} */ (toolCall);
    const fn = deps?.executors?.[call.tool];
    toolNotes.push(call.tool);
    if (typeof fn !== 'function') return { ok: false, error: `unknown-tool:${call.tool}` };
    return fn(call.input ?? {});
  }

  /**
   * @param {object} message
   * @returns {Promise<boolean>} Delivered.
   */
  async function post(message) {
    return deps?.provider?.postMessage(message).catch(() => false);
  }

  /**
   * Runs one user turn through the model and posts the reply.
   * @param {string} text - User message.
   * @returns {Promise<{ok: boolean, error?: string, text?: string}>} Turn outcome.
   */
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

  /**
   * @param {string} text
   * @returns {Promise<{ok: boolean, error?: string, text?: string}>}
   */
  async function runTurn(text) {
    if (typeof deps?.onTurnStart === 'function') await deps.onTurnStart().catch(() => null);
    history.push({ role: 'user', content: text });
    await post({ type: 'status', text: 'Thinking…' });
    const out = await buildRuntime().run({ input: {} });
    return settle(out);
  }

  /**
   * @param {{ok?: boolean, error?: string} | undefined} out - Runtime outcome.
   * @returns {Promise<{ok: boolean, error?: string, text?: string}>}
   */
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

  /**
   * @returns {Promise<{ok: boolean, text?: string}>}
   */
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

  /**
   * Clears conversation history and the webview.
   * @returns {Promise<boolean>} Delivered.
   */
  async function clear() {
    history.length = 0;
    return post({ type: 'clear' });
  }

  return { runChat, clear, history };
}

module.exports = { createChatRuntime, friendlyError };
