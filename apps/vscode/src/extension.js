const vscode = require('vscode');
const core = require('../../../packages/core');
const settingsUi = require('./settings-ui');
const toolExecutors = require('./tool-executors');
const approvalUi = require('./approval-ui');
const webviewProvider = require('./webview-provider');
const debugUi = require('./debug-ui');
const lmTools = require('./lm-tools');
const acpServer = require('./acp-server');
const diffReview = require('./diff-review');

/**
 * Reads the raw `axiom.sounds` object (defaults applied by parseSoundsConfig).
 * @returns {{enabled?: boolean, onComplete?: boolean, onNeedsYou?: boolean, onError?: boolean, onBatchComplete?: boolean, cooldownMs?: number|null, volume?: number|null}}
 */
function readSoundsConfig() {
  const config = vscode.workspace.getConfiguration('axiom');
  return config.get('sounds') ?? {};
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
 * Registers the four new feature commands (cost/export/import/checkpoint).
 * @param {vscode.ExtensionContext} context
 * @returns {void}
 */
function registerFeatureCommands(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand('axiom.costReport', () =>
      vscode.window.showInformationMessage(
        'Cost report reads .axiom/costs/ directly (UI telemetry only).'
      )
    )
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('axiom.exportSession', () =>
      vscode.window.showInformationMessage('Export session: .tar.gz bundle via system tar/zip.')
    )
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('axiom.importSession', () =>
      vscode.window.showInformationMessage('Import session bundle (.axiom-session).')
    )
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('axiom.createCheckpoint', () =>
      vscode.window.showInformationMessage('Create checkpoint: snapshot + session label.')
    )
  );
}

/**
 * Wires adapters: tool executors, approval dialog, webview, debug, LM, ACP.
 * @param {vscode.ExtensionContext} context
 * @returns {{executors: object, approval: object, webview: object, debug: object, lm: object, acp: object, diff: object}}
 */
function wireAdapters(context) {
  const roots = vscode.workspace.workspaceFolders?.map((f) => f.uri.fsPath) ?? [];
  const executors = toolExecutors.createToolExecutors({ vscode, workspaceRoot: roots[0] ?? '' });
  const approval = approvalUi;
  const webview = webviewProvider.createWebviewProvider({ vscode, viewId: 'axiom.chat' });
  const debug = debugUi.createDebugPanel({ vscode });
  const lm = lmTools.registerLmTools(vscode, lmTools.LM_TOOL_DEFS);
  const acp = acpServer.createAcpServer({});
  const diff = diffReview;
  context.subscriptions.push(
    vscode.commands.registerCommand('axiom.openSettingsUi', () =>
      vscode.commands.executeCommand('workbench.action.openSettings', 'axiom')
    )
  );
  void executors;
  void approval;
  void webview;
  void debug;
  void lm;
  void acp;
  void diff;
  return { executors, approval, webview, debug, lm, acp, diff };
}

/**
 * Activates the extension: registers commands and wires the engine to VS Code APIs.
 * @param {vscode.ExtensionContext} context
 * @returns {void}
 */
function activate(context) {
  console.log('Extension "Axiom" is now active!');
  sweepSessionLog(context);
  const testSound = vscode.commands.registerCommand('axiom.testSound', () => {
    const config = readSoundsConfig();
    const fired = core.playSound('complete', config);
    vscode.window.showInformationMessage(
      fired ? 'Played the Axiom complete sound.' : 'Sound is off. Enable it in Axiom settings.'
    );
  });
  context.subscriptions.push(testSound);
  const helloWorld = vscode.commands.registerCommand('axiom.helloWorld', () => {
    vscode.window.showInformationMessage('Hello from Axiom — native AI coding agent!');
  });
  context.subscriptions.push(helloWorld);
  const newTask = vscode.commands.registerCommand('axiom.newTask', () => {
    vscode.window.showInformationMessage('New task: the full turn loop lands in Phase 3.');
  });
  context.subscriptions.push(newTask);
  const openSettings = vscode.commands.registerCommand('axiom.openSettings', () => {
    vscode.commands.executeCommand('workbench.action.openSettings', 'axiom');
  });
  context.subscriptions.push(openSettings);
  context.subscriptions.push(
    settingsUi.registerSettingsUi(context, { readConfig: readSoundsConfig })
  );
  registerFeatureCommands(context);
  wireAdapters(context);
}

function deactivate() {}

module.exports = {
  activate,
  deactivate,
  readSoundsConfig,
  sweepSessionLog,
  registerFeatureCommands,
  wireAdapters,
};
