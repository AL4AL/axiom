/**
 * Orchestrator: thinker -> doer -> reviewer pipeline with debug loop.
 * Pure JS (no `vscode`); model + spawning are injected for testability.
 */

/**
 * @typedef {{runPipeline: Function, MaxDebugAttempts: number}} Orchestrator
 */

const MaxDebugAttempts = 3;

/**
 * Emits a phase event through the callback when present.
 * @param {Function|undefined} emit - Event callback or undefined.
 * @param {string} phase - Phase name.
 * @param {object} data - Phase payload.
 * @returns {void}
 */
function emitPhase(emit, phase, data) {
  if (typeof emit !== 'function') return;
  emit({ phase, ...data });
}

/**
 * Calls the model for a role with a prompt.
 * @param {Function} callModel - Injected model caller (role, request) => Promise.
 * @param {string} role - Role name.
 * @param {string} prompt - User prompt text.
 * @returns {Promise<{text: string}>} Model reply text.
 */
async function askRole(callModel, role, prompt) {
  const out = await callModel(role, { messages: [{ role: 'user', content: prompt }] });
  const text = typeof out === 'string' ? out : JSON.stringify(out);
  return { text };
}

/**
 * Checks whether reviewer output requests fixes.
 * @param {string} reviewText - Reviewer reply text.
 * @returns {boolean} True when fixes are requested.
 */
function reviewNeedsFixes(reviewText) {
  const lower = reviewText.toLowerCase();
  return lower.includes('unaccepted') || lower.includes('fix required') || lower.includes('reject');
}

/**
 * Runs one doer step via spawnFn when available, else direct model call.
 * @param {Function} callModel - Model caller.
 * @param {Function|undefined} spawnFn - Spawn function or undefined.
 * @param {string} plan - Plan text.
 * @param {string} spec - Original spec.
 * @returns {Promise<string>} Doer output text.
 */
async function buildRunDoer(callModel, spawnFn, plan, spec) {
  if (typeof spawnFn === 'function') {
    const out = await spawnFn({ role: 'doer', plan, spec });
    return typeof out === 'string' ? out : JSON.stringify(out);
  }
  return (await askRole(callModel, 'doer', `${spec}\nPlan:\n${plan}`)).text;
}

/**
 * Debug iterative loop: do -> review -> re-do, max MaxDebugAttempts.
 * @param {Function} callModel - Model caller.
 * @param {string} mode - Mode name.
 * @param {string} spec - Original spec.
 * @param {string} plan - Thinker plan text.
 * @param {Function|undefined} spawnFn - Spawn function or undefined.
 * @param {Function|undefined} emit - Event callback or undefined.
 * @param {boolean} reviewOn - Whether reviewer runs.
 * @returns {Promise<{ok: boolean, mode: string, plan: string, result: string, review: string|null, attempts: number}>} Final outcome.
 */
async function buildRunDebugLoop(callModel, mode, spec, plan, spawnFn, emit, reviewOn) {
  /** @type {string} */
  let result = '';
  /** @type {string|null} */
  let review = null;
  let attempt = 0;
  while (attempt < MaxDebugAttempts) {
    attempt += 1;
    emitPhase(emit, 'do:start', { attempt, plan });
    result = await buildRunDoer(callModel, spawnFn, `${plan}\nAttempt ${attempt}`, spec);
    emitPhase(emit, 'do:done', { attempt, result });
    if (!reviewOn) break;
    emitPhase(emit, 'review:start', { attempt });
    review = (await askRole(callModel, 'reviewer', result)).text;
    emitPhase(emit, 'review:done', { attempt, review });
    if (!reviewNeedsFixes(review)) break;
  }
  const ok = !review || !reviewNeedsFixes(review);
  return { ok, mode, plan, result, review, attempts: attempt };
}

/**
 * Runs the pipeline for one spec in the given mode.
 * @param {Function} callModel - Model caller.
 * @param {{spawn?: Function}|undefined} registry - Registry with spawn.
 * @param {{mode?: string, spec?: string, spawnFn?: Function, reviewerEnabled?: boolean, enableReview?: boolean, enabled?: boolean, onPhase?: Function, onEvent?: Function}} input - Pipeline input.
 * @returns {Promise<{ok: boolean, mode: string, plan: string, result: string, review: string|null, attempts: number}>} Pipeline outcome.
 */
async function buildRunPipeline(callModel, registry, input) {
  const mode = input?.mode ?? 'code';
  const spec = input?.spec ?? '';
  const spawnFn = input?.spawnFn ?? registry?.spawn;
  const emit = input?.onPhase ?? input?.onEvent;
  const reviewOn =
    input?.reviewerEnabled ??
    input?.enableReview ??
    input?.enabled ??
    (mode === 'code' || mode === 'debug');
  emitPhase(emit, 'think:start', { mode, spec });
  const think = await askRole(callModel, 'thinker', spec);
  emitPhase(emit, 'think:done', { plan: think.text });
  if (mode === 'debug') {
    return buildRunDebugLoop(callModel, mode, spec, think.text, spawnFn, emit, reviewOn);
  }
  emitPhase(emit, 'do:start', { plan: think.text });
  const work = await buildRunDoer(callModel, spawnFn, think.text, spec);
  emitPhase(emit, 'do:done', { result: work });
  /** @type {string|null} */
  let review = null;
  if (reviewOn) {
    emitPhase(emit, 'review:start', { result: work });
    review = (await askRole(callModel, 'reviewer', work)).text;
    emitPhase(emit, 'review:done', { review });
  }
  return { ok: true, mode, plan: think.text, result: work, review, attempts: 1 };
}

/**
 * Creates the orchestrator with injected dependencies.
 * @param {{callModel?: Function, registry?: any}} [deps] - Injected callModel and registry.
 * @returns {Orchestrator} Orchestrator with runPipeline.
 */
function createOrchestrator(deps) {
  const callModel = /** @type {Function} */ (/** @type {unknown} */ (deps?.callModel));
  const registry = /** @type {{spawn?: Function}|undefined} */ (
    /** @type {unknown} */ (deps?.registry)
  );

  /**
   * @param {{mode?: string, spec?: string, spawnFn?: Function, reviewerEnabled?: boolean, enableReview?: boolean, enabled?: boolean, onPhase?: Function, onEvent?: Function}} input - Pipeline input.
   * @returns {Promise<{ok: boolean, mode: string, plan: string, result: string, review: string|null, attempts: number}>} Pipeline outcome.
   */
  async function runPipeline(input) {
    return buildRunPipeline(callModel, registry, input);
  }

  return { runPipeline, MaxDebugAttempts };
}

/**
 * Alias for backwards-compat naming (Orchestrator).
 * @param {{callModel?: Function, registry?: any}} [deps] - Injected deps.
 * @returns {Orchestrator} Orchestrator instance.
 */
function Orchestrator(deps) {
  return createOrchestrator(deps);
}

module.exports = { createOrchestrator, Orchestrator, MaxDebugAttempts };
