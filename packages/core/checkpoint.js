/**
 * Checkpoint manager — save points via injected snapshot service.
 * Pure mapping layer: delegates track/list/restore/diff to service.
 */

/**
 * @typedef {{track: Function, list: Function, restore: Function, diff: Function}} SnapshotService
 */

/**
 * @param {SnapshotService} snapshotService
 * @returns {{createCheckpoint: Function, listCheckpoints: Function, restoreCheckpoint: Function, diffCheckpoint: Function}}
 */
function createCheckpointManager(snapshotService) {
  if (!snapshotService) throw new Error('snapshotService is required');

  /**
   * @param {{label: string, description?: string}} options
   * @returns {{ok: boolean, error?: string, result?: unknown}}
   */
  function createCheckpoint(options) {
    return delegateCreate(snapshotService, options);
  }

  /**
   * @returns {{ok: boolean, error?: string, result?: unknown}}
   */
  function listCheckpoints() {
    return delegateList(snapshotService);
  }

  /**
   * @param {string} checkpointId
   * @returns {{ok: boolean, error?: string, result?: unknown}}
   */
  function restoreCheckpoint(checkpointId) {
    return delegateRestore(snapshotService, checkpointId);
  }

  /**
   * @param {string} checkpointId
   * @returns {{ok: boolean, error?: string, result?: unknown}}
   */
  function diffCheckpoint(checkpointId) {
    return delegateDiff(snapshotService, checkpointId);
  }

  return { createCheckpoint, listCheckpoints, restoreCheckpoint, diffCheckpoint };
}

/**
 * @param {SnapshotService} service
 * @param {{label: string, description?: string}} options
 * @returns {{ok: boolean, error?: string, result?: unknown}}
 */
function delegateCreate(service, options) {
  if (!options?.label) return { ok: false, error: 'label is required' };
  try {
    return wrap(service.track({ label: options.label, description: options.description ?? '' }));
  } catch (error) {
    return asFailure(error);
  }
}

/**
 * @param {SnapshotService} service
 * @returns {{ok: boolean, error?: string, result?: unknown}}
 */
function delegateList(service) {
  try {
    return wrap(service.list());
  } catch (error) {
    return asFailure(error);
  }
}

/**
 * @param {SnapshotService} service
 * @param {string} checkpointId
 * @returns {{ok: boolean, error?: string, result?: unknown}}
 */
function delegateRestore(service, checkpointId) {
  if (!checkpointId) return { ok: false, error: 'checkpointId is required' };
  try {
    return wrap(service.restore(checkpointId));
  } catch (error) {
    return asFailure(error);
  }
}

/**
 * @param {SnapshotService} service
 * @param {string} checkpointId
 * @returns {{ok: boolean, error?: string, result?: unknown}}
 */
function delegateDiff(service, checkpointId) {
  if (!checkpointId) return { ok: false, error: 'checkpointId is required' };
  try {
    return wrap(service.diff(checkpointId));
  } catch (error) {
    return asFailure(error);
  }
}

/**
 * @param {unknown} value
 * @returns {{ok: boolean, result?: unknown}}
 */
function wrap(value) {
  if (
    value &&
    typeof value === 'object' &&
    'ok' in /** @type {Record<string, unknown>} */ (value)
  ) {
    return /** @type {{ok: boolean, result?: unknown}} */ (value);
  }
  return { ok: true, result: value };
}

/**
 * @param {unknown} error
 * @returns {{ok: boolean, error?: string}}
 */
function asFailure(error) {
  return { ok: false, error: error instanceof Error ? error.message : 'checkpoint-failed' };
}

/**
 * @param {SnapshotService} snapshotService
 * @param {{label: string, description?: string}} options
 * @returns {{ok: boolean, error?: string, result?: unknown}}
 */
function createCheckpoint(snapshotService, options) {
  return createCheckpointManager(snapshotService).createCheckpoint(options);
}

module.exports = { createCheckpoint, createCheckpointManager };
