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

/** @typedef {{thinkerModel?: string, doerModel?: string, reviewerModel?: string, searchMode?: string, cacheTtl?: string, activeProvider?: string, thinkerProvider?: string, reviewerProvider?: string, reviewerEnabled?: boolean, openrouterEnabled?: boolean, llamaCppEnabled?: boolean, ollamaEnabled?: boolean, openrouterBaseUrl?: string, llamaCppBaseUrl?: string, ollamaBaseUrl?: string}} ProvidersConfig */

/**
 * Reads the raw `axiom.sounds` object (defaults applied by parseSoundsConfig).
 * @returns {{enabled?: boolean, onComplete?: boolean, onNeedsYou?: boolean, onError?: boolean, onBatchComplete?: boolean, cooldownMs?: number|null, volume?: number|null}}
 */
function readSoundsConfig() {
  const config = vscode.workspace.getConfiguration('axiom');
  return config.get('sounds') ?? {};
}

/**
 * Reads role model mapping from `axiom.providers` settings.
 * @returns {ProvidersConfig}
 */
function readProvidersConfig() {
  const config = vscode.workspace.getConfiguration('axiom');
  return config.get('providers') ?? {};
}

/**
 * Totally orders startup: repair events.jsonl FIRST, then provider/webview init.
 * @param {vscode.ExtensionContext} context
 * @returns {void}
 */
function sweepSessionLog(context) {
  const storage = context?.storageUri?.fsPath;
  if (!storage) return;
  core.readLog(storage);
}

/**
 * @returns {string} First workspace folder, or empty.
 */
function workspaceRoot() {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
}

/**
 * Registers the real feature commands (cost/export/import/checkpoint/
 * undo/redo/new task). All delegate to core implementations.
 * @param {vscode.ExtensionContext} context
 * @param {{provider: any, badge: any, stacks: any, chat: any}} deps
 * @returns {void}
 */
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

/**
 * Wires LM tools + ACP stdio (when launched with --acp) into subscriptions.
 * @param {vscode.ExtensionContext} context
 * @param {Record<string, Function>} executors - Tool executors for LM invoke.
 * @returns {void}
 */
function wireAdapters(context, executors) {
  const tools = Object.entries(executors).map(([name, execute]) => ({
    name,
    invoke: async (/** @type {object} */ input) => execute(input ?? {}),
  }));
  const registered = lmTools.registerLmTools(vscode, tools);
  context.subscriptions.push(...registered.disposables);
  attachAcpIfRequested();
}

/**
 * Attaches the ACP stdio handler to process stdin/stdout when launched
 * with `--acp` (editor interop). No-op in the normal extension host.
 * @returns {void}
 */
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

/**
 * Creates the axiom output/log channel (Output + LogOutputChannel).
 * @returns {{show: Function, info: Function}} Logger facade.
 */
function createLogChannel() {
  const log = logger.createAxiomLogger(vscode.window, { channelName: 'Axiom' });
  log.info('Extension "Axiom" is now active!');
  return log;
}

/**
 * Handles chat view actions posted from the webview (legacy compat).
 * @param {string} type - Action type (newTask/openSettings/showLogs).
 * @param {{show: Function}} log - Logger facade.
 * @returns {Promise<void>} Completion.
 */
async function handleChatAction(type, log) {
  if (type === 'newTask') await vscode.commands.executeCommand('axiom.newTask');
  if (type === 'openSettings') await vscode.commands.executeCommand('axiom.openSettings');
  if (type === 'showLogs') log.show();
}

/**
 * Activates the extension: registers commands and wires the engine to VS Code APIs.
 * @param {vscode.ExtensionContext} context
 * @returns {void}
 */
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
  /** @type {{runChat: Function, clear: Function, history: Array<object>} | null} */ let chat =
    null;
  const modelSync = createModelSync({
    vscode,
    context,
    getProviders: readProvidersConfig,
    post: (/** @type {object} */ msg) => chatProvider.postMessage(msg),
  });
  const chatProvider = webviewProvider.createWebviewProvider({
    onChat: (/** @type {string} */ text) => /** @type {any} */ (chat).runChat(text),
    onAction: (/** @type {string} */ type) => handleChatAction(type, log),
    onModel: (/** @type {{type?: string}} */ msg) => modelSync.handleMessage(msg),
    onResolve: () => void modelSync.push(),
  });
  chat = chatRuntime.createChatRuntime({
    vscode,
    executors,
    readApiKey: modelSync.readApiKey,
    readModels: readProvidersConfig,
    readSoundsConfig,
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
  context.subscriptions.push(badge);
  badge.show();
  registerFeatureCommands(context, { provider: chatProvider, badge, stacks, chat });
  registerBasicCommands(context);
  context.subscriptions.push(
    settingsUi.registerSettingsUi(context, {
      readConfig: readSoundsConfig,
      readProvidersConfig,
      onProvidersChanged: () => void modelSync.push(),
    })
  );
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('axiom.providers')) void modelSync.push();
    })
  );
  wireAdapters(context, executors);
}

/**
 * Registers hello-world, sound test, and native settings commands.
 * @param {vscode.ExtensionContext} context
 * @returns {void}
 */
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
  sweepSessionLog,
  registerFeatureCommands,
  wireAdapters,
  registerBasicCommands,
};
