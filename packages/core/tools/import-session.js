/**
 * import_session tool — delegates to context.importSession().
 * No archive logic lives in the tool; the session host owns it.
 */

/**
 * @param {{bundle: string}} input
 * @param {{importSession?: Function}} [context]
 * @returns {Promise<{ok: boolean, error?: string, result?: unknown}>}
 */
async function execute(input, context) {
  const bundle = input?.bundle;
  if (!bundle) return { ok: false, error: 'bundle is required' };
  const importFn = context?.importSession;
  if (typeof importFn !== 'function') return { ok: false, error: 'importSession not-wired' };
  try {
    const result = await importFn({ bundle });
    return { ok: true, result };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'import-failed' };
  }
}

module.exports = { execute };
