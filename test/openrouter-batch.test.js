const assert = require('node:assert/strict');
const test = require('node:test');

const llm = require('../packages/llm');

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

test('batch: notifyComplete chimes batch once results are ready', () => {
  const core = require('../packages/core');
  core.resetCooldown();
  const mock = makeMockSpawn();
  const notifier = llm.createBatchNotifier({ deps: { platform: 'darwin', spawn: mock.spawn } });
  assert.equal(notifier.notifyComplete({ batchId: 'batch_1' }), true);
  assert.equal(mock.calls.length, 1);
  assert.match(mock.calls[0].args.join(' '), /complete-axiom\.wav/);
});

test('batch: disabled config never spawns', () => {
  const mock = makeMockSpawn();
  const notifier = llm.createBatchNotifier({
    soundsConfig: { enabled: false },
    deps: { platform: 'darwin', spawn: mock.spawn },
  });
  assert.equal(notifier.notifyComplete({}), false);
  assert.equal(mock.calls.length, 0);
});

test('batch: isBatchModel matches :batch and -batch suffixes', () => {
  assert.equal(llm.isBatchModel('anthropic/claude-sonnet-4:batch'), true);
  assert.equal(llm.isBatchModel('openai/gpt-5-batch'), true);
  assert.equal(llm.isBatchModel('anthropic/claude-sonnet-4'), false);
  assert.equal(llm.isBatchModel(''), false);
  assert.equal(llm.isBatchModel(undefined), false);
});
