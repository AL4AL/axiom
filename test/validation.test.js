/**
 * Plan validation (automated subset): Settings UI pure renders,
 * ACP JSON-RPC, A2A delivery, LLM request surface (proxy-safe,
 * fetch-injected), context shaping, project rules.
 * F5/Extension Host, Settings panel open, live proxy, and Zed/Cursor
 * ACP/A2A remain manual — see plan validation checklist.
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  renderSoundsForm,
  renderProvidersForm,
  storeProviderKey,
} = require('../apps/vscode/src/settings-ui');
const { createAcpServer } = require('../apps/vscode/src/acp-server');
const { createA2ABridge } = require('../packages/orchestration/a2a-bridge');
const { createRegistry } = require('../packages/core/registry');
const { shape, shouldCompact } = require('../packages/core/context-manager');
const { parseProjectRules } = require('../packages/core/project-rules');
const llm = require('../packages/llm');

describe('Settings UI (pure, no host)', () => {
  it('renders sounds form with nonce CSP and no remote resources', () => {
    const html = renderSoundsForm({}, 'abc123');
    assert.ok(html.includes('Content-Security-Policy'));
    assert.ok(html.includes('nonce-abc123'));
    assert.ok(html.includes('Master switch'));
    assert.ok(!html.includes('https://'));
  });
  it('renders provider form with fetch/test/save and secret-only key', async () => {
    const html = renderProvidersForm('n7');
    assert.ok(html.includes('Fetch models'));
    assert.ok(html.includes('Test connection'));
    assert.ok(html.includes('type="password"'));
    assert.ok(!html.includes('apiKey:sk-'));
    /** @type {Array<[string, string]>} */
    const stored = [];
    const ctx = {
      secrets: {
        store: async (/** @type {string} */ k, /** @type {string} */ v) => stored.push([k, v]),
      },
    };
    await storeProviderKey(/** @type {{secrets: {store: Function}}} */ (ctx), {
      apiKey: 'sk-test',
    });
    assert.deepEqual(stored, [['axiom.apiKey', 'sk-test']]);
    await storeProviderKey(/** @type {{secrets: {store: Function}}} */ (ctx), {});
    assert.equal(stored.length, 1);
  });
});

describe('ACP server (JSON-RPC 2.0 over injected transport)', () => {
  it('handles initialize and rejects bad version', async () => {
    const server = createAcpServer({});
    const ok = await server.handleLine('{"jsonrpc":"2.0","id":1,"method":"initialize"}');
    assert.equal(ok.result.name, 'axiom-acp');
    const bad = await server.handleLine('{"jsonrpc":"1.0","id":2,"method":"initialize"}');
    assert.match(bad.error.message, /parse-failed/);
  });
});

describe('A2A delivery via registry', () => {
  it('sends to known agent, fails fast to unknown, discovers', async () => {
    const registry = createRegistry();
    registry.register({ id: 'a1', role: 'thinker', inbox: [], status: 'idle' });
    const bridge = createA2ABridge({ registry });
    const sent = await bridge.sendTask('a1', { hello: 'world' });
    assert.equal(sent.ok, true);
    const delivered = JSON.parse(registry.drainInbox('a1')[0].message);
    assert.equal(delivered.hello, 'world');
    const missing = await bridge.sendTask('ghost', {});
    assert.equal(missing.ok, false);
    const found = bridge.discover('think');
    assert.deepEqual(found, [{ agentId: 'a1', role: 'thinker' }]);
    const route = registry.routeMessage('a1', 'ghost', 'hi');
    assert.equal(route.ok, false);
  });
});

describe('LLM adapter (proxy-safe, no http2, injected fetch)', () => {
  it('builds headers with bearer and openrouter cache ttl', () => {
    const headers = llm.buildHeaders({
      apiKey: 'k',
      provider: 'openrouter',
      cacheConfig: { enabled: true, ttl: '5m' },
      baseUrl: 'https://openrouter.ai/api/v1',
      modelId: 'm',
      messages: [],
      tools: [],
    });
    assert.equal(headers.Authorization, 'Bearer k');
    assert.equal(headers['X-OpenRouter-Cache-TTL'], '300');
  });
  it('adds web_search plugin only for openrouter provider_executed', () => {
    const withSearch = /** @type {{plugins?: Array<{id: string}>}} */ (
      llm.buildRequest({
        baseUrl: 'https://openrouter.ai/api/v1',
        modelId: 'm',
        messages: [],
        apiKey: 'k',
        tools: [],
        webSearch: { engine: 'auto', maxResults: 5 },
      })
    );
    assert.equal(withSearch.plugins?.[0].id, 'web_search');
    const local = /** @type {{plugins?: Array<unknown>}} */ (
      llm.buildRequest({
        baseUrl: 'https://api.openai.com/v1',
        modelId: 'm',
        messages: [],
        apiKey: 'k',
        tools: [],
      })
    );
    assert.equal(local.plugins, undefined);
  });
  it('parses SSE deltas and classifies transient errors', () => {
    const deltas = /** @type {Array<{text?: string}>} */ (
      llm.parseSseLine('data: {"choices":[{"delta":{"content":"hi"}}]}')
    );
    assert.equal(deltas[0].text, 'hi');
    assert.equal(llm.classifyError({ status: 503 }).retryable, true);
    const reg = llm.createModelRegistry(llm.SeedEntries);
    assert.equal(reg.get('anthropic/claude-sonnet-4').contextWindow, 200000);
  });
});

describe('Context shaping and project rules', () => {
  it('keeps last 5 turns verbatim, summarizes older', () => {
    const history = Array.from({ length: 8 }, (_, i) => ({ role: 'user', content: `m${i}` }));
    const shaped = shape(history, 'a1');
    assert.equal(shaped.length, 6);
    const third = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (shaped[0]));
    const sixth = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (shaped[5]));
    assert.match(String(third.content), /summarized/);
    assert.equal(sixth.content, 'm7');
    const big = [{ role: 'user', content: 'x'.repeat(20000) }];
    assert.equal(shouldCompact(big, 1000, 0.5).trigger, true);
  });
  it('merges rules from AGENTS.md content', () => {
    const rules = parseProjectRules(
      new Map([['AGENTS.md', '# Be brief\nallowed tools: read_file']])
    );
    assert.match(rules.instructions, /Be brief/);
  });
});

describe('Icons (parametric specs) and logging', () => {
  it('manifest icon sizes + command/activity svg exist', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const root = path.join(__dirname, '..');
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    assert.equal(manifest.icon, 'images/icon.png');
    assert.ok(manifest.galleryBanner.color);
    for (const rel of ['images/icon.png', 'images/icon-128.png', 'media/activity-dark.svg']) {
      assert.ok(fs.existsSync(path.join(root, rel)), rel);
    }
    for (const cmd of manifest.contributes.commands) {
      assert.ok(cmd.icon?.dark, cmd.command);
      assert.ok(fs.existsSync(path.join(root, cmd.icon.dark)), cmd.icon.dark);
    }
    assert.ok(manifest.contributes.viewsContainers.activitybar[0].icon);
  });
  it('logger writes via LogOutputChannel then appendLine fallback', () => {
    const { createAxiomLogger } = require('../apps/vscode/src/logger');
    /** @type {Array<string>} */
    const got = [];
    let captured = '';
    const fakeWindow = {
      createOutputChannel: (/** @type {string} */ name, /** @type {unknown} */ opts) => {
        captured = `${name}:${JSON.stringify(opts)}`;
        const ch = {
          info: (/** @type {string} */ m) => got.push(`info:${m}`),
          appendLine: (/** @type {string} */ m) => got.push(`line:${m}`),
          show: () => {},
          dispose: () => {},
        };
        return ch;
      },
    };
    const log = createAxiomLogger(/** @type {any} */ (fakeWindow), { channelName: 'Axiom' });
    log.info('hi');
    assert.ok(captured.includes('log'));
    assert.ok(got.some((g) => g.includes('hi')));
  });
});
