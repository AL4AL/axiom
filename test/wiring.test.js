/**
 * Wiring tests (pure Node, stubbed fetch/provider):
 * - callStream assembles SSE text + tool calls
 * - chat runtime posts the assistant reply and grows history
 * - saveProvider persists models to config (VS Code stubbed)
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { createCallStream } = require('../packages/llm/stream');
const { createChatRuntime } = require('../apps/vscode/src/chat-runtime');
const { TOOL_DEFS } = require('../apps/vscode/src/tool-defs');

/**
 * Builds a stub fetch returning the given SSE payload lines.
 * @param {string[]} lines
 * @returns {{fetch: Function}}
 */
function stubFetch(lines) {
  async function fetch() {
    const chunks = lines.map((line) => new Uint8Array(Buffer.from(`${line}\n`)));
    let index = 0;
    return {
      ok: true,
      status: 200,
      async text() {
        return lines.join('\n');
      },
      body: {
        getReader() {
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
    };
  }
  return { fetch };
}

describe('callStream (real SSE assembly)', () => {
  it('joins text deltas and normalizes tool calls', async () => {
    const toolLine = `data: ${JSON.stringify({
      choices: [
        {
          delta: {
            tool_calls: [
              {
                index: 0,
                id: 'c1',
                function: { name: 'read_files', arguments: JSON.stringify({ path: 'a.js' }) },
              },
            ],
          },
        },
      ],
    })}`;
    const lines = [
      'data: {"choices":[{"delta":{"content":"Hello "}}]}',
      'data: {"choices":[{"delta":{"content":"world"}}]}',
      toolLine,
      'data: [DONE]',
    ];
    const stub = stubFetch(lines);
    /** @type {string[]} */
    const streamed = [];
    const callStream = createCallStream({
      fetch: stub.fetch,
      getApiKey: async () => 'sk-test',
      onDelta: (/** @type {string} */ text) => streamed.push(text),
    });
    const out = await callStream({
      profile: { provider: 'openrouter', modelId: 'gpt-4o-mini' },
      baseUrl: 'https://openrouter.ai/api/v1',
      request: { messages: [{ role: 'user', content: 'hi' }], tools: TOOL_DEFS },
    });
    assert.equal(out.ok, true);
    assert.equal(out.text, 'Hello world');
    assert.deepEqual(out.toolCalls, [{ id: 'c1', tool: 'read_files', input: { path: 'a.js' } }]);
    assert.deepEqual(streamed, ['Hello ', 'world']);
  });
  it('fails fast without an api key', async () => {
    const stub = stubFetch([]);
    const callStream = createCallStream({ fetch: stub.fetch, getApiKey: async () => '' });
    const out = await callStream({
      profile: { provider: 'openrouter', modelId: 'gpt-4o-mini' },
      baseUrl: 'https://openrouter.ai/api/v1',
      request: { messages: [] },
    });
    assert.equal(out.ok, false);
    assert.equal(out.error, 'no-api-key');
  });
});

describe('chat runtime (stubbed model)', () => {
  it('posts assistant reply and grows history', async () => {
    /** @type {Array<any>} */
    const sent = [];
    const provider = {
      postMessage: async (/** @type {any} */ msg) => {
        sent.push(msg);
        return true;
      },
    };
    const chat = createChatRuntime({
      vscode: { window: { showQuickPick: async () => ({ value: 'allow' }) } },
      provider,
      executors: {
        read_files: async (/** @type {{path: string}} */ input) => ({ ok: true, path: input.path }),
      },
      readApiKey: async () => 'sk-test',
      readModels: () => ({ thinkerModel: 'a', doerModel: 'b' }),
      callStream: async () => ({ ok: true, text: 'Reply!', toolCalls: [], usage: null }),
    });
    const out = await chat.runChat('Hello');
    assert.equal(out.ok, true);
    assert.equal(out.text, 'Reply!');
    assert.ok(sent.some((msg) => msg.role === 'assistant' && msg.text === 'Reply!'));
    assert.equal(chat.history.length, 2);
    const first = /** @type {any} */ (chat.history[0]);
    const second = /** @type {any} */ (chat.history[1]);
    assert.equal(first.role, 'user');
    assert.equal(second.role, 'assistant');
  });
  it('reports missing api key as a chat error', async () => {
    /** @type {Array<any>} */
    const sent = [];
    const provider = {
      postMessage: async (/** @type {any} */ msg) => {
        sent.push(msg);
        return true;
      },
    };
    const chat = createChatRuntime({
      vscode: { window: {} },
      provider,
      executors: {},
      readApiKey: async () => '',
      readModels: () => ({}),
    });
    const out = await chat.runChat('hi');
    assert.equal(out.ok, false);
    assert.ok(sent.some((msg) => msg.role === 'error'));
  });
});
