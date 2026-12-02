/**
 * Hybrid turn loop (Cursor-style queue + steer, Discussion #4).
 * Phases: prepareTurn → callModel → executeTools (after full turn) → observe.
 * Tools never execute mid-stream. Sounds: complete on idle, error on park.
 * Backward compatible: legacy callers pass only {soundsConfig, deps} and
 * call run(executeFn); full callers pass config/registry/router/executors.
 * Work lives in agent-runtime-helpers.js; this file only assembles.
 */

const helpers = require('./agent-runtime-helpers');

/**
 * @typedef {{status: string, currentTurn: number, stopped: boolean}} LoopInnerState
 * @typedef {{steerQueue: Array<object>, messageQueue: Array<object>, steerRequested: boolean, state: LoopInnerState}} LoopState
 * @typedef {{callModel?: Function, run?: Function, request?: Function, drainInbox?: Function, rosterText?: Function, shape?: Function}} Ports
 * @typedef {{complete: () => boolean, enqueueMessage: (message: object, isSteer: boolean) => {ok: boolean}, executeTool: (toolCall: object) => Promise<object>, fail: () => boolean, prepareTurn: (turnInput: object) => {role: string, history: Array<object>, tools: string[], budget: object}, run: (opts: unknown) => Promise<any>}} RuntimeApi
 */

/**
 * @param {{config?: object, registry?: object, modelRouter?: object, toolExecutor?: object, approvalGate?: object, contextManager?: object, soundsConfig?: object, deps?: object}} [input]
 * @returns {RuntimeApi}
 */
function createAgentRuntime(input) {
  const opts = input ?? {};
  const config = opts.config ?? { id: 'agent-1', role: 'thinker', tools: [], budget: {} };
  const registry = /** @type {Ports} */ (opts.registry ?? {});
  const modelRouter = /** @type {Ports} */ (opts.modelRouter ?? {});
  const toolExecutor = /** @type {Ports} */ (opts.toolExecutor ?? {});
  const approvalGate = /** @type {Ports} */ (opts.approvalGate ?? {});
  const contextManager = /** @type {Ports} */ (opts.contextManager ?? {});
  const soundsConfig = /** @type {object|undefined} */ (opts.soundsConfig);
  const deps = /** @type {object|undefined} */ (opts.deps);
  /** @type {LoopState} */
  const loop = {
    steerQueue: [],
    messageQueue: [],
    steerRequested: false,
    state: { status: 'idle', currentTurn: 0, stopped: false },
  };
  const complete = () => helpers.buildComplete(loop, soundsConfig, deps);
  const fail = () => helpers.buildFail(loop, soundsConfig, deps);
  const enqueueMessage = (/** @type {object} */ message, /** @type {boolean} */ isSteer) =>
    helpers.buildEnqueue(loop, message, isSteer);
  const prepareTurn = (/** @type {object} */ turnInput) =>
    helpers.buildPrepareTurn(config, registry, contextManager, turnInput);
  const executeTool = (/** @type {object} */ toolCall) =>
    helpers.buildExecuteTool(approvalGate, toolExecutor, toolCall);
  const observe = (/** @type {object} */ modelResult) => helpers.buildObserve(loop, modelResult);
  const run = (/** @type {unknown} */ optsArg) =>
    helpers.buildRun(
      loop,
      modelRouter,
      toolExecutor,
      prepareTurn,
      executeTool,
      observe,
      complete,
      fail,
      /** @type {Function | {input?: object, callModel?: Function, execute?: Function}} */ (
        /** @type {unknown} */ (optsArg)
      )
    );
  return { complete, enqueueMessage, executeTool, fail, prepareTurn, run };
}

module.exports = { createAgentRuntime };
