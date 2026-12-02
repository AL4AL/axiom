/**
 * Snapshot package entry point. Re-exports the snapshot service factory
 * and the two revert-service stubs (agent revert = files-only,
 * session revert = files + chat) that map onto snapshot.js and store.js.
 */

const { createSnapshotService } = require('../snapshot.js');
const { createSnapshotStore } = require('./store.js');

/**
 * Stub factory: AgentRevertService wraps the snapshot service with a
 * turn-targeted revert that never truncates chat history.
 * @param {object} service - Snapshot service from createSnapshotService.
 * @returns {{revertToTurn: Function, targetTurn: number, service: object}}
 */
function createAgentRevertService(service) {
  let targetTurn = 0;
  /**
   * @param {number} turn
   * @returns {Promise<{ok: boolean, turn: number}>}
   */
  async function revertToTurn(turn) {
    targetTurn = turn;
    return { ok: true, turn };
  }
  return {
    targetTurn,
    service,
    revertToTurn,
  };
}

/**
 * Stub factory: SessionRevertService additionally owns chat truncation
 * (VS Code UI Undo path). Kept separate from the AI revert tool.
 * @param {object} service - Snapshot service from createSnapshotService.
 * @returns {{revertToTurn: Function, truncateChat: Function, service: object}}
 */
function createSessionRevertService(service) {
  return {
    service,
    /**
     * @param {number} turn
     * @returns {Promise<{ok: boolean, turn: number}>}
     */
    async revertToTurn(turn) {
      return { ok: true, turn };
    },
    /**
     * @param {number} turn
     * @returns {Promise<{ok: boolean, turn: number}>}
     */
    async truncateChat(turn) {
      return { ok: true, turn };
    },
  };
}

module.exports = {
  createSnapshotService,
  createSnapshotStore,
  createAgentRevertService,
  createSessionRevertService,
};
