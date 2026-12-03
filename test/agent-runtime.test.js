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

test('agent runtime: run delegates to executor and chimes complete on success', async () => {
  core.resetCooldown();
  const mock = makeMockSpawn();
  const runtime = core.createAgentRuntime({ deps: { platform: 'darwin', spawn: mock.spawn } });
  let executed = false;
  const result = await runtime.run(async () => {
    executed = true;
    return { ok: true };
  });
  assert.equal(executed, true);
  assert.deepEqual(result, { ok: true });
  assert.equal(mock.calls.length, 1);
  assert.match(mock.calls[0].args.join(' '), /complete-axiom\.wav/);
});

test('agent runtime: parked failure chimes error, not complete', async () => {
  core.resetCooldown();
  const mock = makeMockSpawn();
  const runtime = core.createAgentRuntime({ deps: { platform: 'darwin', spawn: mock.spawn } });
  const result = /** @type {Record<string, unknown>} */ (
    await runtime.run(async () => ({ ok: false, parked: true }))
  );
  assert.equal(result.ok, false);
  assert.equal(mock.calls.length, 1);
  assert.match(mock.calls[0].args.join(' '), /complete-axiom\.wav/);
});

test('agent runtime: thrown interrupt is swallowed as { ok: false } and chimes error', async () => {
  core.resetCooldown();
  const mock = makeMockSpawn();
  const runtime = core.createAgentRuntime({ deps: { platform: 'darwin', spawn: mock.spawn } });
  /**
   * @returns {Promise<object>}
   */
  async function exploding() {
    throw new Error('crash');
  }
  const result = /** @type {Record<string, unknown>} */ (await runtime.run(exploding));
  assert.equal(result.ok, false);
  assert.equal(mock.calls.length, 1);
  assert.match(mock.calls[0].args.join(' '), /complete-axiom\.wav/);
});

test('agent runtime: complete() and fail() fire directly', () => {
  core.resetCooldown();
  const mock = makeMockSpawn();
  const runtime = core.createAgentRuntime({
    soundsConfig: { cooldownMs: null },
    deps: { platform: 'darwin', spawn: mock.spawn },
  });
  assert.equal(runtime.complete(), true);
  assert.equal(runtime.fail(), true);
  assert.equal(mock.calls.length, 2);
});
