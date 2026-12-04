const vscode = require('vscode');
const core = require('../../../packages/core');
const settingsUi = require('./settings-ui');
const { createModelSync } = require('./model-catalog');
const toolExecutors = require('./tool-executors');
const webviewProvider = require('./webview-provider');
const chatRuntime = require('./chat-runtime');
const featureCommands = require('./feature-commands');
const lmTools = require('./lm-tools');
const acpServer = require('./acp-server');
const logger = require('./logger');
const { createModeSync } = require('./mode-state');
/** @typedef {{thinkerModel?: string, doerModel?: string, reviewerModel?: string, searchMode?: string, cacheTtl?: string, activeProvider?: string, thinkerProvider?: string, reviewerProvider?: string, reviewerEnabled?: boolean, openrouterEnabled?: boolean, llamaCppEnabled?: boolean, ollamaEnabled?: boolean, openrouterBaseUrl?: string, llamaCppBaseUrl?: string, ollamaBaseUrl?: string, defaultAction?: string, mode?: string, thinkingLevel?: string}} ProvidersConfig */
/** @returns {{enabled?: boolean, onComplete?: boolean, onNeedsYou?: boolean, onError?: boolean, onBatchComplete?: boolean, cooldownMs?: number|null, volume?: number|null}} */
function readSoundsConfig() {
  const config = vscode.workspace.getConfiguration('axiom');
  return config.get('sounds') ?? {};
}
/** @returns {ProvidersConfig} */
function readProvidersConfig() {
  const config = vscode.workspace.getConfiguration('axiom');
  return config.get('providers') ?? {};
}
/** @returns {string} Default tool permission: 'ask' | 'auto' | 'deny'. */
function readDefaultAction() {
  const raw = readProvidersConfig().defaultAction;
  return raw === 'auto' ? 'auto' : raw === 'deny' ? 'deny' : 'ask';
}
/** @param {vscode.ExtensionContext} context @returns {void} */
function sweepSessionLog(context) {
  const storage = context?.storageUri?.fsPath;
  if (!storage) return;
  core.readLog(storage);
}
/** @returns {string} */
function workspaceRoot() {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
}
/** @param {vscode.ExtensionContext} context @param {{provider: any, badge: any, stacks: any, chat: any}} deps @returns {void} */
function registerFeatureCommands(context, deps) {
  const root = workspaceRoot();
  /** @type {Array<{id: string, run: (...args: any[]) => any}>} */
  const commands = [
    { id: 'axiom.costReport', run: () => featureCommands.reportCost(vscode, root, deps.badge) },
    { id: 'axiom.exportSession', run: () => featureCommands.exportSession(vscode, root) },
    { id: 'axiom.importSession', run: () => featureCommands.importSession(vscode, root) },
    { id: 'axiom.createCheckpoint', run: () => featureCommands.createCheckpoint(vscode, root) },
    { id: 'axiom.undo', run: () => featureCommands.undo(vscode, root, deps.stacks) },
    { id: 'axiom.redo', run: () => featureCommands.redo(vscode, root, deps.stacks) },
    {
      id: 'axiom.newTask',
      run: async () => {
        await vscode.commands.executeCommand('workbench.view.extension.axiom');
        await deps.chat.clear();
        await deps.provider.postMessage({ type: 'status', text: 'New task started' });
      },
    },
  ];
  for (const command of commands) {
    context.subscriptions.push(vscode.commands.registerCommand(command.id, command.run));
  }
}
/** @param {vscode.ExtensionContext} context @param {Record<string, Function>} executors @returns {void} */
function wireAdapters(context, executors) {
  const tools = Object.entries(executors).map(([name, execute]) => ({
    name,
    invoke: async (/** @type {object} */ input) => execute(input ?? {}),
  }));
  const registered = lmTools.registerLmTools(vscode, tools);
  context.subscriptions.push(...registered.disposables);
  attachAcpIfRequested();
}
/** @returns {void} */
function attachAcpIfRequested() {
  if (!process.argv.includes('--acp')) return;
  const readline = require('node:readline');
  const io = acpServer.createStdioHandler({
    write: (/** @type {string} */ text) => process.stdout.write(text),
  });
  const lineReader = readline.createInterface({ input: process.stdin, terminal: false });
  lineReader.on('line', (/** @type {string} */ line) => {
    void io.handleLine(line);
  });
}
/** @returns {{show: Function, info: Function}} */
function createLogChannel() {
  const log = logger.createAxiomLogger(vscode.window, { channelName: 'Axiom' });
  log.info('Extension "Axiom" is now active!');
  return log;
}
/** @param {string} type @param {{show: Function}} log @returns {Promise<void>} */
async function handleChatAction(type, log) {
  if (type === 'newTask') await vscode.commands.executeCommand('axiom.newTask');
  if (type === 'openSettings') await vscode.commands.executeCommand('axiom.openSettings');
  if (type === 'showLogs') log.show();
}
/** @param {vscode.ExtensionContext} context @returns {void} */
function activate(context) {
  const log = createLogChannel();
  context.subscriptions.push(vscode.commands.registerCommand('axiom.showLogs', () => log.show()));
  sweepSessionLog(context);
  const root = workspaceRoot();
  const executors = toolExecutors.createToolExecutors({ vscode, workspaceRoot: root });
  const stacks = featureCommands.createRevertStacks();
  const cp = require('node:child_process');
  const snapshot = core.createSnapshotService({
    spawnFn: /** @type {any} */ (featureCommands.gitSpawnFn(cp)),
    cwd: root,
  });
  async function onTurnStart() {
    const hash = await snapshot.track({ message: 'axiom turn' }).catch(() => null);
    if (hash) stacks.undoStack.push(hash);
  }
  /** @type {{runChat: Function, clear: Function, stop: Function, history: Array<object>} | null} */ let chat =
    null;
  /** @type {any} */
  let badgeRef = null;
  const modelSync = createModelSync({
    vscode,
    context,
    getProviders: readProvidersConfig,
    post: (/** @type {object} */ msg) => chatProvider.postMessage(msg),
  });
  const modeSync = createModeSync({
    vscode,
    getProviders: readProvidersConfig,
    post: (/** @type {object} */ msg) => chatProvider.postMessage(msg),
    getBadge: () => badgeRef,
    pushModels: () => modelSync.push(),
    onSelect: (/** @type {object} */ msg) => modelSync.handleMessage(msg),
  });
  const chatProvider = webviewProvider.createWebviewProvider({
    onChat: (/** @type {string} */ text) => /** @type {any} */ (chat).runChat(text),
    onAction: (/** @type {string} */ type) => handleChatAction(type, log),
    onStop: () => /** @type {any} */ (chat).stop(),
    onModel: (/** @type {{type?: string}} */ msg) => modeSync.handleModelMessage(msg),
    onResolve: () => void modeSync.syncAll(),
  });
  chat = chatRuntime.createChatRuntime({
    vscode,
    executors,
    readApiKey: modelSync.readApiKey,
    readModels: readProvidersConfig,
    readMode: modeSync.readMode,
    readSoundsConfig,
    readDefaultAction,
    onTurnStart,
    provider: chatProvider,
  });
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      'axiom.chat',
      /** @type {vscode.WebviewViewProvider} */ (/** @type {unknown} */ (chatProvider))
    )
  );
  const badge = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  badge.command = 'axiom.costReport';
  badge.text = 'Axiom: $0.00';
  badge.tooltip = 'View cost report';
  badgeRef = badge;
  context.subscriptions.push(badge);
  badge.show();
  modeSync.refreshBadge();
  registerFeatureCommands(context, { provider: chatProvider, badge, stacks, chat });
  registerBasicCommands(context);
  context.subscriptions.push(
    vscode.commands.registerCommand('axiom.setMode', () => modeSync.runSetMode())
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('axiom.setThinkingLevel', () => modeSync.runSetThinkingLevel())
  );
  context.subscriptions.push(
    settingsUi.registerSettingsUi(context, {
      readConfig: readSoundsConfig,
      readProvidersConfig,
      onProvidersChanged: () => void modeSync.syncAll(),
    })
  );
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('axiom.providers')) void modeSync.syncAll();
    })
  );
  wireAdapters(context, executors);
}
/** @param {vscode.ExtensionContext} context @returns {void} */
function registerBasicCommands(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand('axiom.testSound', () => {
      const fired = core.playSound('complete', readSoundsConfig());
      vscode.window.showInformationMessage(
        fired ? 'Played the Axiom complete sound.' : 'Sound is off. Enable it in Axiom settings.'
      );
    })
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('axiom.helloWorld', () => {
      vscode.window.showInformationMessage('Hello from Axiom — native AI coding agent!');
    })
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('axiom.openSettings', () => {
      vscode.commands.executeCommand('axiom.openSettingsUi');
    })
  );
}
function deactivate() {}
module.exports = {
  activate,
  createLogChannel,
  handleChatAction,
  deactivate,
  readSoundsConfig,
  readProvidersConfig,
  readDefaultAction,
  sweepSessionLog,
  registerFeatureCommands,
  wireAdapters,
  registerBasicCommands,
};
