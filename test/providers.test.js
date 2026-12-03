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
    assert.deepEqual(out.models, ['llama3.1:latest']);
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
      getProviders: () => ({ activeProvider: 'ollama', doerModel: 'llama3.1:latest' }),
      getSecret: async (/** @type {string} */ id) => (id === 'openrouter' ? '' : 'k'),
      fetchImpl: stubModelsFetch(['m1', 'm2']).fetch,
    });
    const ids = catalog.groups.map((group) => group.provider);
    assert.equal(ids.includes('openrouter'), false);
    assert.ok(ids.includes('llamaCpp'));
    assert.ok(ids.includes('ollama'));
    assert.deepEqual(catalog.active, { provider: 'ollama', modelId: 'llama3.1:latest' });
  });

  it('includes OpenRouter when its key exists', async () => {
    const catalog = await buildModelCatalog({
      getProviders: () => ({}),
      getSecret: async () => 'sk-or-x',
      fetchImpl: stubModelsFetch(['openai/gpt-4o']).fetch,
    });
    assert.equal(catalog.groups.length, 3);
    assert.equal(catalog.active.provider, 'openrouter');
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
