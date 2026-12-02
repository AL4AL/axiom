/**
 * export_session tool — delegates to context.exportSession().
 * No archive logic lives in the tool; the session host owns it.
 */

/**
 * @param {{output?: string}} [input]
 * @param {{exportSession?: Function}} [context]
 * @returns {Promise<{ok: boolean, error?: string, result?: unknown}>}
 */
async function execute(input, context) {
  const exportFn = context?.exportSession;
  if (typeof exportFn !== 'function') return { ok: false, error: 'exportSession not-wired' };
  try {
    const result = await exportFn({ output: input?.output });
    return { ok: true, result };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'export-failed' };
  }
}

module.exports = { execute };
