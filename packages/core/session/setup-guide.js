/**
 * Markdown setup guide for missing session archive tools.
 * @param {{zip: boolean, tar: boolean, gzip: boolean, git: boolean}} detect
 * @returns {string}
 */
function buildSessionGuide(detect) {
  /** @type {string[]} */
  const lines = ['# Session export/import setup', ''];
  if (!detect.tar && !detect.zip)
    lines.push(
      '## Archive tool (missing)',
      '',
      '- Install tar: `sudo apt install tar` (Ubuntu) or `brew install gnu-tar` (macOS).',
      '- Or install zip/unzip per your platform.',
      ''
    );
  if (!detect.gzip)
    lines.push(
      '## gzip (missing)',
      '',
      '- Install: `sudo apt install gzip` or `brew install gzip`.',
      ''
    );
  if (!detect.git)
    lines.push(
      '## git (missing)',
      '',
      '- Install: `sudo apt install git` or `brew install git`.',
      ''
    );
  if (lines.length <= 2) lines.push('All required tools detected. Nothing to install.');
  return lines.join('\n');
}

module.exports = { buildSessionGuide };
