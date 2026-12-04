/**
 * Orchestration package entry point (pure JS, no `vscode` imports).
 * Exports roles, mode configs, the orchestrator, the A2A bridge and guides.
 */

const roles = require('./roles');
const modes = require('./modes');
const orchestrator = require('./orchestrator');
const a2a = require('./a2a-bridge');
const guide = require('./debug-guide');
const reviewer = require('./reviewer-capabilities');

module.exports = {
  THINKER_PROMPT: roles.THINKER_PROMPT,
  DOER_PROMPT: roles.DOER_PROMPT,
  REVIEWER_PROMPT: roles.REVIEWER_PROMPT,
  ROLE_CONTRACTS: roles.ROLE_CONTRACTS,
  RoleNames: roles.RoleNames,
  createRoleContract: roles.createRoleContract,
  listRoles: roles.listRoles,
  roles,
  ModeConfigs: modes.ModeConfigs,
  ModeNames: modes.ModeNames,
  ThinkingLevels: modes.ThinkingLevels,
  isThinkingLevel: modes.isThinkingLevel,
  thinkingEffort: modes.thinkingEffort,
  listThinkingLevels: modes.listThinkingLevels,
  writeByMode: modes.writeByMode,
  getModeConfig: modes.getModeConfig,
  listModes: modes.listModes,
  modeAllowsWrites: modes.modeAllowsWrites,
  createOrchestrator: orchestrator.createOrchestrator,
  Orchestrator: orchestrator.Orchestrator,
  MaxDebugAttempts: orchestrator.MaxDebugAttempts,
  OrchestratorApi: { createOrchestrator: orchestrator.createOrchestrator },
  A2A_PROTOCOL: a2a.A2A_PROTOCOL,
  toA2ATask: a2a.toA2ATask,
  fromA2ATask: a2a.fromA2ATask,
  createA2ABridge: a2a.createA2ABridge,
  buildDebugGuide: guide.buildDebugGuide,
  REVIEWER_CAPABILITIES: reviewer.REVIEWER_CAPABILITIES,
  getReviewerCapabilities: reviewer.getReviewerCapabilities,
};
