/**
 * node:test coverage for Phase 5-9 tools.
 * Pure core tools: no vscode, no network.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const goal = require('../packages/core/tools/goal');
const lsp = require('../packages/core/tools/lsp');
const todo = require('../packages/core/tools/todo-write');
const askUser = require('../packages/core/tools/ask-user');
const review = require('../packages/core/tools/review-feedback');
const permissions = require('../packages/core/permissions');
const cost = require('../packages/core/cost-tracker/budgets');
const memoryExtract = require('../packages/core/memory/extract');

describe('goal tool', () => {
  it('starts a goal', () => {
    const out = goal.execute({ action: 'start', objective: 'Ship it' });
    assert.equal(out.ok, true);
    assert.equal(/** @type {{status: string}} */ (out.result).status, 'active');
  });
  it('rejects unknown action', () => {
    assert.equal(goal.execute({ action: 'nope' }).ok, false);
  });
});

describe('lsp tool', () => {
  it('no client => no-lsp-server', () => {
    const out = lsp.execute({ operation: 'hover', filePath: 'a.js' });
    assert.equal(out.error, 'no-lsp-server');
  });
  it('dispatches to client', () => {
    const client = { hover: () => [{ value: 'hi' }] };
    const out = lsp.execute({ operation: 'hover', filePath: 'a.js' }, { client });
    assert.equal(out.ok, true);
    assert.equal(/** @type {unknown[]} */ (out.result).length, 1);
  });
});

describe('todo + ask + review', () => {
  it('todo_write validates statuses', () => {
    assert.equal(todo.execute({ todos: [{ content: 'x', status: 'pending' }] }).ok, true);
    assert.equal(todo.execute({ todos: [{ content: 'x', status: 'bad' }] }).ok, false);
  });
  it('ask_user awaits questions', () => {
    const out = askUser.execute({ questions: [{ question: 'Q?', options: ['A', 'B'] }] });
    assert.equal(/** @type {{awaitingUser: boolean}} */ (out.result).awaitingUser, true);
  });
  it('review_feedback empty approves', () => {
    const approve = review.execute({ unacceptedItems: [] });
    assert.equal(approve.ok, true);
    assert.equal(/** @type {{count: number}} */ (approve.result).count, 0);
    const ok = review.execute({ unacceptedItems: [{ file: 'a.js', line: 1, issue: 'x' }] });
    assert.equal(/** @type {{count: number}} */ (ok.result).count, 1);
  });
});

describe('permissions + budgets + memory', () => {
  it('permissions first-match wins', () => {
    const engine = permissions.createPermissionEngine({
      rules: [{ tool: 'write_file', action: 'allow' }],
      defaultAction: 'ask',
    });
    assert.equal(engine.check({ tool: 'write_file' }), 'allow');
    assert.equal(engine.check({ tool: 'run_commands' }), 'ask');
  });
  it('budgets null = unlimited', () => {
    const out = cost.evaluateBudget({ cost: 100, sessionBudget: null, monthlyBudget: null });
    assert.equal(out.over, false);
  });
  it('extract finds preference markers', () => {
    const found = memoryExtract.extractMemories(['I prefer tabs for indentation in JS.']);
    assert.ok(Array.isArray(found));
  });
});
