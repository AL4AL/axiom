/**
 * Permission rule DSL — first-match-wins evaluation with globMatch.
 * Pure JS, no dependencies.
 */

/**
 * @typedef {{tool?: string, paths?: string[], path?: string, commands?: string[], command?: string, modes?: string[], mode?: string, action: string}} PermissionRule
 * @typedef {{tool: string, path?: string, command?: string, mode?: string}} PermissionContext
 */

/**
 * @param {string} pattern
 * @param {string} text
 * @returns {boolean}
 */
function globMatch(pattern, text) {
  if (typeof pattern !== 'string' || typeof text !== 'string') return false;
  if (pattern === '*') return true;
  return toRegExp(pattern).test(text);
}

/**
 * @param {string} pattern
 * @returns {RegExp}
 */
function toRegExp(pattern) {
  let source = '^';
  /** @type {string[]} */
  const chars = pattern.split('');
  for (let i = 0; i < chars.length; i += 1) {
    source += readToken(chars, i);
  }
  return new RegExp(`${source}$`);
}

/**
 * @param {string[]} chars
 * @param {number} index
 * @returns {string}
 */
function readToken(chars, index) {
  const current = chars[index] ?? '';
  const next = chars[index + 1] ?? '';
  if (current === '*' && next === '*') return readDoubleStar(chars, index);
  if (current === '*') return '[^/]*';
  if (current === '?') return '.';
  return escapeChar(current);
}

/**
 * @param {string[]} chars
 * @param {number} index
 * @returns {string}
 */
function readDoubleStar(chars, index) {
  void chars;
  void index;
  return '.*';
}

/**
 * @param {string} char
 * @returns {string}
 */
function escapeChar(char) {
  const specials = new Set(['.', '+', '(', ')', '|', '{', '}', '^', '$', '#', '\\']);
  return specials.has(char) ? `\\${char}` : char;
}

/**
 * @param {PermissionRule[]} rules
 * @param {PermissionContext} context
 * @returns {string|null}
 */
function evaluateRules(rules, context) {
  if (!Array.isArray(rules)) return null;
  for (const rule of rules) {
    if (matchesRule(rule, context)) return rule.action ?? null;
  }
  return null;
}

/**
 * @param {PermissionRule} rule
 * @param {PermissionContext} context
 * @returns {boolean}
 */
function matchesRule(rule, context) {
  if (!matchesTool(rule, context)) return false;
  if (!matchesPath(rule, context)) return false;
  if (!matchesCommand(rule, context)) return false;
  return matchesMode(rule, context);
}

/**
 * @param {PermissionRule} rule
 * @param {PermissionContext} context
 * @returns {boolean}
 */
function matchesTool(rule, context) {
  if (!rule.tool || rule.tool === '*') return true;
  return rule.tool === context.tool;
}

/**
 * @param {PermissionRule} rule
 * @param {PermissionContext} context
 * @returns {boolean}
 */
function matchesPath(rule, context) {
  const patterns = toPatterns(rule.paths, rule.path);
  if (patterns.length === 0) return true;
  if (!context.path) return false;
  return patterns.some((pattern) => globMatch(pattern, context.path ?? ''));
}

/**
 * @param {PermissionRule} rule
 * @param {PermissionContext} context
 * @returns {boolean}
 */
function matchesCommand(rule, context) {
  const patterns = toPatterns(rule.commands, rule.command);
  if (patterns.length === 0) return true;
  if (!context.command) return false;
  return patterns.some((pattern) => globMatch(pattern, context.command ?? ''));
}

/**
 * @param {PermissionRule} rule
 * @param {PermissionContext} context
 * @returns {boolean}
 */
function matchesMode(rule, context) {
  const modes = toPatterns(rule.modes, rule.mode);
  if (modes.length === 0) return true;
  if (!context.mode) return false;
  return modes.includes(context.mode ?? '');
}

/**
 * @param {string[]|undefined} list
 * @param {string|undefined} single
 * @returns {string[]}
 */
function toPatterns(list, single) {
  if (Array.isArray(list)) return list;
  return single ? [single] : [];
}

module.exports = { evaluateRules, globMatch };
