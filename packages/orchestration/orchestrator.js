/**
 * Orchestrator: thinker -> doer -> reviewer pipeline. Plan-locked.
 * Pure JS (no `vscode`); model + spawning injected for testability.
 * Handles real {ok,text,toolCalls} + string mocks. Doer gets spec only.
 */
const { getModeConfig } = require('./modes');
const {
  emitPhase,
  truncate,
  askRole,
  parseReview,
  extractTasks,
  buildAnnouncePrompt,
} = require('./orchestrator-helpers');
/** @typedef {{runPipeline: Function, run: Function, MaxDebugAttempts: number}} Orchestrator */
const MaxDebugAttempts = 3;
const SafetyAttempts = 5;
/**
 * @param {Function} callModel
 * @param {Function|undefined} spawnFn
 * @param {string} plan
 * @param {string} spec
 * @param {string} mode
 * @param {string} feedback
 * @returns {Promise<string>}
 */
async function buildRunDoer(callModel, spawnFn, plan, spec, mode, feedback) {
  const instruction = `${spec}\nPlan:\n${truncate(plan)}${feedback ? `\nReview feedback:\n${truncate(feedback)}` : ''}`;
  if (typeof spawnFn === 'function') {
    for (const attempt of [0, 1]) {
      try {
        const out =
          attempt === 0
            ? await spawnFn({ role: 'doer', plan, spec, instructions: instruction, mode })
            : await spawnFn('doer', instruction, {});
        if (typeof out === 'string') return out;
        const rec = /** @type {any} */ (out);
        if (
          rec &&
          typeof rec === 'object' &&
          typeof rec.id === 'string' &&
          Array.isArray(rec.inbox)
        )
          continue;
        const text = rec?.text;
        if (typeof text === 'string') return text;
        if (rec && typeof rec === 'object' && rec.ok === true && typeof rec.result === 'string')
          return rec.result;
        if (rec && typeof rec === 'object' && Object.keys(rec).length > 0)
          return JSON.stringify(rec);
      } catch {
        void 0;
      }
    }
  }
  return (await askRole(callModel, 'doer', instruction, mode)).text;
}
/**
 * Runs one doer per plan task and joins results.
 * @param {Function} callModel
 * @param {Function|undefined} spawnFn
 * @param {string} plan
 * @param {string} spec
 * @param {string} mode
 * @param {string} feedback
 * @param {Function|undefined} emit
 * @param {number} attempt
 * @returns {Promise<string>}
 */
async function buildRunDoers(callModel, spawnFn, plan, spec, mode, feedback, emit, attempt) {
  const tasks = extractTasks(plan);
  /** @type {string[]} */
  const parts = [];
  let index = 0;
  for (const task of tasks) {
    index += 1;
    emitPhase(emit, 'do:spawn', { attempt, index, total: tasks.length, task });
    parts.push(
      await buildRunDoer(callModel, spawnFn, `${plan}\nTask: ${task}`, spec, mode, feedback)
    );
  }
  return parts.join('\n---\n');
}
/**
 * Asks thinker to announce completion after review passes.
 * @param {Function} callModel
 * @param {string} mode
 * @param {string} spec
 * @param {string} plan
 * @param {string} result
 * @param {string|null} review
 * @param {Function|undefined} emit
 * @returns {Promise<string>}
 */
async function buildAnnounce(callModel, mode, spec, plan, result, review, emit) {
  emitPhase(emit, 'think:announce', { plan, result });
  try {
    const ann = await askRole(
      callModel,
      'thinker',
      buildAnnouncePrompt(spec, plan, result, review),
      mode
    );
    return ann.text || result;
  } catch {
    return result;
  }
}
/**
 * @param {Function} callModel
 * @param {string} mode
 * @param {string} spec
 * @param {string} plan
 * @param {Function|undefined} spawnFn
 * @param {Function|undefined} emit
 * @param {boolean} reviewOn
 * @param {number|null} maxRetries
 * @returns {Promise<{ok: boolean, mode: string, plan: string, result: string, review: string|null, attempts: number, status: string}>}
 */
async function buildRunLoop(callModel, mode, spec, plan, spawnFn, emit, reviewOn, maxRetries) {
  const fallback = mode === 'debug' ? MaxDebugAttempts : SafetyAttempts;
  const limit =
    maxRetries === null || maxRetries === undefined ? fallback : Math.max(1, maxRetries + 1);
  /** @type {string} */
  let result = '';
  /** @type {string|null} */
  let review = null;
  /** @type {string} */
  let feedback = '';
  let planText = plan;
  let attempt = 0;
  while (attempt < limit) {
    attempt += 1;
    emitPhase(emit, 'do:start', { attempt, plan: planText });
    result = await buildRunDoers(callModel, spawnFn, planText, spec, mode, feedback, emit, attempt);
    emitPhase(emit, 'do:done', { attempt, result });
    if (!reviewOn)
      return { ok: true, mode, plan: planText, result, review, attempts: attempt, status: 'done' };
    emitPhase(emit, 'review:start', { attempt, result });
    const rev = await askRole(
      callModel,
      'reviewer',
      `${spec}\nPlan:\n${truncate(planText)}\nDoer result:\n${truncate(result)}`,
      mode
    );
    review = rev.text;
    const parsed = parseReview(rev.text, rev.toolCalls);
    emitPhase(emit, 'review:done', {
      attempt,
      review,
      verdict: parsed.verdict,
      unacceptedItems: parsed.unacceptedItems,
    });
    if (parsed.verdict === 'stuck') {
      emitPhase(emit, 'review:stuck', { approach: parsed.nextDifferentApproach || rev.text });
      if (attempt >= limit)
        return {
          ok: false,
          mode,
          plan: planText,
          result,
          review,
          attempts: attempt,
          status: 'stuck',
        };
      feedback = `Stuck. Different approach: ${truncate(parsed.nextDifferentApproach || rev.text)}`;
      continue;
    }
    if (parsed.unacceptedItems.length === 0) {
      const announced = await buildAnnounce(callModel, mode, spec, planText, result, review, emit);
      return { ok: true, mode, plan: planText, result: announced, review, attempts: attempt, status: 'done' };
    }
    feedback = JSON.stringify(parsed.unacceptedItems);
    emitPhase(emit, 'escalate', { attempt, onFailure: 'return_to_thinker', feedback });
    if (attempt >= limit)
      return {
        ok: false,
        mode,
        plan: planText,
        result,
        review,
        attempts: attempt,
        status: 'needs-rework',
      };
    if (attempt === 2) {
      emitPhase(emit, 'think:replan', { feedback });
      planText = (
        await askRole(
          callModel,
          'thinker',
          `${spec}\nReplan after review feedback:\n${truncate(feedback)}\nPrevious plan:\n${truncate(planText)}`,
          mode
        )
      ).text;
      emitPhase(emit, 'think:done', { plan: planText });
    }
  }
  return {
    ok: false,
    mode,
    plan: planText,
    result,
    review,
    attempts: attempt,
    status: 'needs-rework',
  };
}
/**
 * @param {Function} callModel
 * @param {{spawn?: Function}|undefined} registry
 * @param {{mode?: string, spec?: string, task?: string, spawnFn?: Function, reviewerEnabled?: boolean, enableReview?: boolean, enabled?: boolean, maxRetries?: number|null, onPhase?: Function, onEvent?: Function}} input
 * @returns {Promise<{ok: boolean, mode: string, plan: string, result: string, review: string|null, attempts: number, status: string}>}
 */
async function buildRunPipeline(callModel, registry, input) {
  const mode = input?.mode ?? 'code';
  const spec = input?.spec ?? input?.task ?? '';
  const spawnFn = input?.spawnFn ?? registry?.spawn;
  const emit = input?.onPhase ?? input?.onEvent;
  /** @type {{orchestration?: string, reviewer?: {enabled?: boolean, maxRetries?: number|null}}} */
  let cfg = {};
  try {
    cfg = getModeConfig(mode);
  } catch {
    cfg = {};
  }
  const defaultReview = cfg.reviewer?.enabled ?? (mode === 'code' || mode === 'debug');
  const reviewOn = input?.reviewerEnabled ?? input?.enableReview ?? input?.enabled ?? defaultReview;
  const maxRetries = input?.maxRetries ?? cfg.reviewer?.maxRetries ?? null;
  emitPhase(emit, 'think:start', { mode, spec });
  const think = await askRole(callModel, 'thinker', spec, mode);
  emitPhase(emit, 'think:done', { plan: think.text });
  if (cfg.orchestration === 'single' || mode === 'plan' || mode === 'ask') {
    return {
      ok: true,
      mode,
      plan: think.text,
      result: think.text,
      review: null,
      attempts: 1,
      status: 'done',
    };
  }
  if (mode === 'debug')
    return buildRunLoop(
      callModel,
      mode,
      spec,
      think.text,
      spawnFn,
      emit,
      true,
      Math.min(maxRetries ?? MaxDebugAttempts, MaxDebugAttempts)
    );
  return buildRunLoop(callModel, mode, spec, think.text, spawnFn, emit, reviewOn, maxRetries);
}
/**
 * @param {{callModel?: Function, registry?: any}} [deps] - Injected deps.
 * @returns {Orchestrator} Orchestrator with runPipeline.
 */
function createOrchestrator(deps) {
  const callModel = /** @type {Function} */ (/** @type {unknown} */ (deps?.callModel));
  const registry = /** @type {{spawn?: Function}|undefined} */ (
    /** @type {unknown} */ (deps?.registry)
  );
  /**
   * @param {{mode?: string, spec?: string, task?: string, spawnFn?: Function, reviewerEnabled?: boolean, enableReview?: boolean, enabled?: boolean, maxRetries?: number|null, onPhase?: Function, onEvent?: Function}} input - Pipeline input.
   * @returns {Promise<{ok: boolean, mode: string, plan: string, result: string, review: string|null, attempts: number, status: string}>} Pipeline outcome.
   */
  async function runPipeline(input) {
    return buildRunPipeline(callModel, registry, input);
  }
  return { runPipeline, run: runPipeline, MaxDebugAttempts };
}
/**
 * @param {{callModel?: Function, registry?: any}} [deps] - Injected deps.
 * @returns {Orchestrator} Orchestrator instance.
 */
function Orchestrator(deps) {
  return createOrchestrator(deps);
}
module.exports = { createOrchestrator, Orchestrator, MaxDebugAttempts };
