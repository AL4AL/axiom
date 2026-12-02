const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.join(__dirname, '..');

/**
 * @param {string} dir
 * @returns {string[]}
 */
function listJsFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name === 'node_modules') continue;
    if (entry.name.startsWith('.git')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listJsFiles(full));
    else if (entry.name.endsWith('.js')) files.push(full);
  }
  return files;
}

/**
 * @param {string[]} files
 * @returns {void}
 */
function checkLineLimit(files) {
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const count = text.split('\n').length;
    if (count > 250) {
      console.error(`File too long (${count} lines): ${path.relative(rootDir, file)}`);
      process.exitCode = 1;
    }
  }
}

/**
 * @returns {void}
 */
function checkZeroDependencies() {
  const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const dependencies = manifest.dependencies ?? {};
  if (Object.keys(dependencies).length > 0) {
    console.error(
      'Expected zero runtime dependencies, found:',
      Object.keys(dependencies).join(', ')
    );
    process.exitCode = 1;
  }
}

/**
 * @param {string[]} files
 * @returns {void}
 */
function checkPackageBoundaries(files) {
  const vscodePattern = /require\(['"]vscode['"]\)/;
  const http2Pattern = /require\(['"]http2['"]\)/;
  for (const file of files) {
    const relative = path.relative(rootDir, file);
    if (relative === 'scripts/check.js') continue;
    const text = fs.readFileSync(file, 'utf8');
    if (http2Pattern.test(text)) {
      console.error(`Forbidden require('http2') in ${relative} (bypasses proxy patching)`);
      process.exitCode = 1;
    }
    if (vscodePattern.test(text) && !relative.startsWith('apps/vscode/')) {
      console.error(`Forbidden require('vscode') outside apps/vscode/: ${relative}`);
      process.exitCode = 1;
    }
  }
}

const files = listJsFiles(rootDir);
checkLineLimit(files);
checkZeroDependencies();
checkPackageBoundaries(files);
if (process.exitCode) console.error('Check failed (see above).');
else console.log('Check passed: line limit, zero deps, package boundaries.');
