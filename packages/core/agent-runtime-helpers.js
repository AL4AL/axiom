/**
 * Agent runtime helpers — builders for hybrid turn loop.
 * Pure + sounds only (no vscode). Shapes mirror agent-runtime.js.
 */

const sounds = require('./sounds');
const { runTurnLoop } = require('./agent-runtime-loop');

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
 */ function buildEnqueue(loop, message, isSteer) {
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
 * @returns {{role: string, history: Array<object>, tools: string[], budget: object, systemPrompt: string, temperature: number|undefined}}
 */
function buildPrepareTurn(config, registry, contextManager, turnInput) {
  const record = /** @type {Record<string, unknown>} */ (config);
  const configId = /** @type {string} */ (record.id ?? 'agent-1');
  const inboxMessages = registry.drainInbox ? registry.drainInbox(configId) : [];
  const shaped = contextManager.shape ? contextManager.shape([], turnInput) : [];
  const history = [...shaped, ...inboxMessages];
  const roster = registry.rosterText ? [{ role: 'system', content: registry.rosterText() }] : [];
  const tools = /** @type {string[]} */ (record.tools ?? []);
  const systemPrompt = typeof record.systemPrompt === 'string' ? record.systemPrompt : '';
  const temperature = typeof record.temperature === 'number' ? record.temperature : undefined;
  return {
    role: /** @type {string} */ (record.role),
    history: [...history, ...roster],
    tools,
    budget: /** @type {Record<string, unknown>} */ (record.budget ?? {}),
    systemPrompt,
    temperature,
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
 * @param {Ports} modelRouter
 * @param {Ports} toolExecutor
 * @param {{role: string, history: Array<object>, systemPrompt?: string, temperature?: number, tools?: string[]}} prepared
 * @param {Function|{callModel?: Function}} callModelSource
 * @param {Function|null} legacyExecute
 * @returns {Promise<object>}
 */
async function buildModelResult(
  modelRouter,
  toolExecutor,
  prepared,
  callModelSource,
  legacyExecute
) {
  const callModelFn =
    typeof callModelSource === 'function' ? undefined : callModelSource?.callModel;
  const fallbackModel = modelRouter.callModel?.bind(modelRouter) ?? callModelFn;
  const fallbackRun = legacyExecute ?? toolExecutor.run?.bind(toolExecutor);
  if (typeof fallbackModel === 'function' && !legacyExecute) {
    return fallbackModel(prepared.role, {
      messages: prepared.history,
      systemPrompt: prepared.systemPrompt,
      temperature: prepared.temperature,
      tools: prepared.tools,
    });
  }
  if (typeof fallbackRun === 'function') return fallbackRun();
  return { ok: true, finishReason: 'stop' };
}

/**
 * @param {LoopState} loop
 * @param {Array<unknown>} toolCalls
 * @param {Function} executeTool
 * @param {Function} fail
 * @returns {Promise<object | null>}
 */
async function buildExecuteCalls(loop, toolCalls, executeTool, fail) {
  for (const toolCall of toolCalls) {
    const result = await executeTool(/** @type {object} */ (toolCall));
    const gateOk = /** @type {Record<string, unknown>} */ (result).ok;
    if (gateOk === false) {
      fail();
      return { ...result, state: loop.state };
    }
  }
  return null;
}

/**
 * @param {LoopState} loop
 * @param {{role: string, history: Array<object>}} prepared
 * @param {Function} complete
 * @returns {object}
 */
function buildFinish(loop, prepared, complete) {
  if (loop.steerRequested && loop.steerQueue.length > 0) {
    loop.steerQueue.shift();
    loop.steerRequested = false;
    return { ok: true, state: loop.state, steered: true };
  }
  complete();
  return { ok: true, state: loop.state, history: prepared.history };
}

/**
 * @param {LoopState} loop @param {Ports} modelRouter @param {Ports} toolExecutor
 * @param {Function} prepareTurn @param {Function} executeTool @param {Function} observe
 * @param {Function} complete @param {Function} fail
 * @param {Function | {input?: object, callModel?: Function, execute?: Function}} opts
 * @returns {Promise<object>}
 */
async function buildRun(
  loop,
  modelRouter,
  toolExecutor,
  prepareTurn,
  executeTool,
  observe,
  complete,
  fail,
  opts
) {
  const legacyExecute = typeof opts === 'function' ? opts : (opts?.execute ?? null);
  const inputTurn = typeof opts === 'function' ? {} : (opts?.input ?? {});
  loop.state.status = 'running';
  loop.state.stopped = false;
  try {
    const prepared = prepareTurn(inputTurn);
    if (typeof opts === 'function') {
      const modelResult = await buildModelResult(
        modelRouter,
        toolExecutor,
        prepared,
        opts,
        legacyExecute
      );
      if (modelResult && /** @type {Record<string, unknown>} */ (modelResult).ok === false) {
        fail();
        return modelResult;
      }
      observe(modelResult);
      const toolCalls = /** @type {Array<unknown>} */ (
        /** @type {Record<string, unknown>} */ (modelResult).toolCalls ?? []
      );
      const blocked = await buildExecuteCalls(loop, toolCalls, executeTool, fail);
      if (blocked) return blocked;
      complete();
      return modelResult;
    }
    const modelResult = await runTurnLoop(prepared, modelRouter, opts, executeTool, observe);
    if (modelResult && /** @type {Record<string, unknown>} */ (modelResult).ok === false) {
      fail();
      return modelResult;
    }
    return buildFinish(loop, prepared, complete);
  } catch {
    fail();
    return { ok: false, error: 'interrupted', state: loop.state };
  }
}

module.exports = {
  buildComplete,
  buildFail,
  buildEnqueue,
  buildPrepareTurn,
  buildExecuteTool,
  buildObserve,
  buildModelResult,
  buildExecuteCalls,
  buildFinish,
  buildRun,
};
