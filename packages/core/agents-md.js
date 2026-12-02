/**
 * AGENTS.md parser — extracts project context for the system prompt.
 * Pure JS (no `vscode`). Section headings become structured fields;
 * build/test/lint commands feed the prompt builder.
 */

/**
 * @typedef {{build?: string, test?: string, lint?: string, systemContext: string, sections: Record<string, string>}} ParsedAgentsMd
 */

/**
 * @param {string} markdown
 * @returns {ParsedAgentsMd}
 */
function parseAgentsMd(markdown) {
  const text = typeof markdown === 'string' ? markdown : '';
  const sections = extractSections(text);
  return {
    build: findCommand(sections, ['build', 'compile', 'run']),
    test: findCommand(sections, ['test', 'testing', 'verify']),
    lint: findCommand(sections, ['lint', 'check', 'format']),
    systemContext: buildSystemContext(text, sections),
    sections,
  };
}

/**
 * @param {string} text
 * @returns {Record<string, string>}
 */
function extractSections(text) {
  /** @type {Record<string, string>} */
  const sections = {};
  let current = 'general';
  /** @type {string[]} */
  let buffer = [];
  const lines = (text ?? '').split('\n');
  for (const line of lines) {
    const heading = matchHeading(line);
    if (heading) {
      if (buffer.length > 0) sections[current] = buffer.join('\n').trim();
      current = heading.toLowerCase();
      buffer = [];
    } else {
      buffer.push(line);
    }
  }
  if (buffer.length > 0) sections[current] = buffer.join('\n').trim();
  for (const key of Object.keys(sections)) {
    if (!sections[key]) delete sections[key];
  }
  return sections;
}

/**
 * @param {string} line
 * @returns {string|null}
 */
function matchHeading(line) {
  const trimmed = line.trim();
  if (trimmed.startsWith('#')) return trimmed.replace(/^#+\s*/, '').trim() || null;
  return null;
}

/**
 * @param {Record<string, string>} sections
 * @param {string[]} keywords
 * @returns {string|undefined}
 */
function findCommand(sections, keywords) {
  for (const [key, value] of Object.entries(sections)) {
    if (keywords.some((word) => key.includes(word))) {
      const command = extractInlineCommand(value);
      if (command) return command;
    }
  }
  return undefined;
}

/**
 * @param {string} text
 * @returns {string|undefined}
 */
function extractInlineCommand(text) {
  const fenced = /```(?:bash|sh)?\n([^`]+?)```/.exec(text);
  if (fenced?.[1]) return fenced[1].trim().split('\n')[0].trim();
  const backticked = /`([^`]+)`/.exec(text);
  if (backticked?.[1]) return backticked[1].trim();
  const line = text
    .split('\n')
    .map((item) => item.trim())
    .find((item) => item.length > 0);
  return line || undefined;
}

/**
 * @param {string} text
 * @param {Record<string, string>} sections
 * @returns {string}
 */
function buildSystemContext(text, sections) {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return '';
  const parts = [trimmed];
  const keys = Object.keys(sections).filter((key) => key !== 'general');
  if (keys.length > 0) parts.push(`Sections: ${keys.join(', ')}`);
  return parts.join('\n');
}

module.exports = { buildSystemContext, extractInlineCommand, extractSections, parseAgentsMd };
