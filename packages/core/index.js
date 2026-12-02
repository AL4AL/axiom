/**
 * Core package entry point (pure JS, no `vscode` imports).
 * Wiring for Feature 17: sound player, approval gate, runtime hooks.
 */

const soundsModule = require('./sounds');
const approvalGateModule = require('./approval-gate');
const agentRuntimeModule = require('./agent-runtime');

module.exports = {
  SoundKinds: soundsModule.SoundKinds,
  createSoundPlayer: soundsModule.createSoundPlayer,
  parseSoundsConfig: soundsModule.parseSoundsConfig,
  playSound: soundsModule.playSound,
  resetCooldown: soundsModule.resetCooldown,
  createApprovalGate: approvalGateModule.createApprovalGate,
  createAgentRuntime: agentRuntimeModule.createAgentRuntime,
};
