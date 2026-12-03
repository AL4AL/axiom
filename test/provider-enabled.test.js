/**
 * Provider enable/disable: only Ollama on by default, disabled providers
 * leave the chat catalog, and providers writes merge as one object.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { buildModelCatalog } = require('../apps/vscode/src/model-catalog');

/**
 * @param {string[]} ids
 * @returns {{fetch: Function}}
 */
function stubModelsFetch(ids) {
  return {
    fetch: async () => ({
      ok: true,
      status: 200,
      async json() {
        return { data: ids.map((id) => ({ id })) };
      },
    }),
  };
}

describe('provider enable/disable', () => {
  it('only Ollama is enabled by default; explicit flags win', async () => {
    const { isProviderEnabled } = require('../apps/vscode/src/provider-catalog');
    assert.equal(isProviderEnabled('ollama', {}), true);
    assert.equal(isProviderEnabled('openrouter', {}), false);
    assert.equal(isProviderEnabled('llamaCpp', {}), false);
    assert.equal(isProviderEnabled('openrouter', { openrouterEnabled: true }), true);
    assert.equal(isProviderEnabled('ollama', { ollamaEnabled: false }), false);
  });

  it('catalog skips disabled providers even when reachable', async () => {
    const catalog = await buildModelCatalog({
      getProviders: () => ({
        openrouterEnabled: true,
        llamaCppEnabled: false,
        ollamaEnabled: false,
      }),
      getSecret: async () => 'sk-or-x',
      fetchImpl: stubModelsFetch(['m']).fetch,
    });
    assert.deepEqual(
      catalog.groups.map((g) => g.provider),
      ['openrouter']
    );
  });

  it('providers pane has a switch per card; off cards disable their controls', () => {
    const { renderProvidersPane } = require('../apps/vscode/src/providers-pane');
    const html = renderProvidersPane({}, {});
    for (const id of ['openrouter', 'llamaCpp', 'ollama']) {
      assert.match(html, new RegExp(`id="enabled-${id}"`));
    }
    assert.match(html, /id="enabled-ollama" checked/);
    assert.match(html, /id="enabled-openrouter"(?! checked)/);
    assert.match(html, /id="save-openrouter" disabled/);
    assert.match(html, /id="save-ollama"(?! disabled)/);
    const on = renderProvidersPane({ openrouterEnabled: true }, {});
    assert.match(on, /id="enabled-openrouter" checked/);
    assert.match(on, /id="save-openrouter"(?! disabled)/);
  });

  it('merge-writes axiom.providers as one object', async () => {
    const { updateProvidersConfig } = require('../apps/vscode/src/provider-catalog');
    /** @type {Array<[string, unknown]>} */
    const writes = [];
    const vscode = {
      workspace: {
        getConfiguration: (/** @type {string} */ section) => {
          assert.equal(section, 'axiom');
          return {
            get: () => ({ doerModel: 'old' }),
            update: async (/** @type {string} */ key, /** @type {unknown} */ value) =>
              writes.push([key, value]),
          };
        },
      },
      ConfigurationTarget: { Global: 1 },
    };
    await updateProvidersConfig(vscode, { llamaCppBaseUrl: 'http://localhost:8080/v1' });
    assert.deepEqual(writes, [
      ['providers', { doerModel: 'old', llamaCppBaseUrl: 'http://localhost:8080/v1' }],
    ]);
  });
});
