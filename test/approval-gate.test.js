const assert = require('node:assert/strict');
const test = require('node:test');

const core = require('../packages/core');

/**
 * @returns {{calls: Array<{command: string, args: string[]}>, spawn: Function}}
 */
function makeMockSpawn() {
  /** @type {Array<{command: string, args: string[]}>} */
  const calls = [];
  /**
   * @param {string} command
   * @param {string[]} args
   * @returns {object}
   */
  function spawn(command, args) {
    calls.push({ command, args: [...args] });
    return { unref() {}, on() {} };
  }
  return { calls, spawn };
}

test('approval gate: request chimes needsYou when the dialog would show', async () => {
  core.resetCooldown();
  const mock = makeMockSpawn();
  const gate = core.createApprovalGate({ deps: { platform: 'darwin', spawn: mock.spawn } });
  const result = await gate.request({ tool: 'write_file', input: {} });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'approval-required');
  assert.equal(mock.calls.length, 1);
  assert.match(mock.calls[0].args.join(' '), /complete-axiom\.wav/);
});

test('approval gate: delegates to the injected resolver after chiming', async () => {
  core.resetCooldown();
  const mock = makeMockSpawn();
  let resolvedWith = null;
  const gate = core.createApprovalGate({
    deps: { platform: 'darwin', spawn: mock.spawn },
    /**
     * @param {{tool?: string, input?: object}} toolCall
     * @returns {Promise<object>}
     */
    resolve: async (toolCall) => {
      resolvedWith = toolCall.tool;
      return { ok: true, tool: toolCall.tool };
    },
  });
  const result = await gate.request({ tool: 'run_commands', input: {} });
  assert.equal(result.ok, true);
  assert.equal(resolvedWith, 'run_commands');
  assert.equal(mock.calls.length, 1);
});

test('approval gate: disabled sounds never spawn', async () => {
  const mock = makeMockSpawn();
  const gate = core.createApprovalGate({
    soundsConfig: { enabled: false },
    deps: { platform: 'darwin', spawn: mock.spawn },
  });
  await gate.request({ tool: 'write_file', input: {} });
  assert.equal(mock.calls.length, 0);
});
