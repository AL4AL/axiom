/** Chat turn loop: AgentRuntime + role router + executors + approval. History last-5. */
const core = require('../../../packages/core');
const approvalUi = require('./approval-ui');
const {
  createLoopCallModel,
  runOrchestratorTurn,
  historyText,
  friendlyError,
  formatSuggestion,
  createRouter,
  createAgentRuntimeBuilder,
} = require('./chat-runtime-helpers');
/** @param {{vscode?: any, provider?: any, executors?: Record<string, Function>, readApiKey?: Function, readModels?: Function, readSoundsConfig?: Function, readDefaultAction?: Function, callStream?: Function, onTurnStart?: Function, mode?: string, readMode?: Function}} [deps] @returns {{runChat: Function, clear: Function, history: Array<object>, stop: Function, cancel: Function, retry: Function, undo: Function, revert: Function}} */
function createChatRuntime(deps) {
  const vscode = deps?.vscode;
  const history = /** @type {Array<object>} */ ([]);
  /** @type {Array<{text: string, resolve: Function}>} */
  const queue = [];
  let running = false;
  let cancelled = false;
  let lastText = '';
  let lastModel = /** @type {{ok?: boolean, text?: string, error?: string} | null} */ (null);
  const toolNotes = /** @type {string[]} */ ([]);
  const fileNotes = /** @type {string[]} */ ([]);
  const router = createRouter({
    deps,
    setLastModel: (/** @type {any} */ r) => {
      lastModel = r;
    },
  });
  const { buildRouter, callModel } = router;
  /** @returns {string} */
  function readMode() {
    const value = deps?.mode ?? deps?.readMode?.();
    return typeof value === 'string' && value ? value : 'code';
  }
  /** @returns {Function} */
  function buildResolve() {
    /** @param {object} toolCall @returns {Promise<object>} */
    async function resolve(toolCall) {
      const request = /** @type {{tool: string, input?: object}} */ (toolCall);
      const models = deps?.readModels?.() ?? {};
      const raw =
        typeof deps?.readDefaultAction === 'function'
          ? deps.readDefaultAction()
          : (models.defaultAction ?? 'ask');
      const action = raw === 'auto' ? 'auto' : raw === 'deny' ? 'deny' : 'ask';
      await post({
        type: 'approval-card',
        text: approvalUi.buildApprovalMessage(request),
        tool: request.tool,
      });
      if (action === 'auto') return { ok: true, tool: request.tool };
      if (action === 'deny')
        return { ok: false, error: `denied:${request.tool}`, tool: request.tool };
      const choice = await approvalUi.showApprovalDialog(vscode, request);
      return choice === 'allow'
        ? { ok: true, tool: request.tool }
        : { ok: false, error: `denied:${request.tool}`, tool: request.tool };
    }
    return resolve;
  }
  /** @param {object} toolCall @returns {Promise<object|string>} */
  async function runTool(toolCall) {
    const call = /** @type {{tool: string, input?: object}} */ (toolCall);
    const fn = deps?.executors?.[call.tool];
    toolNotes.push(call.tool);
    const input = /** @type {any} */ (call.input ?? {});
    if (typeof fn !== 'function') return { ok: false, error: `unknown-tool:${call.tool}` };
    try {
      const out = await fn(call.input ?? {});
      if (typeof input?.path === 'string' && input.path) fileNotes.push(`${input.path}:1`);
      return out;
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'tool failed';
      return `Error: ${msg} (tool ${call.tool})`;
    }
  }
  const buildRuntime = createAgentRuntimeBuilder({
    deps,
    history,
    callModel,
    runTool,
    buildResolve,
  });
  /** @param {object} message @returns {Promise<boolean>} */
  async function post(message) {
    return deps?.provider?.postMessage(message).catch(() => false);
  }
  /** @param {string} text @returns {Promise<{ok: boolean, error?: string, text?: string}>} */
  async function runChat(text) {
    if (!text?.trim()) return { ok: false, error: 'empty-message' };
    lastText = text;
    if (running) {
      await post({ type: 'status', text: 'Queued…' });
      return new Promise((resolve) => {
        queue.push({ text, resolve });
      });
    }
    running = true;
    toolNotes.length = 0;
    fileNotes.length = 0;
    try {
      return await runTurn(text);
    } finally {
      running = false;
      const next = queue.shift();
      if (next) next.resolve(runChat(next.text));
    }
  }
  /** @param {string} text @returns {Promise<{ok: boolean, error?: string, text?: string}>} */
  async function runTurn(text) {
    if (cancelled) {
      cancelled = false;
      return { ok: false, error: 'stopped' };
    }
    if (typeof deps?.onTurnStart === 'function') await deps.onTurnStart().catch(() => null);
    history.push({ role: 'user', content: text });
    await post({ type: 'status', text: 'Thinking…' });
    const mode = readMode();
    if (mode === 'code' || mode === 'debug') return runPipelineTurn(text, mode);
    return settle(await buildRuntime().run({ input: {} }));
  }
  /** @param {string} text @param {string} mode @returns {Promise<{ok: boolean, error?: string, text?: string}>} */
  async function runPipelineTurn(text, mode) {
    const gate = core.createApprovalGate({
      soundsConfig: deps?.readSoundsConfig?.() ?? {},
      resolve: buildResolve(),
    });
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
    const prior = historyText(/** @type {any} */ (history.slice(0, -1)), 'agent-1');
    const spec = prior ? `Context:\n${prior}\nTask:\n${text}` : text;
    try {
      const pipeline = /** @type {any} */ (
        await runOrchestratorTurn({
          spec,
          mode,
          reviewerEnabled: models.reviewerEnabled !== false,
          callModel: loopCallModel,
          registry: core.createRegistry(),
        })
      );
      if (cancelled) {
        cancelled = false;
        return { ok: false, error: 'stopped' };
      }
      const suggestion = formatSuggestion(pipeline.review ?? '');
      if (suggestion)
        await post({
          text: `Suggestion: ${suggestion.replace(/^Suggestion:\s*/, '')}`,
          role: 'system',
        });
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
    if (fileNotes.length > 0)
      await post({ text: `Changed: ${fileNotes.join(', ')} (file:line)`, role: 'system' });
    await post({ text, role: 'assistant' });
    await post({ type: 'status', text: '' });
    return { ok: true, text };
  }
  /** @returns {Promise<boolean>} */
  async function clear() {
    history.length = 0;
    return post({ type: 'clear' });
  }
  /** @returns {{ok: boolean}} */
  function stop() {
    cancelled = true;
    queue.length = 0;
    void post({ type: 'status', text: 'Stopped' }).catch(() => false);
    return { ok: true };
  }
  /** @returns {{ok: boolean}} */
  function cancel() {
    return stop();
  }
  /** @returns {Promise<{ok: boolean, error?: string, text?: string}>} */
  async function retry() {
    if (!lastText) return { ok: false, error: 'nothing-to-retry' };
    return runChat(lastText);
  }
  /** @returns {Promise<{ok: boolean, error?: string}>} */
  async function undo() {
    if (history.length === 0) return { ok: false, error: 'nothing-to-undo' };
    const last = /** @type {any} */ (history[history.length - 1]);
    if (last?.role === 'assistant') history.pop();
    const prev = /** @type {any} */ (history[history.length - 1]);
    if (prev?.role === 'user') history.pop();
    await post({ type: 'status', text: 'Reverted last turn' });
    return { ok: true };
  }
  /** @returns {Promise<{ok: boolean, error?: string}>} */
  async function revert() {
    return undo();
  }
  return { runChat, clear, history, stop, cancel, retry, undo, revert };
}
module.exports = { createChatRuntime, friendlyError, formatSuggestion };
