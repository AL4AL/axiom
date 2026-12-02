/**
 * Core package entry point (pure JS, no `vscode` imports).
 */

const soundsModule = require('./sounds');
const approvalGateModule = require('./approval-gate');
const agentRuntimeModule = require('./agent-runtime');
const eventsModule = require('./events');
const agentModule = require('./agent');
const agentsMdModule = require('./agents-md');
const toolsModule = require('./tools');
const contextModule = require('./context-manager');
const eventLogModule = require('./event-log');
const registryModule = require('./registry');
const aguiModule = require('./agui-emitter');
const attachmentsModule = require('./attachments');
const checkpointModule = require('./checkpoint');
const costModule = require('./cost-tracker');
const budgetsModule = require('./cost-tracker/budgets');
const memoryModule = require('./memory');
const permissionsModule = require('./permissions');
const projectRulesModule = require('./project-rules');
const snapshotModule = require('./snapshot/index');
const worktreesModule = require('./worktrees');

module.exports = {
  EventTypes: eventsModule.EventTypes,
  HistoryTypes: eventsModule.HistoryTypes,
  deriveHistory: eventsModule.deriveHistory,
  isHistoryType: eventsModule.isHistoryType,
  splitJsonl: eventsModule.splitJsonl,
  RequiredKeys: agentModule.RequiredKeys,
  validateAgentConfig: agentModule.validateAgentConfig,
  inheritForChild: agentModule.inheritForChild,
  normalizeBudget: agentModule.normalizeBudget,
  initialState: agentModule.initialState,
  parseAgentsMd: agentsMdModule.parseAgentsMd,
  extractSections: agentsMdModule.extractSections,
  findTool: toolsModule.findTool,
  hasTool: toolsModule.hasTool,
  toModelTools: toolsModule.toModelTools,
  fingerprint: toolsModule.fingerprint,
  truncateText: toolsModule.truncateText,
  truncateHeadTail: toolsModule.truncateHeadTail,
  shouldCompact: contextModule.shouldCompact,
  shapeHistory: contextModule.shape,
  saveArchive: contextModule.saveArchive,
  expandPlaceholders: contextModule.expandPlaceholders,
  countTokens: contextModule.countTokens,
  appendEvent: eventLogModule.appendEvent,
  readLog: eventLogModule.readLog,
  truncateTail: eventLogModule.truncateTail,
  createRegistry: registryModule.createRegistry,
  createAguiEmitter: aguiModule.createAguiEmitter,
  sniffMime: attachmentsModule.sniffMime,
  validateAttachments: attachmentsModule.validateAttachments,
  writeMediaFile: attachmentsModule.writeMediaFile,
  buildPlaceholder: attachmentsModule.buildPlaceholder,
  createCheckpointManager: checkpointModule.createCheckpointManager,
  createCheckpoint: checkpointModule.createCheckpoint,
  createCostTracker: costModule.createCostTracker,
  evaluateBudget: budgetsModule.evaluateBudget,
  shouldHardStop: budgetsModule.shouldHardStop,
  createMemoryStore: memoryModule.createMemoryStore,
  createPermissionEngine: permissionsModule.createPermissionEngine,
  globMatch: permissionsModule.globMatch,
  parseProjectRules: projectRulesModule.parseProjectRules,
  mergeByPriority: projectRulesModule.mergeByPriority,
  extractCommands: projectRulesModule.extractCommands,
  createSnapshotService: snapshotModule.createSnapshotService,
  createAgentRevertService: snapshotModule.createAgentRevertService,
  createSessionRevertService: snapshotModule.createSessionRevertService,
  allocateWorktree: worktreesModule.allocate,
  removeWorktree: worktreesModule.remove,
  listWorktrees: worktreesModule.listWorktrees,
  SoundKinds: soundsModule.SoundKinds,
  createSoundPlayer: soundsModule.createSoundPlayer,
  parseSoundsConfig: soundsModule.parseSoundsConfig,
  playSound: soundsModule.playSound,
  resetCooldown: soundsModule.resetCooldown,
  createApprovalGate: approvalGateModule.createApprovalGate,
  createAgentRuntime: agentRuntimeModule.createAgentRuntime,
};
