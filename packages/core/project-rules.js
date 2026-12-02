/**
 * Project rules parser — AGENTS.md / .cursorrules / CLAUDE.md /
 * .github/copilot-instructions.md / axiom.rules.md. Pure JS, merged
 * by priority project > user > global with dedupe.
 */

/**
 * @typedef {{build?: string, test?: string, lint?: string}} Commands
 * @typedef {{instructions: string, allowedTools: string[], forbiddenPatterns: string[], commands: Commands, style: string}} ProjectRules
 */

/**
 * @param {Map<string, string>} files
 * @returns {ProjectRules}
 */
function parseProjectRules(files) {
  const merged = emptyRules();
  if (!files) return merged;
  for (const [, content] of files.entries()) {
    mergeInto(merged, parseContent(content));
  }
  return merged;
}

/**
 * @returns {ProjectRules}
 */
function emptyRules() {
  return { instructions: '', allowedTools: [], forbiddenPatterns: [], commands: {}, style: '' };
}

/**
 * @param {string} content
 * @returns {ProjectRules}
 */
function parseContent(content) {
  const text = typeof content === 'string' ? content : '';
  return {
    instructions: text.trim(),
    allowedTools: extractList(text, ['allowed tools']),
    forbiddenPatterns: extractList(text, ['forbidden', 'never use', 'avoid']),
    commands: extractCommands(text),
    style: findStyle(text),
  };
}

/**
 * @param {string} text
 * @param {string[]} keywords
 * @returns {string[]}
 */
function extractList(text, keywords) {
  const lines = text.split('\n').map((line) => line.trim().toLowerCase());
  /** @type {string[]} */
  const found = [];
  for (const line of lines) {
    if (!keywords.some((word) => line.includes(word))) continue;
    found.push(...splitItems(line));
  }
  return dedupe(found);
}

/**
 * @param {string} line
 * @returns {string[]}
 */
function splitItems(line) {
  const after = line.includes(':') ? line.split(':').slice(1).join(':') : line;
  return after
    .split(/[,|;]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/**
 * @param {string} text
 * @returns {string}
 */
function findStyle(text) {
  const line = text
    .split('\n')
    .map((item) => item.trim())
    .find((item) => item.toLowerCase().startsWith('style'));
  return line ? line.split(':').slice(1).join(':').trim() : '';
}

/**
 * @param {string} text
 * @returns {Commands}
 */
function extractCommands(text) {
  /** @type {Commands} */
  const commands = {};
  const build = findCommand(text, ['build', 'compile']);
  const test = findCommand(text, ['test', 'verify']);
  const lint = findCommand(text, ['lint', 'check', 'format']);
  if (build) commands.build = build;
  if (test) commands.test = test;
  if (lint) commands.lint = lint;
  return commands;
}

/**
 * @param {string} text
 * @param {string[]} keywords
 * @returns {string|undefined}
 */
function findCommand(text, keywords) {
  const fenced = /```(?:bash|sh)?\n([^`]+?)```/.exec(text);
  if (fenced?.[1] && keywords.some((word) => text.toLowerCase().includes(word))) {
    return fenced[1].trim().split('\n')[0].trim();
  }
  const npmMatch = /(npm run \S+|npm test)/.exec(text);
  return npmMatch?.[1] ?? undefined;
}

/**
 * @param {ProjectRules} target
 * @param {ProjectRules} source
 * @returns {ProjectRules}
 */
function mergeInto(target, source) {
  target.instructions = joinInstructions(target.instructions, source.instructions);
  target.allowedTools = dedupe([...target.allowedTools, ...source.allowedTools]);
  target.forbiddenPatterns = dedupe([...target.forbiddenPatterns, ...source.forbiddenPatterns]);
  target.commands = { ...target.commands, ...source.commands };
  if (!target.style && source.style) target.style = source.style;
  return target;
}

/**
 * @param {string} current
 * @param {string} next
 * @returns {string}
 */
function joinInstructions(current, next) {
  if (!current) return next;
  if (!next) return current;
  return `${current}\n${next}`;
}

/**
 * @param {Array<ProjectRules & {priority?: string}>} layers
 * @returns {ProjectRules}
 */
function mergeByPriority(layers) {
  const merged = emptyRules();
  for (const layer of orderByPriority(layers ?? [])) {
    mergeInto(merged, /** @type {ProjectRules} */ (layer));
  }
  return merged;
}

/**
 * @param {Array<ProjectRules & {priority?: string}>} layers
 * @returns {Array<ProjectRules & {priority?: string}>}
 */
function orderByPriority(layers) {
  /**
   * @param {string|undefined} level
   * @returns {number}
   */
  const rank = (level) => {
    if (level === 'project') return 0;
    if (level === 'user') return 1;
    if (level === 'global') return 2;
    return 3;
  };
  return [...layers].sort((a, b) => rank(a.priority) - rank(b.priority));
}

/**
 * @param {string[]} items
 * @returns {string[]}
 */
function dedupe(items) {
  return [...new Set(items.filter(Boolean))];
}

module.exports = { dedupe, extractCommands, mergeByPriority, parseProjectRules };
