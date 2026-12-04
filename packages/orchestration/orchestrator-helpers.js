/**
 * Orchestrator helpers: role contracts, result normalize, review parse.
 * Pure JS, no `vscode`.
 */
const { createRoleContract } = require('./roles');
const { getModeTools } = require('./modes');
const FeedbackCap = 5000;
/**
 * @param {Function|undefined} emit
 * @param {string} phase
 * @param {object} data
 * @returns {void}
 */
function emitPhase(emit, phase, data) {
  if (typeof emit !== 'function') return;
  emit({ phase, ...data });
}
/**
 * @param {string} text
 * @returns {string}
 */
function truncate(text) {
  if (!text) return '';
  return text.length > FeedbackCap ? `${text.slice(0, FeedbackCap)}\n...[truncated]` : text;
}
/**
 * @param {string} mode
 * @param {string} role
 * @returns {{systemPrompt: string, temperature: number, tools: string[]}}
 */
function roleContract(mode, role) {
  const base = createRoleContract(role);
  let tools = base.tools;
  try {
    const allowed = getModeTools(mode, role);
    if (Array.isArray(allowed) && allowed.length > 0)
      tools = base.tools.filter((t) => allowed.includes(t));
  } catch {
    void 0;
  }
  return { systemPrompt: base.systemPrompt, temperature: base.temperature, tools };
}
/**
 * @param {unknown} out
 * @returns {{text: string, toolCalls: Array<object>}}
 */
function normalizeOut(out) {
  if (typeof out === 'string') return { text: out, toolCalls: [] };
  const rec = /** @type {Record<string, unknown>} */ (out ?? {});
  if (rec.ok === false) throw new Error(String(rec.error ?? 'model-failed'));
  const text = typeof rec.text === 'string' ? rec.text : '';
  const toolCalls = Array.isArray(rec.toolCalls)
    ? /** @type {Array<object>} */ (rec.toolCalls)
    : [];
  return { text: text || (toolCalls.length ? '' : JSON.stringify(out ?? '')), toolCalls };
}
/**
 * @param {Function} callModel
 * @param {string} role
 * @param {string} prompt
 * @param {string} mode
 * @returns {Promise<{text: string, toolCalls: Array<object>}>}
 */
async function askRole(callModel, role, prompt, mode) {
  const contract = roleContract(mode, role);
  /** @type {Array<{role: string, content: string}>} */
  const messages = [];
  if (contract.systemPrompt) messages.push({ role: 'system', content: contract.systemPrompt });
  messages.push({ role: 'user', content: prompt });
  const out = await callModel(role, {
    messages,
    systemPrompt: contract.systemPrompt,
    temperature: contract.temperature,
    tools: contract.tools,
  });
  return normalizeOut(out);
}
/**
 * @param {string} text
 * @param {Array<object>} toolCalls
 * @returns {{verdict: string, unacceptedItems: Array<object>, nextDifferentApproach: string}}
 */
function parseReview(text, toolCalls) {
  /** @type {Array<object>} */
  const fromTools = [];
  for (const call of toolCalls ?? []) {
    const rec = /** @type {Record<string, unknown>} */ (call);
    const name = /** @type {string} */ (rec.tool ?? /** @type {any} */ (rec).name ?? '');
    const inp = /** @type {any} */ (rec.input ?? {});
    if (name === 'review_feedback' && Array.isArray(inp.unacceptedItems))
      fromTools.push(...inp.unacceptedItems);
  }
  if (fromTools.length > 0)
    return { verdict: 'continue', unacceptedItems: fromTools, nextDifferentApproach: '' };
  try {
    const parsed = JSON.parse(text || '');
    if (parsed && typeof parsed === 'object') {
      const items = Array.isArray(parsed.unacceptedItems) ? parsed.unacceptedItems : [];
      const verdict =
        typeof parsed.verdict === 'string' ? parsed.verdict : items.length ? 'continue' : 'done';
      const next =
        typeof parsed.nextDifferentApproach === 'string' ? parsed.nextDifferentApproach : '';
      return { verdict, unacceptedItems: items, nextDifferentApproach: next };
    }
  } catch {
    void 0;
  }
  const lower = (text || '').toLowerCase();
  if (lower.includes('stuck') || lower.includes('loop'))
    return { verdict: 'stuck', unacceptedItems: [], nextDifferentApproach: text };
  const needs =
    lower.includes('unaccepted') || lower.includes('fix required') || lower.includes('reject');
  return {
    verdict: needs ? 'continue' : 'done',
    unacceptedItems: needs ? [{ file: '', line: 0, issue: text }] : [],
    nextDifferentApproach: '',
  };
}
/**
 * @param {string} reviewText
 * @returns {boolean}
 */
function reviewNeedsFixes(reviewText) {
  return parseReview(reviewText, []).unacceptedItems.length > 0;
}
/**
 * Splits a thinker plan into per-doer tasks. JSON {tasks:[...]} or
 * TASK lines, else the whole plan is one task.
 * @param {string} planText
 * @returns {string[]}
 */
function extractTasks(planText) {
  const text = planText || '';
  try {
    const parsed = JSON.parse(text);
    if (parsed && Array.isArray(parsed.tasks) && parsed.tasks.length > 0) {
      return parsed.tasks.map((/** @type {any} */ t) =>
        String(t?.title ?? t?.spec ?? t?.instruction ?? t)
      );
    }
  } catch {
    void 0;
  }
  const lines = text.match(/TASK\s*\d*\s*:[^\n]+/gi);
  if (lines && lines.length > 0) return lines.map((l) => l.trim());
  return text ? [text] : [''];
}
/**
 * @param {string} spec
 * @param {string} plan
 * @param {string} result
 * @param {string|null} review
 * @returns {string}
 */
function buildAnnouncePrompt(spec, plan, result, review) {
  return `${spec}\nAnnounce that the job is complete. Plan:\n${truncate(plan)}\nDoer result:\n${truncate(result)}\nReview:\n${truncate(review ?? '')}`;
}
module.exports = {
  emitPhase,
  truncate,
  roleContract,
  normalizeOut,
  askRole,
  parseReview,
  reviewNeedsFixes,
  extractTasks,
  buildAnnouncePrompt,
};
