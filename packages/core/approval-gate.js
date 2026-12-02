const sounds = require('./sounds');

/**
 * Approval gate — centralized before every execute (Discussion #5).
 * Dialog renders in adapter; blocked-on-user moment originates here,
 * so needsYou sound fires here. Permissions default ask (pure core).
 */

/**
 * @typedef {{tool: string, input?: Record<string, unknown>, mode?: string, path?: string}} ToolCall
 * @typedef {{ok: boolean, error?: string, tool?: string}} GateResult
 * @typedef {{tool?: string, paths?: string[], commands?: string[], action?: string, [key: string]: unknown}} ApprovalRule
 * @typedef {{soundsConfig?: object, deps?: object, resolve?: Function, defaultAction?: string, rules?: ApprovalRule[]}} GateOptions
 */

/**
 * @param {GateOptions} [options]
 * @returns {{request: Function, evaluate: Function}}
 */
function createApprovalGate(options) {
  const opts = options ?? {};
  const soundsConfig = opts.soundsConfig;
  const deps = opts.deps;
  const resolve = opts.resolve;
  const defaultAction = opts.defaultAction ?? 'ask';
  const rules = opts.rules ?? [];

  /**
   * @param {ToolCall} toolCall
   * @returns {{action: 'allow'|'ask'|'deny'}}
   */
  function evaluate(toolCall) {
    const targetPath = toolCall.path ?? '';
    for (const rule of rules) {
      if (rule?.tool && rule.tool !== '*' && rule.tool !== toolCall.tool) continue;
      if (rule?.paths && targetPath && !matchesAnyPattern(targetPath, rule.paths)) continue;
      const inputCommand =
        typeof toolCall.input?.command === 'string' ? toolCall.input.command : '';
      if (rule?.commands && inputCommand && !matchesCommand(inputCommand, rule.commands)) continue;
      const action = /** @type {'allow'|'ask'|'deny'} */ (rule.action ?? defaultAction);
      return { action };
    }
    return { action: /** @type {'allow'|'ask'|'deny'} */ (defaultAction) };
  }

  /**
   * @param {ToolCall} toolCall
   * @returns {Promise<GateResult>} from resolve, or approval-required / denied
   */
  async function request(toolCall) {
    const tool = typeof toolCall?.tool === 'string' ? toolCall.tool : 'unknown';
    const decision = evaluate({
      tool,
      input: toolCall?.input,
      path: toolCall?.path,
      mode: toolCall?.mode,
    });
    if (decision.action === 'deny') return { ok: false, error: `denied:${tool}`, tool };
    if (decision.action === 'allow' && !resolve) return { ok: true, tool };
    sounds.playSound('needsYou', soundsConfig, deps);
    if (typeof resolve === 'function') return resolve(toolCall);
    return { ok: false, error: 'approval-required', tool };
  }

  return { evaluate, request };
}

/**
 * @param {string} targetPath
 * @param {string[]} patterns
 * @returns {boolean}
 */
function matchesAnyPattern(targetPath, patterns) {
  for (const pattern of patterns) {
    if (globMatch(targetPath, pattern)) return true;
  }
  return false;
}

/**
 * @param {string} command
 * @param {string[]} allowed
 * @returns {boolean}
 */
function matchesCommand(command, allowed) {
  return allowed.includes(command);
}

/**
 * Minimal glob match (no deps). Supports **, *, ? .
 * @param {string} value
 * @param {string} pattern
 * @returns {boolean}
 */
function globMatch(value, pattern) {
  if (pattern === '*') return true;
  const regexSource = toRegex(pattern);
  return new RegExp(`^${regexSource}$`).test(value);
}

/**
 * @param {string} pattern
 * @returns {string}
 */
function toRegex(pattern) {
  let out = '';
  for (let i = 0; i < pattern.length; i += 1) {
    if (pattern[i] === '*' && pattern[i + 1] === '*') {
      out += '.*';
      i += 1;
    } else if (pattern[i] === '*') out += '[^/]*';
    else if (pattern[i] === '?') out += '.';
    else out += escapeRegExp(pattern[i]);
  }
  return out;
}

/**
 * @param {string} char
 * @returns {string}
 */
function escapeRegExp(char) {
  return '.+^${}()|[]\\'.includes(char) ? `\\${char}` : char;
}

module.exports = { createApprovalGate, globMatch };
