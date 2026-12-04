/**
 * Boss tool scenarios: all 6 executors + gate deny + unknown pass-through
 * + one-tool-per-turn. Fast, no LLM needed.
 */
const fs = require('node:fs');
const path = require('node:path');
const { createToolExecutors } = require('../apps/vscode/src/tool-executors');
const { createLoopCallModel } = require('../apps/vscode/src/chat-runtime-helpers');
/**
 * Runs every executor and gating scenario.
 * @param {Function} check - check(name, ok) collector.
 * @param {string} ws - Temp workspace root.
 * @param {any} mockVscode - Mock vscode (fs + terminal).
 * @returns {Promise<void>}
 */
async function runToolChecks(check, ws, mockVscode) {
  const ex = createToolExecutors({ vscode: mockVscode, workspaceRoot: ws });
  const txt = await ex.read_files({ path: 'a.js' });
  check('tool read_files', typeof txt === 'string' && txt.includes('wrong'));
  await ex.write_file({ path: 't1.txt', content: 'hi' });
  check('tool write_file', fs.readFileSync(path.join(ws, 't1.txt'), 'utf8').trim() === 'hi');
  await ex.edit_file({ path: 't1.txt', content: 'hi2' });
  check('tool edit_file', fs.readFileSync(path.join(ws, 't1.txt'), 'utf8').trim() === 'hi2');
  await ex.edit({ path: 't1.txt', content: 'hi3' });
  check('tool edit alias', fs.readFileSync(path.join(ws, 't1.txt'), 'utf8').trim() === 'hi3');
  const term = await ex.run_commands({ fileName: 'axiom' });
  check('tool run_commands', term.ok === true);
  const term2 = await ex.terminal({ fileName: 'axiom' });
  check('tool terminal', term2.ok === true);
  let threw = false;
  try {
    await ex.read_files({ path: 'nope.js' });
  } catch {
    threw = true;
  }
  check('tool read missing throws', threw === true);
  check('tool unknown undefined', typeof ex.nope !== 'function');
  /** @type {string[]} */
  const ran = [];
  /** @param {any} tc @returns {Promise<object>} */
  const runTool = async (tc) => {
    ran.push(tc.tool);
    return { ok: true };
  };
  const allowGate = { request: async () => ({ ok: true }) };
  let calls = 0;
  const grantRouter = {
    callModel: async () => {
      calls += 1;
      if (calls === 1)
        return {
          ok: true,
          text: '',
          toolCalls: [
            { id: 'c1', tool: 'read_files', input: { path: 'a.js' } },
            { id: 'c2', tool: 'write_file', input: { path: 'a.js', content: 'x' } },
          ],
        };
      return { ok: true, text: 'done', toolCalls: [] };
    },
  };
  const loop = createLoopCallModel({
    buildRouter: () => grantRouter,
    executors: { read_files: async () => {}, write_file: async () => {} },
    runTool,
    gate: allowGate,
    setLastModel: () => {},
  });
  await loop('doer', { messages: [], tools: ['read_files', 'write_file'] });
  check('tool one-per-turn', ran.length === 1 && ran[0] === 'read_files');
  ran.length = 0;
  const denyGate = { request: async () => ({ ok: false, error: 'denied:write_file' }) };
  const denyRouter = {
    callModel: async () => ({
      ok: true,
      text: '',
      toolCalls: [{ id: 'c1', tool: 'write_file', input: {} }],
    }),
  };
  const loopDeny = createLoopCallModel({
    buildRouter: () => denyRouter,
    executors: { write_file: async () => {} },
    runTool,
    gate: denyGate,
    setLastModel: () => {},
  });
  const outDeny = await loopDeny('doer', { messages: [], tools: ['write_file'] });
  check('tool gate deny blocks', outDeny.ok === false && ran.length === 0);
  const soloRouter = {
    callModel: async () => ({
      ok: true,
      text: 'x',
      toolCalls: [{ id: 'c9', tool: 'review_feedback', input: {} }],
    }),
  };
  const loopU = createLoopCallModel({
    buildRouter: () => soloRouter,
    executors: {},
    runTool,
    gate: allowGate,
    setLastModel: () => {},
  });
  const outU = await loopU('reviewer', { messages: [], tools: ['review_feedback'] });
  check('tool unknown pass-through', outU.ok === true && ran.length === 0);
}
module.exports = { runToolChecks };
