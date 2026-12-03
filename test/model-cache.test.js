/**
 * Model list caching (chat selectors stay warm across panel switches):
 * - model sync serves the last good catalog before the background refresh
 * - the fresh active selection wins, so a user pick is never reverted
 * - the chat webview retains its DOM and restores lists from vscode state
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

describe('model sync cache', () => {
  it('serves cache first, refreshes in background, keeps the new pick', async () => {
    const { createModelSync } = require('../apps/vscode/src/model-catalog');
    /** @type {Array<any>} */
    const posted = [];
    let suffix = 'v1';
    /** @type {Record<string, unknown>} */
    let cfg = { llamaCppEnabled: true };
    const oldFetch = globalThis.fetch;
    globalThis.fetch = /** @type {any} */ (
      async (/** @type {string} */ url) => ({
        ok: true,
        status: 200,
        async json() {
          return { data: [{ id: (url.includes('8080') ? 'llama-' : 'ollama-') + suffix }] };
        },
      })
    );
    try {
      const sync = createModelSync({
        vscode: {},
        context: { secrets: { get: async () => '', store: async () => {} } },
        getProviders: () => cfg,
        post: async (/** @type {any} */ msg) => {
          posted.push(msg);
        },
      });
      await sync.push();
      const catalogs = () => posted.filter((msg) => msg.type === 'models');
      assert.equal(catalogs().length, 1);
      suffix = 'v2';
      cfg = { doerModel: 'llama-v1', activeProvider: 'llamaCpp', llamaCppEnabled: true };
      await sync.push();
      assert.equal(catalogs().length, 3);
      assert.equal(catalogs()[1].groups[0].models[0].id, 'llama-v1');
      assert.equal(catalogs()[1].active.doer.modelId, 'llama-v1');
      assert.equal(catalogs()[2].groups[0].models[0].id, 'llama-v2');
      assert.equal(catalogs()[2].active.doer.modelId, 'llama-v1');
    } finally {
      globalThis.fetch = oldFetch;
    }
  });

  it('reports fetch start and elapsed completion for OpenRouter', async () => {
    const { createModelSync } = require('../apps/vscode/src/model-catalog');
    /** @type {Array<any>} */
    const posted = [];
    /** @type {(value: any) => void} */
    let finishFetch = () => {};
    /** @type {() => void} */
    let markStarted = () => {};
    const requestStarted = new Promise((resolve) => {
      markStarted = () => resolve(undefined);
    });
    const oldFetch = globalThis.fetch;
    globalThis.fetch = /** @type {any} */ (
      async () =>
        new Promise((resolve) => {
          finishFetch = resolve;
          markStarted();
        })
    );
    try {
      const sync = createModelSync({
        context: { secrets: { get: async () => 'sk-or-x', store: async () => {} } },
        getProviders: () => ({
          openrouterEnabled: true,
          llamaCppEnabled: false,
          ollamaEnabled: false,
        }),
        post: async (/** @type {any} */ msg) => posted.push(msg),
      });
      const pending = sync.push();
      await requestStarted;
      const active = posted.filter((msg) => msg.type === 'modelsLoading' && msg.active);
      assert.ok(active.length >= 2);
      assert.ok(active.some((msg) => msg.providers.includes('openrouter')));
      finishFetch({
        ok: true,
        async json() {
          return { data: [{ id: 'openai/gpt-4o' }] };
        },
      });
      await pending;
      const complete = posted.find((msg) => msg.type === 'modelsLoading' && !msg.active);
      assert.ok(complete);
      assert.ok(complete.elapsedMs >= 0);
      assert.equal(complete.modelCount, 1);
      assert.deepEqual(complete.providers, ['openrouter']);
    } finally {
      globalThis.fetch = oldFetch;
    }
  });
});

describe('chat webview retention', () => {
  it('retains context when hidden and restores the list from state', () => {
    const { createWebviewProvider, buildChatHtml } = require('../apps/vscode/src/webview-provider');
    const provider = createWebviewProvider({ onResolve: () => {} });
    /** @type {any} */
    const webview = { options: {}, html: '', onDidReceiveMessage: () => {} };
    provider.resolveWebviewView({ webview });
    assert.equal(webview.options.retainContextWhenHidden, true);
    const html = buildChatHtml({ nonce: 'n' });
    assert.match(html, /getState/);
    assert.match(html, /saved\)/);
    assert.match(html, /\(saved\)/);
  });
});
