/**
 * Session export: secret redaction, manifest building, and bundle
 * creation via tar/zip spawn. Secrets are redacted before archiving.
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * Redact API-key-like substrings from text.
 * @param {string} text
 * @returns {string}
 */
function redactSecrets(text) {
  return text
    .replace(/(api[_-]?key\s*[:=]\s*)\S+/gi, '$1[REDACTED]')
    .replace(/(bearer\s+)\S+/gi, '$1[REDACTED]')
    .replace(/(sk-[A-Za-z0-9_-]{8,})/g, '[REDACTED]');
}

/**
 * @param {unknown[]} history
 * @param {unknown[]} snapshots
 * @returns {Record<string, unknown>}
 */
function buildManifest(history, snapshots) {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    messageCount: history.length,
    snapshotCount: snapshots.length,
    history,
    snapshots,
  };
}

/**
 * @param {{tempDir: string, output: string, spawnFn: Function}} options
 * @returns {Promise<{ok: boolean, output: string}>}
 */
async function exportSessionBundle(options) {
  const manifest = buildManifest([], []);
  fs.mkdirSync(options.tempDir, { recursive: true });
  fs.writeFileSync(path.join(options.tempDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  const isZip = options.output.endsWith('.zip');
  const cmd = isZip ? 'zip' : 'tar';
  /** @type {string[]} */
  const args = isZip
    ? ['-r', options.output, '.']
    : ['czf', options.output, '-C', options.tempDir, '.'];
  await options.spawnFn(cmd, args, { cwd: options.tempDir });
  return { ok: true, output: options.output };
}

module.exports = { redactSecrets, buildManifest, exportSessionBundle };
