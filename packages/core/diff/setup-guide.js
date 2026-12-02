/**
 * Markdown setup guide for missing diff tools.
 * @param {{diff: boolean, patch: boolean, git: boolean, delta: boolean}} detect
 * @returns {string}
 */
function buildDiffGuide(detect) {
  /** @type {string[]} */
  const lines = ['# Diff tools setup', ''];
  if (!detect.diff || !detect.patch)
    lines.push(
      '## diff/patch (missing)',
      '',
      '- Ubuntu/Debian: `sudo apt install diffutils patch`',
      '- macOS: preinstalled with Xcode CLT (`xcode-select --install`).',
      ''
    );
  if (!detect.git)
    lines.push(
      '## git (missing)',
      '',
      '- Ubuntu/Debian: `sudo apt install git`',
      '- macOS: `brew install git`.',
      ''
    );
  if (!detect.delta)
    lines.push(
      '## delta (optional, missing)',
      '',
      '- Nicer diffs: `brew install git-delta` or `sudo apt install git-delta`.',
      ''
    );
  if (detect.diff && detect.patch && detect.git) lines.push('Core diff tools detected.');
  return lines.join('\n');
}

module.exports = { buildDiffGuide };
