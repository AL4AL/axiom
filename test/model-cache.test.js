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
      assert.equal(posted.length, 1);
      suffix = 'v2';
      cfg = { doerModel: 'llama-v1', activeProvider: 'llamaCpp', llamaCppEnabled: true };
      await sync.push();
      assert.equal(posted.length, 3);
      assert.equal(posted[1].groups[0].models[0].id, 'llama-v1');
      assert.equal(posted[1].active.doer.modelId, 'llama-v1');
      assert.equal(posted[2].groups[0].models[0].id, 'llama-v2');
      assert.equal(posted[2].active.doer.modelId, 'llama-v1');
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
