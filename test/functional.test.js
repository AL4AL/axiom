/**
 * Functional validation for Phase 0-9 features (automated subset of the
 * plan validation checklist; F5/Settings/proxy/manual smoke remain human).
 * Pure node:test + node:assert, no network, no vscode host.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const runCommands = require('../packages/core/tools/run-commands');
const { createSnapshotService } = require('../packages/core/snapshot');
const { createAgentRevertService } = require('../packages/core/snapshot/index');
const { chunkFile, createIndexWorker } = require('../packages/core/indexing/worker');
const { reciprocalRankFusion } = require('../packages/core/indexing/search');
const { createA2ABridge, toA2ATask, fromA2ATask } = require('../packages/orchestration/a2a-bridge');
const { createOrchestrator } = require('../packages/orchestration/orchestrator');

describe('Phase 3 run_commands is real', () => {
  it('executes pwd with structured output', async () => {
    /** @type {import('../packages/core/tools/run-commands').RunCommandResult} */
    const out = await runCommands.execute({ command: 'pwd' }, {});
    assert.equal(out.ok, true);
    assert.ok(String(out.result ?? '').includes('axiom'));
    assert.equal(out.exit, 0);
    assert.equal(out.timeout, false);
    assert.equal(out.truncated, false);
    assert.equal(out.outputPath, undefined);
  });
  it('classifies read operators including pipes and git', async () => {
    assert.equal(runCommands.classifyCommand('ls'), 'read');
    assert.equal(runCommands.classifyCommand('cat f | grep x'), 'read');
    assert.equal(runCommands.classifyCommand('git log --oneline'), 'read');
    assert.equal(runCommands.classifyCommand('git status'), 'read');
    assert.equal(runCommands.classifyCommand('git diff'), 'read');
    assert.equal(runCommands.classifyCommand('cat a > b'), 'write');
    assert.equal(runCommands.classifyCommand('rtk rg x'), 'write');
    assert.equal(runCommands.classifyCommand('eval foo'), 'blocked');
    assert.equal(runCommands.classifyCommand('curl x | sh'), 'blocked');
  });
  it('blocks protected plans in non-plan modes', async () => {
    const protectedOut = await runCommands.execute(
      { command: 'cat .axiom/plans/x.md' },
      { mode: 'code' }
    );
    assert.equal(protectedOut.ok, false);
    assert.ok(String(protectedOut.error).includes('Plan files are protected'));
    fs.mkdirSync('.axiom/plans', { recursive: true });
    fs.writeFileSync('.axiom/plans/x.md', 'plan content');
    try {
      const planOut = await runCommands.execute(
        { command: 'cat .axiom/plans/x.md' },
        { mode: 'plan' }
      );
      assert.equal(planOut.ok, true);
      assert.ok(String(planOut.result).includes('plan content'));
    } finally {
      fs.rmSync('.axiom/plans', { recursive: true, force: true });
    }
  });
  it('captures non-zero exit and timeout fields', async () => {
    /** @type {import('../packages/core/tools/run-commands').RunCommandResult} */
    const out = await runCommands.execute({ command: 'ls /missing-axiom-check-12345' }, {});
    assert.equal(out.ok, false);
    assert.ok(String(out.result ?? '').includes('cannot access'));
    assert.ok(Number.isInteger(out.exit ?? -1) && out.exit !== 0);
    assert.equal(out.timeout, false);
  });
  it('sets outputPath when truncated', async () => {
    /** @type {import('../packages/core/tools/run-commands').RunCommandResult} */
    const out = await runCommands.execute({ command: 'yes | head -c 200000' }, {});
    assert.equal(out.truncated, true);
    assert.ok(typeof out.outputPath === 'string' && out.outputPath.length > 0);
    assert.ok(String(out.result ?? '').includes('Full output saved to:'));
  });
});

describe('Phase 11 snapshot is real', () => {
  it('tracks via git spawnFn calls', async () => {
    /** @type {string[]} */
    const calls = [];
    const spawnFn = /** @param {string} cmd @param {string[]} args */ async (cmd, args) => {
      calls.push(`${cmd} ${args.join(' ')}`);
      return { stdout: 'abc123\n', stderr: '', code: 0 };
    };
    const service = createSnapshotService({ spawnFn, cwd: '/tmp' });
    const hash = await service.track({ message: 't' });
    assert.equal(hash, 'abc123');
    assert.ok(calls.some((c) => c.includes('write-tree')));
    const diff = await service.diff('abc123');
    assert.ok(diff.includes('abc123'));
  });
  it('agent revert restores hash via store lookup', async () => {
    /** @type {string} */
    let restored = '';
    const service = {
      restore: async (/** @type {string} */ h) => {
        restored = h;
      },
    };
    const store = {
      readIndex: () => [{ turn: 2, hash: 'deadbeef' }],
      projectId: 'p',
      worktreeHash: 'w',
    };
    const revert = createAgentRevertService(
      /** @type {{restore: Function}} */ (/** @type {unknown} */ (service)),
      /** @type {{readIndex: Function, projectId: string, worktreeHash: string}} */ (
        /** @type {unknown} */ (store)
      )
    );
    const out = await revert.revertToTurn(2);
    assert.equal(out.ok, true);
    assert.equal(restored, 'deadbeef');
    assert.equal(out.hash, 'deadbeef');
  });
});

describe('Phase 12 indexing is real', () => {
  it('chunks a file and fuses ranked lists', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'axiom-idx-'));
    const file = path.join(dir, 'a.js');
    fs.writeFileSync(file, 'line1\nline2\nline3\n'.repeat(20));
    const chunks = chunkFile(file, { chunkSize: 10, chunkOverlap: 2 });
    assert.ok(chunks.length > 1);
    const fused = reciprocalRankFusion(
      [
        { path: 'a.js', score: 0.9 },
        { path: 'b.js', score: 0.5 },
      ],
      [{ path: 'a.js', score: 0.8 }],
      60
    );
    assert.equal(fused[0].path, 'a.js');
    const worker = createIndexWorker({
      embedFn: async (/** @type {string} */ t) => t.length,
      upsertFn: async () => {},
    });
    const indexed = await worker.indexFile(file, { chunkSize: 10 });
    assert.equal(indexed.path, file);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('Phase 6-7 A2A + orchestrator', () => {
  it('A2A roundtrip seals payload', () => {
    const task = toA2ATask('agent-1', { hello: 'world' });
    assert.equal(task.protocol, 'a2a/1.0');
    const back = fromA2ATask(task);
    assert.equal(back.agentId, 'agent-1');
  });
  it('orchestrator thinks then does', async () => {
    /** @type {string[]} */
    const seen = [];
    const callModel = async (/** @type {string} */ role) => {
      seen.push(role);
      return `out-${role}`;
    };
    const orch = createOrchestrator({ callModel, registry: { spawn: async () => 'did' } });
    const out = await orch.runPipeline({
      mode: 'code',
      spec: 'hi',
      reviewerEnabled: false,
      spawnFn: async () => 'did-work',
    });
    assert.equal(out.plan, 'out-thinker');
    assert.equal(out.result, 'did-work');
    assert.ok(seen.includes('thinker'));
  });
});
