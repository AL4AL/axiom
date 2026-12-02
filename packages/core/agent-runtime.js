const sounds = require('./sounds');

/**
 * Hybrid turn loop (Cursor-style queue + steer, Discussion #4).
 * Phases: prepareTurn → callModel → executeTools (after full turn) → observe.
 * Tools never execute mid-stream. Sounds: complete on idle, error on park.
 * Backward compatible: legacy callers pass only {soundsConfig, deps} and
 * call run(executeFn); full callers pass config/registry/router/executors.
 */

/**
 * @typedef {{status: string, currentTurn: number, stopped: boolean}} LoopInnerState
 * @typedef {{steerQueue: Array<object>, messageQueue: Array<object>, steerRequested: boolean, state: LoopInnerState}} LoopState
 * @typedef {{callModel?: Function, run?: Function, request?: Function, drainInbox?: Function, rosterText?: Function, shape?: Function}} Ports
 */

/**
 * @param {LoopState} loop
 * @param {object|undefined} soundsConfig
 * @param {object|undefined} deps
 * @returns {boolean}
 */
function buildComplete(loop, soundsConfig, deps) {
  loop.state.status = 'idle';
  return sounds.playSound('complete', soundsConfig, deps);
}

/**
 * @param {LoopState} loop
 * @param {object|undefined} soundsConfig
 * @param {object|undefined} deps
 * @returns {boolean}
 */
function buildFail(loop, soundsConfig, deps) {
  loop.state.status = 'interrupted';
  return sounds.playSound('error', soundsConfig, deps);
}

/**
 * @param {LoopState} loop
 * @param {object} message
 * @param {boolean} isSteer
 * @returns {{ok: boolean}}
 */
function buildEnqueue(loop, message, isSteer) {
  if (isSteer) {
    loop.steerQueue.push(message);
    loop.steerRequested = true;
  } else {
    loop.messageQueue.push(message);
  }
  return { ok: true };
}

/**
 * @param {object} config
 * @param {Ports} registry
 * @param {Ports} contextManager
 * @param {object} turnInput
 * @returns {{role: string, history: Array<object>, tools: string[], budget: object}}
 */
function buildPrepareTurn(config, registry, contextManager, turnInput) {
  const configId = /** @type {string} */ (
    /** @type {Record<string, unknown>} */ (config).id ?? 'agent-1'
  );
  const inboxMessages = registry.drainInbox ? registry.drainInbox(configId) : [];
  const shaped = contextManager.shape ? contextManager.shape([], turnInput) : [];
  const history = [...shaped, ...inboxMessages];
  const roster = registry.rosterText ? [{ role: 'system', content: registry.rosterText() }] : [];
  const tools = /** @type {string[]} */ (
    /** @type {Record<string, unknown>} */ (config).tools ?? []
  );
  return {
    role: /** @type {string} */ (/** @type {Record<string, unknown>} */ (config).role),
    history: [...history, ...roster],
    tools,
    budget: /** @type {Record<string, unknown>} */ (
      /** @type {Record<string, unknown>} */ (config).budget ?? {}
    ),
  };
}

/**
 * @param {Ports} approvalGate
 * @param {Ports} toolExecutor
 * @param {object} toolCall
 * @returns {Promise<object>}
 */
async function buildExecuteTool(approvalGate, toolExecutor, toolCall) {
  const gate = approvalGate.request ? await approvalGate.request(toolCall) : { ok: true };
  if (!gate.ok) return gate;
  if (toolExecutor && typeof toolExecutor.run === 'function') return toolExecutor.run(toolCall);
  return { ok: true, result: null };
}

/**
 * @param {LoopState} loop
 * @param {object} modelResult
 * @returns {object|null}
 */
function buildObserve(loop, modelResult) {
  loop.state.currentTurn += 1;
  if (
    modelResult &&
    Array.isArray(/** @type {Record<string, unknown>} */ (modelResult).toolCalls)
  ) {
    return modelResult;
  }
  return null;
}

/**
 * @param {{config?: object, registry?: object, modelRouter?: object, toolExecutor?: object, approvalGate?: object, contextManager?: object, soundsConfig?: object, deps?: object}} [input]
 * @returns {{run: Function, enqueueMessage: Function, prepareTurn: Function, executeTool: Function, complete: Function, fail: Function}}
 */
function createAgentRuntime(input) {
  const opts = input ?? {};
  const config = opts.config ?? { id: 'agent-1', role: 'thinker', tools: [], budget: {} };
  const registry = /** @type {Ports} */ (opts.registry ?? {});
  const modelRouter = /** @type {Ports} */ (opts.modelRouter ?? {});
  const toolExecutor = /** @type {Ports} */ (opts.toolExecutor ?? {});
  const approvalGate = /** @type {Ports} */ (opts.approvalGate ?? {});
  const contextManager = /** @type {Ports} */ (opts.contextManager ?? {});
  const soundsConfig = opts.soundsConfig;
  const deps = opts.deps;

  /** @type {LoopState} */
  const loop = {
    steerQueue: [],
    messageQueue: [],
    steerRequested: false,
    state: { status: 'idle', currentTurn: 0, stopped: false },
  };

  /** @returns {boolean} */
  function complete() {
    return buildComplete(loop, soundsConfig, deps);
  }

  /** @returns {boolean} */
  function fail() {
    return buildFail(loop, soundsConfig, deps);
  }

  /**
   * @param {object} message
   * @param {boolean} isSteer
   * @returns {{ok: boolean}}
   */
  function enqueueMessage(message, isSteer) {
    return buildEnqueue(loop, message, isSteer);
  }

  /**
   * @param {object} turnInput
   * @returns {{role: string, history: Array<object>, tools: string[], budget: object}}
   */
  function prepareTurn(turnInput) {
    return buildPrepareTurn(config, registry, contextManager, turnInput);
  }

  /**
   * @param {object} toolCall
   * @returns {Promise<object>}
   */
  async function executeTool(toolCall) {
    return buildExecuteTool(approvalGate, toolExecutor, toolCall);
  }

  /**
   * @param {object} modelResult
   * @returns {object|null}
   */
  function observe(modelResult) {
    return buildObserve(loop, modelResult);
  }

  /**
   * @param {Function | {input?: object, callModel?: Function, execute?: Function}} opts
   * @returns {Promise<object>}
   */
  async function run(opts) {
    const legacyExecute = typeof opts === 'function' ? opts : (opts?.execute ?? null);
    const inputTurn = typeof opts === 'function' ? {} : (opts?.input ?? {});
    const callModelFn = typeof opts === 'function' ? undefined : opts?.callModel;
    const fallbackModel = modelRouter.callModel?.bind(modelRouter) ?? callModelFn;
    const fallbackRun = legacyExecute ?? toolExecutor.run?.bind(toolExecutor);
    loop.state.status = 'running';
    loop.state.stopped = false;
    try {
      const prepared = prepareTurn(inputTurn);
      let modelResult = null;
      if (typeof fallbackModel === 'function' && !legacyExecute) {
        modelResult = await fallbackModel(prepared.role, { messages: prepared.history });
      } else if (typeof fallbackRun === 'function') {
        modelResult = await fallbackRun();
      } else {
        modelResult = { ok: true, finishReason: 'stop' };
      }
      if (modelResult && /** @type {Record<string, unknown>} */ (modelResult).ok === false) {
        fail();
        return modelResult;
      }
      observe(modelResult);
      const toolCalls = /** @type {Array<unknown>} */ (
        /** @type {Record<string, unknown>} */ (modelResult).toolCalls ?? []
      );
      for (const toolCall of toolCalls) {
        const result = await executeTool(/** @type {object} */ (toolCall));
        const gateOk = /** @type {Record<string, unknown>} */ (result).ok;
        if (!gateOk) {
          fail();
          return { ...result, state: loop.state };
        }
      }
      if (loop.steerRequested && loop.steerQueue.length > 0) {
        loop.steerQueue.shift();
        loop.steerRequested = false;
        return { ok: true, state: loop.state, steered: true };
      }
      complete();
      if (typeof opts === 'function') return modelResult;
      return { ok: true, state: loop.state, history: prepared.history };
    } catch {
      fail();
      return { ok: false, error: 'interrupted', state: loop.state };
    }
  }

  return { complete, enqueueMessage, executeTool, fail, prepareTurn, run };
}

module.exports = { createAgentRuntime };
