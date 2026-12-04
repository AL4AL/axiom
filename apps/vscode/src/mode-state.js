/**
 * Mode + thinking-level sync (Kilo-style footer pickers ↔ settings ↔
 * status bar ↔ commands). Single source: `axiom.providers.mode` and
 * `axiom.providers.thinkingLevel`. Pure helpers + factory used by the
 * extension host; `vscode` is injected so this stays testable.
 */

const { ModeNames, listThinkingLevels } = require('../../../packages/orchestration/modes');
const { updateProvidersConfig } = require('./provider-catalog');

/**
 * Reads the active mode from a saved providers object.
 * @param {Record<string, unknown>} [cfg] - Saved `axiom.providers`.
 * @returns {string} Valid mode (default `code`).
 */
function readModeFrom(cfg) {
  const raw = cfg?.mode;
  return ModeNames.includes(/** @type {string} */ (raw)) ? /** @type {string} */ (raw) : 'code';
}

/**
 * Reads the thinking level (reasoning effort) from saved config.
 * @param {Record<string, unknown>} [cfg] - Saved `axiom.providers`.
 * @returns {string} Valid level (default `medium`).
 */
function readThinkingFrom(cfg) {
  const raw = cfg?.thinkingLevel;
  const levels = listThinkingLevels();
  return levels.includes(/** @type {string} */ (raw)) ? /** @type {string} */ (raw) : 'medium';
}

/**
 * Refreshes the status-bar badge from mode + thinking + model, keeping
 * any existing cost suffix (`$x.xx`) set by the cost report.
 * @param {any} badge - Status bar item.
 * @param {Record<string, unknown>} [cfg] - Saved `axiom.providers`.
 * @returns {void}
 */
function refreshBadge(badge, cfg) {
  const model = typeof cfg?.doerModel === 'string' && cfg.doerModel ? cfg.doerModel : 'gpt-4o-mini';
  const mode = readModeFrom(cfg);
  const thinking = readThinkingFrom(cfg);
  const cost = (String(badge.text ?? '').match(/\$[0-9.]+/) ?? ['$0.00'])[0];
  badge.text = `Axiom: ${mode} · ${thinking} · ${model} ${cost}`;
  badge.tooltip = `Mode ${mode}, thinking ${thinking}, model ${model} — click for cost report`;
}

/**
 * Creates the mode/thinking sync used by the extension host.
 * @param {{vscode?: any, getProviders?: Function, post?: Function, getBadge?: Function, pushModels?: Function, onSelect?: Function}} [deps] - Injected deps.
 * @returns {{readMode: Function, readThinkingLevel: Function, syncModeThinking: Function, handleModelMessage: Function, syncAll: Function, refreshBadge: Function, runSetMode: Function, runSetThinkingLevel: Function, persistMode: Function, persistThinking: Function}} Mode sync helpers.
 */
function createModeSync(deps) {
  const vscode = deps?.vscode;
  /** @returns {Record<string, unknown>} Saved providers object. */
  function getCfg() {
    return /** @type {Record<string, unknown>} */ (deps?.getProviders?.() ?? {});
  }
  /** @returns {string} Active mode. */
  function readMode() {
    return readModeFrom(getCfg());
  }
  /** @returns {string} Active thinking level. */
  function readThinkingLevel() {
    return readThinkingFrom(getCfg());
  }
  /** @returns {void} Refresh the status-bar badge. */
  function doRefreshBadge() {
    const badge = deps?.getBadge?.();
    if (badge) refreshBadge(badge, getCfg());
  }
  /** @returns {Promise<void>} Push the current mode/thinking to the webview. */
  async function syncModeThinking() {
    await deps?.post?.({ type: 'modeSync', mode: readMode(), thinkingLevel: readThinkingLevel() });
  }
  /** @param {string} mode Mode to persist. @returns {Promise<void>} */
  async function persistMode(mode) {
    if (!ModeNames.includes(mode)) return;
    await updateProvidersConfig(vscode, { mode });
  }
  /** @param {string} level Thinking level to persist. @returns {Promise<void>} */
  async function persistThinking(level) {
    if (!listThinkingLevels().includes(level)) return;
    await updateProvidersConfig(vscode, { thinkingLevel: level });
  }
  /** @returns {Promise<void>} Push models + mode/thinking + badge. */
  async function syncAll() {
    await deps?.pushModels?.();
    await syncModeThinking();
    doRefreshBadge();
  }
  /** @param {{type?: string, mode?: string, thinkingLevel?: string}} msg Webview message. @returns {Promise<void>} */
  async function handleModelMessage(msg) {
    if (msg.type === 'setMode' && typeof msg.mode === 'string') {
      await persistMode(msg.mode);
      await syncModeThinking();
      doRefreshBadge();
      return;
    }
    if (msg.type === 'setThinkingLevel' && typeof msg.thinkingLevel === 'string') {
      await persistThinking(msg.thinkingLevel);
      await syncModeThinking();
      doRefreshBadge();
      return;
    }
    await deps?.onSelect?.(msg);
    await syncModeThinking();
    doRefreshBadge();
  }
  /** @returns {Promise<void>} Command: pick mode via QuickPick. */
  async function runSetMode() {
    const pick = await vscode.window.showQuickPick(ModeNames, { placeHolder: 'Axiom mode' });
    if (pick) {
      await persistMode(pick);
      await syncModeThinking();
      doRefreshBadge();
    }
  }
  /** @returns {Promise<void>} Command: pick thinking level via QuickPick. */
  async function runSetThinkingLevel() {
    const pick = await vscode.window.showQuickPick(listThinkingLevels(), {
      placeHolder: 'Reasoning effort',
    });
    if (pick) {
      await persistThinking(pick);
      await syncModeThinking();
      doRefreshBadge();
    }
  }
  return {
    readMode,
    readThinkingLevel,
    syncModeThinking,
    handleModelMessage,
    syncAll,
    refreshBadge: doRefreshBadge,
    runSetMode,
    runSetThinkingLevel,
    persistMode,
    persistThinking,
  };
}

module.exports = {
  readModeFrom,
  readThinkingFrom,
  refreshBadge,
  createModeSync,
};
