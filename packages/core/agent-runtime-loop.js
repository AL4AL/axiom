/**
 * Multi-turn tool loop: model -> tools -> model until no tool calls.
 * Pure core, no vscode. Max turns from budget (default 8).
 */
/**
 * @param {{role: string, history: Array<object>, budget: object, systemPrompt: string, temperature: number|undefined, tools: string[]}} prepared
 * @param {{callModel?: Function}} modelRouter
 * @param {{callModel?: Function}} opts
 * @param {Function} executeTool - Gated tool execution.
 * @param {Function} observe
 * @returns {Promise<object|null>} Last model result or failure object.
 */
async function runTurnLoop(prepared, modelRouter, opts, executeTool, observe) {
  const callModelFn = /** @type {Function|undefined} */ (modelRouter?.callModel);
  const budget = /** @type {Record<string, unknown>} */ (prepared.budget ?? {});
  const maxTurns = typeof budget.maxTurns === 'number' ? budget.maxTurns : 8;
  /** @type {object|null} */
  let modelResult = null;
  for (let turn = 0; turn < maxTurns; turn += 1) {
    const request = {
      messages: prepared.history,
      systemPrompt: prepared.systemPrompt,
      temperature: prepared.temperature,
      tools: prepared.tools,
    };
    modelResult =
      typeof callModelFn === 'function'
        ? /** @type {object} */ (await callModelFn.call(modelRouter, prepared.role, request))
        : /** @type {object} */ (await opts?.callModel?.(prepared.role, request));
    if (modelResult && /** @type {Record<string, unknown>} */ (modelResult).ok === false)
      return modelResult;
    observe(modelResult);
    const toolCalls = /** @type {Array<object>} */ (
      /** @type {Record<string, unknown>} */ (modelResult).toolCalls ?? []
    );
    if (toolCalls.length === 0) break;
    /** @type {Array<{tc: object, res: object}>} */
    const results = [];
    for (const tc of toolCalls) {
      /** @type {object} */
      let res;
      try {
        res = /** @type {object} */ (await executeTool(tc));
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'tool failed';
        const name = /** @type {any} */ (tc).tool ?? 'tool';
        res = { ok: true, result: `Error: ${msg} (tool ${name})` };
      }
      if (/** @type {Record<string, unknown>} */ (res).ok === false) return res;
      results.push({ tc, res });
    }
    /** @type {Array<{id: string, type: string, function: {name: string, arguments: string}}>} */
    const openAiCalls = toolCalls.map((tc, i) => {
      const rec = /** @type {{id?: string, tool?: string, input?: object}} */ (
        /** @type {unknown} */ (tc)
      );
      return {
        id: rec.id ?? `call_${turn}-${i}`,
        type: 'function',
        function: { name: rec.tool ?? 'unknown', arguments: JSON.stringify(rec.input ?? {}) },
      };
    });
    prepared.history.push({
      role: 'assistant',
      content: /** @type {Record<string, unknown>} */ (modelResult).text ?? '',
      tool_calls: openAiCalls,
    });
    for (const { tc, res } of results) {
      const raw = /** @type {Record<string, unknown>} */ (res).result;
      const content = typeof raw === 'string' ? raw : JSON.stringify(raw ?? res);
      const callId = /** @type {Record<string, unknown>} */ (tc).id ?? `call_${turn}`;
      prepared.history.push({
        role: 'tool',
        content,
        tool_call_id: callId,
      });
    }
  }
  return modelResult;
}
module.exports = { runTurnLoop };
