/**
 * load_skill tool — read skill file by name from workspace skills dir.
 * Skills live at {workspace}/skills/{name}/SKILL.md or {name}.md.
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * @param {{name: string}} input
 * @param {{fs?: object, workspaceRoot?: string, skillsDir?: string}} [context]
 * @returns {{ok: boolean, error?: string, result?: string}}
 */
function execute(input, context) {
  const name = input?.name;
  if (!name) return { ok: false, error: 'name is required' };
  const skillsDir =
    context?.skillsDir ?? path.join(context?.workspaceRoot ?? process.cwd(), 'skills');
  const fsImpl = /** @type {typeof fs} */ (context?.fs ?? fs);
  const candidates = buildCandidates(skillsDir, name);
  return readFirst(candidates, fsImpl, name);
}

/**
 * @param {string} skillsDir
 * @param {string} name
 * @returns {string[]}
 */
function buildCandidates(skillsDir, name) {
  return [path.join(skillsDir, `${name}.md`), path.join(skillsDir, name, 'SKILL.md')];
}

/**
 * @param {string[]} candidates
 * @param {typeof fs} fsImpl
 * @param {string} name
 * @returns {{ok: boolean, error?: string, result?: string}}
 */
function readFirst(candidates, fsImpl, name) {
  for (const candidate of candidates) {
    const content = readIfExists(candidate, fsImpl);
    if (content !== null) return { ok: true, result: content };
  }
  return { ok: false, error: `skill-not-found:${name}` };
}

/**
 * @param {string} targetPath
 * @param {typeof fs} fsImpl
 * @returns {string|null}
 */
function readIfExists(targetPath, fsImpl) {
  try {
    return fsImpl.readFileSync(targetPath, 'utf8');
  } catch {
    return null;
  }
}

module.exports = { buildCandidates, execute };
