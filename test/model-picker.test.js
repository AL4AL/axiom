/**
 * Kilo-style model picker (search, price, context):
 * - /models metadata: OpenRouter pricing + context_length parsed
 * - rich models flow into the chat catalog groups
 * - chat webview renders searchable popovers with price/context rows
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { fetchProviderModels, modelsFrom } = require('../apps/vscode/src/provider-fetch');
const { buildModelCatalog } = require('../apps/vscode/src/model-catalog');

describe('model metadata parsing', () => {
  it('parses OpenRouter pricing and context_length', () => {
    const models = modelsFrom({
      data: [
        {
          id: 'openai/gpt-4o',
          name: 'OpenAI: GPT-4o',
          context_length: 128000,
          pricing: { prompt: '0.0000025', completion: '0.00001' },
        },
        {
          id: 'free-model',
          name: 'Free Model',
          context_length: 32768,
          pricing: { prompt: '0', completion: '0' },
        },
      ],
    });
    assert.equal(models.length, 2);
    assert.deepEqual(models[0], {
      id: 'openai/gpt-4o',
      name: 'OpenAI: GPT-4o',
      contextLength: 128000,
      promptPrice: 0.0000025,
      completionPrice: 0.00001,
    });
    assert.equal(models[1]?.promptPrice, 0);
    assert.equal(models[1]?.completionPrice, 0);
  });

  it('defaults missing pricing/context to null for local models', () => {
    const models = modelsFrom({ data: [{ id: 'llama3.1:latest' }, { id: '' }, null, {}] });
    assert.deepEqual(models, [
      {
        id: 'llama3.1:latest',
        name: 'llama3.1:latest',
        contextLength: null,
        promptPrice: null,
        completionPrice: null,
      },
    ]);
  });

  it('fetch returns rich metadata for OpenRouter', async () => {
    const out = await fetchProviderModels({
      providerId: 'openrouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: 'sk-or-x',
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        async json() {
          return {
            data: [
              {
                id: 'openai/gpt-4o',
                name: 'OpenAI: GPT-4o',
                context_length: 128000,
                pricing: { prompt: '0.0000025', completion: '0.00001' },
              },
            ],
          };
        },
      }),
      timeoutMs: 1000,
    });
    assert.equal(out.ok, true);
    assert.equal(out.models?.[0]?.contextLength, 128000);
    assert.equal(out.models?.[0]?.promptPrice, 0.0000025);
  });
});

describe('chat catalog metadata', () => {
  it('groups carry pricing and context through the catalog', async () => {
    const catalog = await buildModelCatalog({
      getProviders: () => ({ openrouterEnabled: true, ollamaEnabled: true }),
      getSecret: async () => 'sk-or-x',
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        async json() {
          return {
            data: [
              {
                id: 'openai/gpt-4o',
                name: 'OpenAI: GPT-4o',
                context_length: 128000,
                pricing: { prompt: '0.0000025', completion: '0.00001' },
              },
            ],
          };
        },
      }),
    });
    const group = catalog.groups.find((g) => g.provider === 'openrouter');
    assert.ok(group);
    const first = /** @type {any} */ (group.models[0]);
    assert.equal(first.id, 'openai/gpt-4o');
    assert.equal(first.contextLength, 128000);
    assert.equal(first.completionPrice, 0.00001);
  });

  it('uses the saved OpenRouter base URL override for catalog fetches', async () => {
    /** @type {string[]} */
    const urls = [];
    await buildModelCatalog({
      getProviders: () => ({
        openrouterEnabled: true,
        openrouterBaseUrl: 'https://router.example/v1/',
        llamaCppEnabled: false,
        ollamaEnabled: false,
      }),
      getSecret: async () => 'sk-or-x',
      fetchImpl: async (/** @type {string} */ url) => {
        urls.push(url);
        return {
          ok: true,
          async json() {
            return { data: [{ id: 'custom/model' }] };
          },
        };
      },
    });
    assert.deepEqual(urls, ['https://router.example/v1/models']);
  });
});

describe('chat picker rendering', () => {
  it('picker HTML has per-role buttons, popovers, and search inputs', () => {
    const { buildChatHtml } = require('../apps/vscode/src/webview-provider');
    const html = buildChatHtml({ nonce: 'n' });
    for (const role of ['thinker', 'doer', 'reviewer']) {
      assert.match(html, new RegExp(`id="${role}Btn"`));
      assert.match(html, new RegExp(`id="${role}Pop"`));
      assert.match(html, new RegExp(`id="${role}Search"`));
      assert.match(html, new RegExp(`id="${role}List"`));
    }
    assert.match(html, /aria-haspopup="dialog"/);
    assert.match(html, /role="combobox"/);
    assert.match(html, /Search models/);
    assert.match(html, /model-fetch-status/);
    assert.match(html, /model-fetch-progress/);
    assert.match(html, /Elapsed: 0s/);
  });

  it('picker script formats context and prices, searches, and navigates', () => {
    const { chatScript } = require('../apps/vscode/src/webview-script');
    const script = chatScript();
    assert.match(script, /function fmtCtx/);
    assert.match(script, /"M"/);
    assert.match(script, /"K"/);
    assert.match(script, /function fmtPrice/);
    assert.match(script, /\/1M/);
    assert.match(script, /"Free"/);
    assert.match(script, /function priceText/);
    assert.match(script, /context/);
    assert.match(script, /function matches/);
    assert.match(script, /toLowerCase\(\)\.includes/);
    assert.match(script, /ArrowDown/);
    assert.match(script, /ArrowUp/);
    assert.match(script, /Escape/);
    assert.match(script, /model-item/);
    assert.match(script, /model-group/);
    assert.match(script, /model-meta/);
    assert.match(script, /model-check/);
    assert.match(script, /modelsLoading/);
    assert.match(script, /model-fetch-elapsed/);
    assert.match(script, /names\.join/);
  });

  it('picker keeps reviewer Disabled and saved models', () => {
    const { chatScript } = require('../apps/vscode/src/webview-script');
    const script = chatScript();
    assert.match(script, /chooseDisabled/);
    assert.match(script, /disabled:true/);
    assert.match(script, /groupsWithSaved/);
    assert.match(script, /\(saved\)/);
    assert.match(script, /No models match/);
    assert.match(script, /Reviewer is off/);
  });

  it('settings fetched lists read object ids', () => {
    const shell = require('../apps/vscode/src/settings-shell');
    assert.match(shell.SHELL_CSS, /#sidebar/);
    const { renderSettingsPanel } = shell;
    const html = renderSettingsPanel({
      sidebarHtml: '',
      panes: { providers: '', models: '', notifications: '' },
      nonce: 'n',
    });
    assert.match(html, /m&&m\.id/);
  });
});
