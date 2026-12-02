/**
 * Permission engine — tool/path/command/mode rules with default action.
 * check() returns 'allow' | 'ask' | 'deny' (first match wins).
 */

const { evaluateRules, globMatch } = require('./permissions/rules');

/**
 * @param {{rules?: Array<Record<string, unknown>>, defaultAction?: string}} [options]
 * @returns {{check: Function, evaluate: Function}}
 */
function createPermissionEngine(options) {
  /** @type {Array<Record<string, unknown>>} */
  const rules = /** @type {Array<Record<string, unknown>>} */ (options?.rules ?? []);
  const fallback = options?.defaultAction ?? 'ask';

  /**
   * @param {Record<string, unknown>} request
   * @returns {{action: string, matched: boolean}}
   */
  function evaluate(request) {
    const action = evaluateRules(
      /** @type {Array<import('./permissions/rules').PermissionRule>} */ (
        /** @type {unknown} */ (rules)
      ),
      /** @type {{tool: string, path?: string, command?: string, mode?: string}} */ (request ?? {})
    );
    return { action: action ?? fallback, matched: action !== null };
  }

  /**
   * @param {{tool: string, path?: string, command?: string, mode?: string}} request
   * @returns {'allow'|'ask'|'deny'}
   */
  function check(request) {
    const { action } = evaluate(/** @type {Record<string, unknown>} */ (request));
    return normalizeAction(action);
  }

  return { check, evaluate };
}

/**
 * @param {string} action
 * @returns {'allow'|'ask'|'deny'}
 */
function normalizeAction(action) {
  if (action === 'allow' || action === 'deny') return action;
  return 'ask';
}

module.exports = { createPermissionEngine, globMatch };
