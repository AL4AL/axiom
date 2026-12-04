/**
 * BOSS e2e (QA): real OpenRouter + real executors + full UX/UI (26).
 * Skips when OPENROUTER_API_KEY unset. Run: npm run test:e2e
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createChatRuntime } = require('../apps/vscode/src/chat-runtime');
const { createToolExecutors } = require('../apps/vscode/src/tool-executors');
const { runStaticChecks } = require('./boss-static');
const { runExtensionChecks } = require('./boss-extension');
const { runToolChecks } = require('./boss-tools');
const TASK =
  'Set up two modules, one per task. TASK 1: update a.js only to one line: hello a. TASK 2: update b.js only to one line: hello b. For each file: read_files first, then write_file with exact content, then report file:line.';
/** @param {string} root @returns {void} */
function loadEnv(root) {
  const file = path.join(root, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^"(.*)"$/, '$1');
  }
}
loadEnv(path.join(__dirname, '..'));
const rawKey = process.env.OPENROUTER_API_KEY ?? '';
const apiKey = /your-key-here/i.test(rawKey) ? '' : rawKey;
const model = process.env.AXIOM_E2E_MODEL ?? 'openrouter/free';
describe(
  'BOSS e2e real stack + QA UX',
  { skip: apiKey ? false : 'set OPENROUTER_API_KEY in .env' },
  () => {
    it('QA boss: UX/UI + extension + real pipeline', { timeout: 600000 }, async () => {
      /** @type {string[]} */
      const fails = [];
      /** @param {string} n @param {boolean} ok @returns {void} */
      const check = (n, ok) => {
        if (!ok) fails.push(n);
      };
      runStaticChecks(check);
      const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'axiom-boss-'));
      /** @type {Array<{role: string, tools: string[], temperature: number}>} */
      const calls = [];
      /** @type {string[]} */
      const toolRuns = [];
      /** @type {Array<any>} */
      const sent = [];
      const origFetch = globalThis.fetch;
      fs.writeFileSync(path.join(ws, 'a.js'), 'wrong\n');
      fs.writeFileSync(path.join(ws, 'b.js'), 'wrong\n');
      try {
        globalThis.fetch = /** @type {any} */ (
          async (/** @type {string} */ url, /** @type {any} */ init) => {
            if (String(url).endsWith('/chat/completions')) {
              const body = /** @type {any} */ (JSON.parse(/** @type {string} */ (init.body)));
              const sys = (body.messages ?? []).find((/** @type {any} */ m) => m.role === 'system');
              const c = typeof sys?.content === 'string' ? sys.content : '';
              const role = c.includes('Code Thinker')
                ? 'thinker'
                : c.includes('Code Doer')
                  ? 'doer'
                  : c.includes('Reviewer')
                    ? 'reviewer'
                    : 'unknown';
              calls.push({
                role,
                tools: (body.tools ?? []).map((/** @type {any} */ t) => t.function.name),
                temperature: body.temperature,
              });
            }
            const res = await origFetch(url, init);
            if (!res.ok)
              console.error(
                `E2E http ${res.status}: ${(
                  await res
                    .clone()
                    .text()
                    .catch(() => '')
                ).slice(0, 500)}`
              );
            return res;
          }
        );
        /** @type {any} */
        const mockVscode = {
          Uri: { file: (/** @type {string} */ p) => ({ fsPath: p }) },
          window: {
            showQuickPick: async () => ({ value: 'allow' }),
            createTerminal: () => ({ show() {} }),
          },
          workspace: {
            fs: {
              readFile: async (/** @type {{fsPath: string}} */ uri) => fs.readFileSync(uri.fsPath),
              writeFile: async (/** @type {{fsPath: string}} */ uri, /** @type {Buffer} */ d) => {
                fs.mkdirSync(path.dirname(uri.fsPath), { recursive: true });
                fs.writeFileSync(uri.fsPath, d);
              },
            },
          },
        };
        const real = createToolExecutors({ vscode: mockVscode, workspaceRoot: ws });
        /** @type {Record<string, Function>} */
        const executors = {};
        for (const [name, fn] of Object.entries(real)) {
          const target = /** @type {Function} */ (fn);
          executors[name] = /** @param {...any} a */ async (...a) => {
            toolRuns.push(name);
            return target(...a);
          };
        }
        const R = {
          activeProvider: 'openrouter',
          thinkerModel: model,
          thinkerProvider: 'openrouter',
          reviewerEnabled: true,
        };
        Object.assign(R, {
          reviewerProvider: 'openrouter',
          doerModel: model,
          reviewerModel: model,
        });
        const chat = createChatRuntime({
          vscode: mockVscode,
          provider: {
            postMessage: async (/** @type {any} */ m) => {
              sent.push(m);
              return true;
            },
          },
          executors,
          readApiKey: async () => apiKey,
          readModels: () => R,
          mode: 'code',
        });
        await runExtensionChecks(check, chat, executors);
        await runToolChecks(check, ws, mockVscode);
        /** @type {{ok: boolean, error?: string, text?: string}} */
        let out = { ok: false };
        for (let attempt = 0; attempt < 2; attempt += 1) {
          out = await chat.runChat(TASK);
          if (out.ok || !/transient|timeout|429|rate/i.test(out.error ?? '') || attempt === 1)
            break;
          await new Promise((r) => setTimeout(r, 10000));
          await chat.clear();
        }
        check('chat ok', out.ok === true);
        if (out.ok) {
          const roles = calls.map((c) => c.role);
          const doers = calls.filter((c) => c.role === 'doer');
          check('complete', /complete/i.test(String(out.text)));
          check(
            'tools ran',
            toolRuns.includes('read_files') &&
              (toolRuns.includes('write_file') || toolRuns.includes('edit_file'))
          );
          check('a hello a', fs.readFileSync(path.join(ws, 'a.js'), 'utf8').trim() === 'hello a');
          check('b hello b', fs.readFileSync(path.join(ws, 'b.js'), 'utf8').trim() === 'hello b');
          check(
            'roles order',
            roles[0] === 'thinker' &&
              roles[roles.length - 1] === 'thinker' &&
              roles.indexOf('reviewer') > roles.indexOf('doer')
          );
          check(
            'doer 0.1 <=8 no edit',
            doers.length >= 1 &&
              doers.some((c) => c.temperature === 0.1) &&
              doers.every((c) => c.tools.length <= 8 && !c.tools.includes('edit'))
          );
          check(
            'file:line + no object',
            sent.some((m) => /a\.js:\d/.test(m.text) || /Changed:/.test(m.text)) &&
              !sent.some((m) => /\[object\]/i.test(m.text ?? ''))
          );
        }
        check('history kept', chat.history.length > 0);
        await chat.clear();
        check('clear empties', chat.history.length === 0 && sent.some((m) => m.type === 'clear'));
        assert.equal(fails.length, 0, `BOSS FAILED (expected):\n - ${fails.join('\n - ')}`);
      } finally {
        globalThis.fetch = origFetch;
        fs.rmSync(ws, { recursive: true, force: true });
      }
    });
  }
);
