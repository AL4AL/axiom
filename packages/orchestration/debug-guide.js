/**
 * Debug interaction guide generator (markdown).
 * Pure JS (no `vscode`): commands + log snippets -> markdown text.
 */

/**
 * Formats a commands list as markdown bullets.
 * @param {string[]} commands - Shell commands to run.
 * @returns {string} Markdown section.
 */
function formatCommands(commands) {
  const lines = ['## Commands'];
  for (const command of commands) {
    lines.push(`- \`${command}\``);
  }
  return lines.join('\n');
}

/**
 * Formats log snippets as a markdown section.
 * @param {string[]} logs - Log excerpts to include.
 * @returns {string} Markdown section.
 */
function formatLogs(logs) {
  const lines = ['## Logs'];
  for (const log of logs) {
    lines.push('```');
    lines.push(log);
    lines.push('```');
  }
  return lines.join('\n');
}

/**
 * Builds the debug interaction guide in markdown.
 * @param {{commands?: string[], logs?: string[], title?: string, steps?: string[]}} input - Guide inputs.
 * @returns {string} Markdown guide.
 */
function buildDebugGuide(input) {
  const title = input?.title ?? 'Debug guide';
  const commands = input?.commands ?? [];
  const logs = input?.logs ?? [];
  const steps = input?.steps ?? [
    'Reproduce the failure with the command above.',
    'Paste the failing log below.',
    'Ask the thinker to propose a minimal fix.',
    'Let the doer apply it, then re-run verification.',
  ];
  const lines = [`# ${title}`, '', '## Steps'];
  for (const step of steps) {
    lines.push(`- ${step}`);
  }
  lines.push('', formatCommands(commands), '', formatLogs(logs));
  lines.push('', '## Next actions', '- Paste output back here for the reviewer to audit.');
  return lines.join('\n');
}

module.exports = { buildDebugGuide };
