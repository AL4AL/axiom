/**
 * plan_exit tool — Plan mode only; signals plan complete,
 * opens Code-mode approval prompt.
 */

/**
 * @param {{summary: string}} input
 * @param {{mode?: string}} [context]
 * @returns {{ok: boolean, error?: string, result?: {switchTo: string, summary: string}}}
 */
function execute(input, context) {
  if (context?.mode !== 'plan') return { ok: false, error: 'plan_exit requires plan mode' };
  const summary = input?.summary;
  if (!summary) return { ok: false, error: 'summary is required' };
  return { ok: true, result: { switchTo: 'code', summary } };
}

module.exports = { execute };
