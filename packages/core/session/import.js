/**
 * Session import: validate the bundle manifest and extract the
 * archive with tar/unzip chosen by file extension.
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * @param {unknown} manifest
 * @returns {{ok: boolean, error?: string}}
 */
function validateManifest(manifest) {
  if (!manifest || typeof manifest !== 'object')
    return { ok: false, error: 'manifest must be an object' };
  const record = /** @type {Record<string, unknown>} */ (manifest);
  if (record.version !== 1) return { ok: false, error: 'unsupported manifest version' };
  return { ok: true };
}

/**
 * @param {{bundle: string, extractDir: string, spawnFn: Function}} options
 * @returns {Promise<{ok: boolean, error?: string, manifest?: Record<string, unknown>}>}
 */
async function importSessionBundle(options) {
  const isZip = options.bundle.endsWith('.zip');
  const cmd = isZip ? 'unzip' : 'tar';
  /** @type {string[]} */
  const args = isZip
    ? ['-o', options.bundle, '-d', options.extractDir]
    : ['xzf', options.bundle, '-C', options.extractDir];
  fs.mkdirSync(options.extractDir, { recursive: true });
  await options.spawnFn(cmd, args, { cwd: options.extractDir });
  const manifestPath = path.join(options.extractDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) return { ok: false, error: 'manifest.json missing in bundle' };
  const manifest = /** @type {Record<string, unknown>} */ (
    JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  );
  const check = validateManifest(manifest);
  if (!check.ok) return check;
  return { ok: true, manifest };
}

module.exports = { validateManifest, importSessionBundle };
