/**
 * Multi-provider wiring (pure Node, stubbed fetch/secrets):
 * - /models URL + id parsing for all three providers
 * - catalog groups only reachable providers; OpenRouter skipped without key
 * - local providers call chat completions keyless
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { fetchProviderModels, idsFrom, modelsUrl } = require('../apps/vscode/src/provider-fetch');
const { buildModelCatalog } = require('../apps/vscode/src/model-catalog');
const { createCallStream } = require('../packages/llm/stream');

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

describe('provider /models fetch', () => {
  it('normalizes the models URL and parses the OpenAI shape', async () => {
    assert.equal(modelsUrl('http://localhost:11434/v1/'), 'http://localhost:11434/v1/models');
    assert.deepEqual(idsFrom({ data: [{ id: 'a' }, { id: 'b' }, {}] }), ['a', 'b']);
    const { fetch } = stubModelsFetch(['llama3.1:latest']);
    const out = await fetchProviderModels({
      providerId: 'ollama',
      baseUrl: 'http://localhost:11434/v1',
      apiKey: '',
      fetchImpl: fetch,
      timeoutMs: 1000,
    });
    assert.equal(out.ok, true);
    assert.deepEqual(
      (out.models ?? []).map((m) => m.id),
      ['llama3.1:latest']
    );
  });

  it('requires a key for OpenRouter but not for locals', async () => {
    const { fetch } = stubModelsFetch([]);
    const missing = await fetchProviderModels({
      providerId: 'openrouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: '',
      fetchImpl: fetch,
      timeoutMs: 1000,
    });
    assert.equal(missing.ok, false);
    const failing = await fetchProviderModels({
      providerId: 'llamaCpp',
      baseUrl: 'http://localhost:8080/v1',
      fetchImpl: async () => ({
        ok: false,
        status: 404,
        async json() {
          return {};
        },
      }),
      timeoutMs: 1000,
    });
    assert.equal(failing.ok, false);
  });
});

describe('model catalog', () => {
  it('groups reachable providers; skips OpenRouter without a key', async () => {
    const catalog = await buildModelCatalog({
      getProviders: () => ({
        activeProvider: 'ollama',
        doerModel: 'llama3.1:latest',
        openrouterEnabled: true,
        llamaCppEnabled: true,
        ollamaEnabled: true,
      }),
      getSecret: async (/** @type {string} */ id) => (id === 'openrouter' ? '' : 'k'),
      fetchImpl: stubModelsFetch(['m1', 'm2']).fetch,
    });
    const ids = catalog.groups.map((group) => group.provider);
    assert.equal(ids.includes('openrouter'), false);
    assert.ok(ids.includes('llamaCpp'));
    assert.ok(ids.includes('ollama'));
    assert.deepEqual(catalog.active.doer, { provider: 'ollama', modelId: 'llama3.1:latest' });
    assert.equal(/** @type {any} */ (catalog.active.thinker).provider, 'ollama');
    assert.ok(catalog.active.reviewer);
  });

  it('includes OpenRouter when its key exists', async () => {
    const catalog = await buildModelCatalog({
      getProviders: () => ({ openrouterEnabled: true, llamaCppEnabled: true, ollamaEnabled: true }),
      getSecret: async () => 'sk-or-x',
      fetchImpl: stubModelsFetch(['openai/gpt-4o']).fetch,
    });
    assert.equal(catalog.groups.length, 3);
    assert.equal(/** @type {any} */ (catalog.active.doer).provider, 'openrouter');
  });

  it('active reviewer is null when disabled; per-role providers are kept', async () => {
    const catalog = await buildModelCatalog({
      getProviders: () => ({
        activeProvider: 'openrouter',
        thinkerProvider: 'ollama',
        thinkerModel: 'llama3.1:latest',
        reviewerEnabled: false,
      }),
      getSecret: async () => 'sk-or-x',
      fetchImpl: stubModelsFetch(['m']).fetch,
    });
    assert.equal(catalog.active.reviewer, null);
    assert.deepEqual(catalog.active.thinker, { provider: 'ollama', modelId: 'llama3.1:latest' });
  });
});

describe('keyless local chat completions', () => {
  it('streams from llama.cpp without an api key', async () => {
    const callStream = createCallStream({
      fetch: async () => ({
        ok: true,
        status: 200,
        async text() {
          return 'data: {"choices":[{"delta":{"content":"hi"}}]}\ndata: [DONE]';
        },
        body: {
          getReader() {
            const chunks = [
              new Uint8Array(Buffer.from('data: {"choices":[{"delta":{"content":"hi"}}]}\n')),
            ];
            let index = 0;
            return {
              async read() {
                if (index >= chunks.length) return { done: true, value: undefined };
                const value = chunks[index];
                index += 1;
                return { done: false, value };
              },
            };
          },
        },
      }),
      getApiKey: async () => '',
    });
    const out = await callStream({
      profile: { provider: 'llamaCpp', modelId: 'qwen3-8b' },
      baseUrl: 'http://localhost:8080/v1',
      request: { messages: [{ role: 'user', content: 'hi' }] },
    });
    assert.equal(out.ok, true);
    assert.equal(out.text, 'hi');
  });
});

describe('role selects and per-role routing', () => {
  it('chat HTML has Thinker/Doer/Reviewer pickers; Reviewer offers Disabled', () => {
    const { buildChatHtml } = require('../apps/vscode/src/webview-provider');
    const html = buildChatHtml({ nonce: 'n' });
    for (const id of ['thinkerBtn', 'doerBtn', 'reviewerBtn']) {
      assert.match(html, new RegExp(`id="${id}"`));
    }
    assert.match(html, /Thinker/);
    assert.match(html, /Doer/);
    assert.match(html, /Reviewer/);
    assert.match(html, /Search models/);
    assert.match(html, /nm\.textContent="Disabled"/);
    assert.match(html, /role,provider,modelId/);
    assert.match(html, /disabled:true/);
  });

  it('roles route to independent endpoints; disabled reviewer fails fast', async () => {
    /** @type {Array<{profile: object, baseUrl: string}>} */
    const calls = [];
    const callStream = async (/** @type {any} */ args) => {
      calls.push({ profile: args.profile, baseUrl: args.baseUrl });
      return { ok: true, text: 'ok', toolCalls: [] };
    };
    const { createRoleRouter } = require('../packages/llm/role-router');
    const { createProviders } = require('../packages/llm/providers');
    const router = createRoleRouter(
      {
        roles: {
          thinker: {
            provider: 'ollama',
            modelId: 'llama3.1:latest',
            temperature: 0.2,
            maxTokens: null,
          },
          doer: { provider: 'llamaCpp', modelId: 'qwen3-8b', temperature: 0.4, maxTokens: null },
        },
        providers: createProviders({}),
      },
      { callStream }
    );
    await router.callModel('thinker', { messages: [] });
    await router.callModel('doer', { messages: [] });
    assert.equal(calls[0]?.baseUrl, 'http://localhost:11434/v1');
    assert.equal(calls[1]?.baseUrl, 'http://localhost:8080/v1');
    const missing = await router.callModel('reviewer', { messages: [] });
    assert.equal(missing.ok, false);
    assert.match(String(missing.error), /unknown-role:reviewer/);
  });
});

describe('saved-key indicators', () => {
  it('hasSavedKeys reflects SecretStorage presence per provider', async () => {
    const { hasSavedKeys } = require('../apps/vscode/src/provider-catalog');
    const flags = await hasSavedKeys({
      get: async (/** @type {string} */ id) => (id === 'axiom.apiKey' ? 'sk-or-x' : ''),
    });
    assert.deepEqual(flags, { openrouter: true, llamaCpp: false, ollama: false });
  });

  it('providers pane shows dots placeholder when a key is saved, never the key', () => {
    const { renderProvidersPane } = require('../apps/vscode/src/providers-pane');
    const saved = renderProvidersPane({}, { openrouter: true, llamaCpp: false, ollama: false });
    assert.match(saved, /id="apiKey-openrouter"[^>]*placeholder="••••••••••"/);
    assert.match(saved, /id="status-openrouter" class="status"/);
    assert.equal(saved.includes('sk-or-x'), false);
    const fresh = renderProvidersPane({}, {});
    assert.match(fresh, /id="apiKey-openrouter"[^>]*placeholder="sk-or-…"/);
  });
});
