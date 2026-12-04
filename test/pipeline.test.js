/**
 * High-level pipeline: user msg -> thinker splits (single-file specs) ->
 * spawned doers (doer model, stupid-safe: one tool/turn, <=8 tools, file:line
 * evidence) -> reviewer rejects with explicit suggestion -> doers redo ->
 * reviewer ok -> thinker announces complete.
 * TDD red: current does one doer, no announce.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createChatRuntime } = require('../apps/vscode/src/chat-runtime');
describe('high-level thinker/doer/reviewer pipeline', () => {
  it('spawns single-file doers, reviewer rejects then ok, thinker announces', async () => {
    /** @type {Array<any>} */
    const sent = [];
    const provider = {
      postMessage: async (/** @type {any} */ msg) => {
        sent.push(msg);
        return true;
      },
    };
    /** @type {string[]} */
    const events = [];
    const toolSeen = new Set();
    /** @type {Record<string, Function>} */
    const executors = {};
    for (const name of [
      'read_files',
      'write_file',
      'edit_file',
      'run_commands',
      'edit',
      'terminal',
    ]) {
      executors[name] = async (/** @type {object} */ input) => {
        toolSeen.add(name);
        events.push(`tool:${name}`);
        return { ok: true, path: /** @type {any} */ (input).path ?? 'x' };
      };
    }
    let thinkerCalls = 0;
    let reviewerCalls = 0;
    let doerSessions = 0;
    let sawFeedback = false;
    let reviewerSawEvidence = false;
    /** @type {Array<Array<string>>} */
    const sessionTools = [
      ['read_files', 'write_file'],
      ['read_files', 'write_file'],
      ['edit_file', 'run_commands'],
      ['read_files', 'terminal'],
    ];
    const chat = createChatRuntime({
      vscode: { window: { showQuickPick: async () => ({ value: 'allow' }) } },
      provider,
      executors,
      readApiKey: async () => 'sk-test',
      readModels: () => ({
        thinkerModel: 'thinker-model',
        doerModel: 'doer-model',
        reviewerModel: 'reviewer-model',
        reviewerEnabled: true,
      }),
      mode: 'code',
      callStream: async (/** @type {any} */ args) => {
        const model = args?.profile?.modelId ?? '';
        const msgs = /** @type {Array<any>} */ (args?.request?.messages ?? []);
        const prompt = msgs.map((m) => m.content ?? '').join(' ');
        if (model === 'thinker-model') {
          thinkerCalls += 1;
          events.push('thinker');
          assert.equal(args.profile.temperature, 0.7);
          if (thinkerCalls === 1) {
            return {
              ok: true,
              text: 'Plan:\nTASK 1: write a.js only\nTASK 2: write b.js only',
              toolCalls: [],
            };
          }
          return { ok: true, text: 'Job complete by thinker', toolCalls: [] };
        }
        if (model === 'reviewer-model') {
          reviewerCalls += 1;
          events.push('reviewer');
          assert.equal(args.profile.temperature, 0.5);
          if (/[a-z]+\.js:\d+/.test(prompt)) reviewerSawEvidence = true;
          if (reviewerCalls === 1) {
            return {
              ok: true,
              text: JSON.stringify({
                verdict: 'continue',
                unacceptedItems: [
                  { file: 'a.js', line: 1, issue: 'bad', suggestion: 'Fix a.js:1 add guard X' },
                ],
              }),
              toolCalls: [],
            };
          }
          return {
            ok: true,
            text: JSON.stringify({ verdict: 'done', unacceptedItems: [] }),
            toolCalls: [],
          };
        }
        assert.equal(model, 'doer-model', 'doers use doer model');
        assert.equal(args.profile.temperature, 0.1, 'doer temp 0.1 stupid-safe');
        const offered = /** @type {Array<any>} */ (args.request.tools ?? []).map((t) => t.name);
        assert.ok(offered.length <= 8, 'doer <=8 tools');
        assert.ok(!offered.includes('edit'), 'no edit duplicate for doer');
        events.push('doer');
        const toolTurns = msgs.filter((m) => m.role === 'tool').length;
        if (toolTurns === 0) doerSessions += 1;
        if (prompt.includes('add guard X')) sawFeedback = true;
        const isTask1 = prompt.includes('a.js only');
        const idx = Math.min(doerSessions - 1, sessionTools.length - 1);
        const seq = sessionTools[idx];
        if (toolTurns < seq.length) {
          const tool = seq[toolTurns];
          const file = isTask1 ? 'a.js' : 'b.js';
          const input =
            tool === 'run_commands'
              ? { command: 'npm test' }
              : tool === 'terminal'
                ? { fileName: 't' }
                : { path: file, content: 'x' };
          return {
            ok: true,
            text: '',
            toolCalls: [{ id: `c-${toolTurns}-${doerSessions}`, tool, input }],
          };
        }
        return { ok: true, text: `${isTask1 ? 'a.js' : 'b.js'}:1 done`, toolCalls: [] };
      },
    });
    const out = await chat.runChat('write two files');
    assert.equal(out.ok, true);
    assert.match(/** @type {string} */ (out.text), /complete/);
    assert.equal(thinkerCalls, 2);
    assert.equal(reviewerCalls, 2);
    assert.equal(doerSessions, 4, '2 doers x 2 attempts spawned');
    assert.ok(sawFeedback, 'redo got explicit suggestion');
    assert.ok(reviewerSawEvidence, 'reviewer saw file:line evidence');
    for (const name of ['read_files', 'write_file', 'edit_file', 'run_commands', 'terminal']) {
      assert.ok(toolSeen.has(name), `allowed tool used: ${name}`);
    }
    assert.ok(!toolSeen.has('edit'), 'forbidden edit never executed');
    const firstReviewer = events.indexOf('reviewer');
    const lastDoer = events.lastIndexOf('doer');
    const finalThinker = events.lastIndexOf('thinker');
    assert.ok(firstReviewer > 0 && lastDoer > firstReviewer && finalThinker > lastDoer);
    assert.ok(sent.some((msg) => msg.role === 'assistant' && /complete/.test(msg.text)));
    assert.equal(chat.history.length, 2);
  });
});
