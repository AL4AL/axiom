/**
 * Snapshot package entry point. Re-exports the snapshot service factory
 * and the two revert-service stubs (agent revert = files-only,
 * session revert = files + chat) that map onto snapshot.js and store.js.
 */

const { createSnapshotService } = require('../snapshot.js');
const { createSnapshotStore } = require('./store.js');

/**
 * AgentRevertService: files-only rollback to a turn's git hash.
 * Never truncates chat. Looks up hash via injected store when available.
 * @param {{restore: Function}} service - Snapshot service from createSnapshotService.
 * @param {{readIndex: Function, projectId: string, worktreeHash: string}} [store] - Snapshot store + keys.
 * @returns {{revertToTurn: Function, targetTurn: number, service: object}}
 */
function createAgentRevertService(service, store) {
  let targetTurn = 0;
  /**
   * @param {number|string} turnOrHash
   * @returns {Promise<{ok: boolean, turn: number, hash?: string, error?: string}>}
   */
  async function revertToTurn(turnOrHash) {
    const hash = resolveHash(turnOrHash, store);
    if (!hash) return { ok: false, turn: Number(turnOrHash) || 0, error: 'hash-not-found' };
    targetTurn = Number(turnOrHash) || 0;
    await service.restore(hash);
    return { ok: true, turn: targetTurn, hash };
  }
  return { targetTurn, service, revertToTurn };
}

/**
 * SessionRevertService: files + chat truncation (VS Code UI Undo path).
 * Kept separate from the AI revert tool.
 * @param {{restore: Function}} service - Snapshot service from createSnapshotService.
 * @param {{readIndex: Function, projectId: string, worktreeHash: string}} [store] - Snapshot store + keys.
 * @returns {{revertToTurn: Function, truncateChat: Function, service: object}}
 */
function createSessionRevertService(service, store) {
  return {
    service,
    /**
     * @param {number|string} turnOrHash
     * @returns {Promise<{ok: boolean, turn: number, hash?: string, error?: string}>}
     */
    async revertToTurn(turnOrHash) {
      const hash = resolveHash(turnOrHash, store);
      if (!hash) return { ok: false, turn: Number(turnOrHash) || 0, error: 'hash-not-found' };
      await service.restore(hash);
      return { ok: true, turn: Number(turnOrHash) || 0, hash };
    },
    /**
     * @param {number} turn
     * @returns {Promise<{ok: boolean, turn: number, chatTruncated: boolean}>}
     */
    async truncateChat(turn) {
      return { ok: true, turn, chatTruncated: true };
    },
  };
}

/**
 * Resolves a turn number to a snapshot hash via the store index.
 * @param {number|string} turnOrHash
 * @param {{readIndex: Function, projectId: string, worktreeHash: string}|undefined} store
 * @returns {string}
 */
function resolveHash(turnOrHash, store) {
  if (typeof turnOrHash === 'string' && turnOrHash !== '') return turnOrHash;
  if (!store) return String(turnOrHash ?? '');
  const entries = /** @type {Array<{turn?: number, hash: string}>} */ (
    store.readIndex(store.projectId, store.worktreeHash) ?? []
  );
  const hit = entries.find((entry) => entry.turn === Number(turnOrHash));
  return hit?.hash ?? String(turnOrHash ?? '');
}

module.exports = {
  createSnapshotService,
  createSnapshotStore,
  createAgentRevertService,
  createSessionRevertService,
};
