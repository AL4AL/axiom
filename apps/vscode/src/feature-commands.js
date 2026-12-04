/**
 * Real implementations for feature commands (costs, export/import,
 * checkpoints, undo/redo, new task). Core modules do the work; this
 * file only binds them to VS Code APIs. `vscode` is injected.
 */

const core = require('../../../packages/core');
const { exportSessionBundle } = require('../../../packages/core/session/export');
const { importSessionBundle } = require('../../../packages/core/session/import');

/**
 * @param {{spawn: Function, spawnSync?: Function}} cp - child_process module.
 * @param {string} cmd
 * @param {string[]} args
 * @param {{cwd: string}} opts
 * @returns {Promise<{ok: boolean}>} Outcome.
 */
function spawnPromise(cp, cmd, args, opts) {
  return new Promise((resolve) => {
    const child = cp.spawn(cmd, args, { cwd: opts.cwd });
    child.on('error', () => resolve({ ok: false }));
    child.on('close', (/** @type {number} */ code) => resolve({ ok: code === 0 }));
  });
}

/**
 * @param {string} root - Workspace root.
 * @returns {string} Costs directory.
 */
function costsDir(root) {
  return `${root}/.axiom/costs`;
}

/**
 * Shows today's cost report and refreshes the status bar badge.
 * @param {any} vscode - Injected vscode API.
 * @param {string} root - Workspace root.
 * @param {any} badge - Status bar item.
 * @returns {Promise<void>}
 */
async function reportCost(vscode, root, badge) {
  const tracker = core.createCostTracker({ baseDir: costsDir(root) });
  const total = tracker.aggregate({});
  badge.text = badge.text.includes('·')
    ? `${badge.text.replace(/\$[0-9.]+/, `$${total.totalCost.toFixed(4)}`)}`
    : `Axiom: $${total.totalCost.toFixed(4)}`;
  badge.tooltip = badge.text.includes('·') ? badge.tooltip : 'View cost report';
  const byModel = Object.entries(total.byModel)
    .map(([model, cost]) => `${model}: $${cost.toFixed(4)}`)
    .join(', ');
  const message = `Today: $${total.totalCost.toFixed(4)} across ${total.records} request(s).`;
  vscode.window.showInformationMessage(`${message}${byModel ? ` (${byModel})` : ''}`);
}

/**
 * Exports the current session to a .tar.gz bundle via system tar.
 * @param {any} vscode - Injected vscode API.
 * @param {string} root - Workspace root.
 * @returns {Promise<void>}
 */
async function exportSession(vscode, root) {
  const cp = require('node:child_process');
  const date = new Date().toISOString().slice(0, 10);
  const result = await exportSessionBundle({
    tempDir: `${root}/.axiom/.export-tmp`,
    output: `${root}/axiom-session-${date}.tar.gz`,
    spawnFn: (
      /** @type {string} */ cmd,
      /** @type {string[]} */ args,
      /** @type {{cwd: string}} */ opts
    ) => spawnPromise(cp, cmd, args, opts),
  });
  vscode.window.showInformationMessage(`Session exported to ${result.output}.`);
}

/**
 * Imports a session bundle chosen by the user via system tar/unzip.
 * @param {any} vscode - Injected vscode API.
 * @param {string} root - Workspace root.
 * @returns {Promise<void>}
 */
async function importSession(vscode, root) {
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    filters: { 'Axiom Session': ['axiom-session', 'tar.gz', 'zip'] },
  });
  const bundle = picked?.[0]?.fsPath;
  if (!bundle) return;
  const cp = require('node:child_process');
  const result = await importSessionBundle({
    bundle,
    extractDir: `${root}/.axiom/.import-tmp`,
    spawnFn: (
      /** @type {string} */ cmd,
      /** @type {string[]} */ args,
      /** @type {{cwd: string}} */ opts
    ) => spawnPromise(cp, cmd, args, opts),
  });
  const message = result.ok
    ? 'Session imported into .axiom/.import-tmp.'
    : `Import failed: ${result.error}`;
  vscode.window.showInformationMessage(message);
}

/**
 * Creates a labeled checkpoint via the snapshot service.
 * @param {any} vscode - Injected vscode API.
 * @param {string} root - Workspace root.
 * @returns {Promise<void>}
 */
async function createCheckpoint(vscode, root) {
  const label = await vscode.window.showInputBox({ prompt: 'Checkpoint label' });
  if (!label) return;
  const cp = require('node:child_process');
  const service = core.createSnapshotService({
    spawnFn: /** @type {any} */ (gitSpawnFn(cp)),
    cwd: root,
  });
  const manager = core.createCheckpointManager(/** @type {any} */ (service));
  const result = await Promise.resolve(manager.createCheckpoint({ label }));
  const message = result.ok
    ? `Checkpoint "${label}" created.`
    : `Checkpoint failed: ${result.error}`;
  vscode.window.showInformationMessage(message);
}

/**
 * @param {{spawn: Function}} cp
 * @returns {Function} Snapshot spawnFn.
 */
function gitSpawnFn(cp) {
  /**
   * @param {string} cmd
   * @param {string[]} args
   * @param {{cwd: string}} opts
   * @returns {Promise<object>} Git result.
   */
  async function spawnFn(cmd, args, opts) {
    return new Promise((resolve, reject) => {
      const child = cp.spawn(cmd, args, { cwd: opts.cwd });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (/** @type {Buffer} */ data) => {
        stdout += data.toString();
      });
      child.stderr.on('data', (/** @type {Buffer} */ data) => {
        stderr += data.toString();
      });
      child.on('error', reject);
      child.on('close', (/** @type {number} */ code) => resolve({ stdout, stderr, code }));
    });
  }
  return spawnFn;
}

/**
 * Revert stacks for undo/redo commands.
 * @returns {{undoStack: string[], redoStack: string[]}} Stacks.
 */
function createRevertStacks() {
  return { undoStack: [], redoStack: [] };
}

/**
 * Undoes the last turn: captures the current state for redo, then
 * restores the previous snapshot (files + chat via session revert).
 * @param {any} vscode - Injected vscode API.
 * @param {string} root - Workspace root.
 * @param {{undoStack: string[], redoStack: string[]}} stacks
 * @returns {Promise<void>}
 */
async function undo(vscode, root, stacks) {
  const hash = stacks.undoStack.pop();
  if (!hash) {
    vscode.window.showInformationMessage('Nothing to undo.');
    return;
  }
  const service = core.createSnapshotService({
    spawnFn: /** @type {any} */ (gitSpawnFn(require('node:child_process'))),
    cwd: root,
  });
  const revert = core.createSessionRevertService(service);
  const current = await service.track({ message: 'axiom redo point' }).catch(() => null);
  if (current) stacks.redoStack.push(current);
  await revert.revertToTurn(hash);
  vscode.window.showInformationMessage('Undid the last change.');
}

/**
 * Redoes an undone turn: captures the current state for undo, then
 * restores the more recent snapshot.
 * @param {any} vscode - Injected vscode API.
 * @param {string} root - Workspace root.
 * @param {{undoStack: string[], redoStack: string[]}} stacks
 * @returns {Promise<void>}
 */
async function redo(vscode, root, stacks) {
  const hash = stacks.redoStack.pop();
  if (!hash) {
    vscode.window.showInformationMessage('Nothing to redo.');
    return;
  }
  const service = core.createSnapshotService({
    spawnFn: /** @type {any} */ (gitSpawnFn(require('node:child_process'))),
    cwd: root,
  });
  const revert = core.createSessionRevertService(service);
  const current = await service.track({ message: 'axiom undo point' }).catch(() => null);
  if (current) stacks.undoStack.push(current);
  await revert.revertToTurn(hash);
  vscode.window.showInformationMessage('Redid the change.');
}

module.exports = {
  costsDir,
  createRevertStacks,
  reportCost,
  exportSession,
  importSession,
  createCheckpoint,
  undo,
  redo,
  gitSpawnFn,
};
