/**
 * spawn_agent tool — sub-agent creation with config inheritance.
 * Uses registry; depth/concurrency caps enforced by registry.
 */

/**
 * @param {{role: string, instructions: string, worktree?: boolean}} input
 * @param {{registry?: object, parentConfig?: object, createAgent?: Function}} [context]
 * @returns {{ok: boolean, error?: string, result?: {agentId: string}}}
 */
function execute(input, context) {
  const role = input?.role;
  if (!role) return { ok: false, error: 'role is required' };
  const instructions = input?.instructions;
  if (!instructions) return { ok: false, error: 'instructions is required' };
  const registry = /** @type {{spawn: Function}|undefined} */ (
    /** @type {unknown} */ (context?.registry)
  );
  if (!registry) return { ok: false, error: 'registry is required' };
  return spawnViaRegistry(registry, role, instructions, context);
}

/**
 * @param {{spawn: Function}} registry
 * @param {string} role
 * @param {string} instructions
 * @param {{parentConfig?: object, createAgent?: Function}} context
 * @returns {{ok: boolean, error?: string, result?: {agentId: string}}}
 */
function spawnViaRegistry(registry, role, instructions, context) {
  try {
    const created = /** @type {{id: string}} */ (
      /** @type {unknown} */ (registry.spawn(role, instructions, context.parentConfig ?? {}))
    );
    return { ok: true, result: { agentId: created.id } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'spawn-failed' };
  }
}

module.exports = { execute };
