const vscode = require('vscode');
const core = require('../../../packages/core');
const settingsUi = require('./settings-ui');

/**
 * Reads the raw `axiom.sounds` object (defaults applied by parseSoundsConfig).
 * @returns {{enabled?: boolean, onComplete?: boolean, onNeedsYou?: boolean, onError?: boolean, onBatchComplete?: boolean, cooldownMs?: number|null, volume?: number|null}}
 */
function readSoundsConfig() {
  const config = vscode.workspace.getConfiguration('axiom');
  return config.get('sounds') ?? {};
}

/**
 * Activates the extension: registers commands and wires the engine to VS Code APIs.
 * @param {vscode.ExtensionContext} context
 * @returns {void}
 */
function activate(context) {
  console.log('Extension "Axiom" is now active!');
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
}

function deactivate() {}

module.exports = { activate, deactivate, readSoundsConfig };
