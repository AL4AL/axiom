const assert = require('node:assert/strict');
const test = require('node:test');

const settingsUi = require('../apps/vscode/src/settings-ui');

test('renderSoundsForm: checkboxes, numeric fields, and test button present', () => {
  const html = settingsUi.renderSoundsForm({}, 'NONCE123');
  assert.match(html, /id="enabled"/);
  assert.match(html, /id="onComplete"/);
  assert.match(html, /id="onNeedsYou"/);
  assert.match(html, /id="onError"/);
  assert.match(html, /id="onBatchComplete"/);
  assert.match(html, /id="cooldownMs"/);
  assert.match(html, /id="volume"/);
  assert.match(html, /id="test"/);
  assert.match(html, /Test sound/);
});

test('renderSoundsForm: nonce CSP present, no inline handlers, no remote resources', () => {
  const html = settingsUi.renderSoundsForm({}, 'NONCE123');
  assert.match(html, /script-src 'nonce-NONCE123'/);
  assert.equal(html.includes('onclick='), false);
  assert.equal(html.includes('http://'), false);
  assert.equal(html.includes('https://'), false);
});

test('renderSoundsForm: null cooldown/volume render as empty (off/system) fields', () => {
  const html = settingsUi.renderSoundsForm({ cooldownMs: null, volume: null }, 'NONCE123');
  assert.match(html, /id="cooldownMs" value=""/);
  assert.match(html, /id="volume" value=""/);
});

const settingsNav = require('../apps/vscode/src/settings-nav');
const settingsShell = require('../apps/vscode/src/settings-shell');

test('sidebar mirrors Kilo tabs: Axiom pages enabled, the rest gray-disabled', () => {
  const html = settingsNav.renderSidebar('providers');
  for (const id of ['providers', 'models', 'notifications']) {
    assert.match(html, new RegExp(`data-tab="${id}"`));
    assert.equal(html.includes(`${id}" disabled`), false);
  }
  assert.match(html, /class="nav-item active" data-tab="providers"/);
  const disabled = html.match(/class="nav-item disabled"/g) ?? [];
  const total = settingsNav.SECTIONS.flatMap((g) => g.items).length;
  assert.equal(disabled.length, total - 3);
  assert.match(
    html,
    /data-tab="agentBehaviour" disabled tabindex="-1" title="Not available in Axiom"/
  );
});

test('settings panel: sidebar, served panes, min-width guard, responsive, CSP', () => {
  const html = settingsShell.renderSettingsPanel({
    sidebarHtml: settingsNav.renderSidebar('providers'),
    panes: {
      providers: settingsShell.renderProvidersPane(),
      models: settingsShell.renderModelsPane({}),
      notifications: settingsShell.renderSoundsSection({}),
    },
    activeId: 'providers',
    nonce: 'N',
  });
  assert.match(html, /id="toggleBtn"/);
  assert.match(html, /id="sidebar"/);
  assert.match(html, /data-pane="providers"/);
  assert.match(html, /data-pane="models"/);
  assert.match(html, /data-pane="notifications"/);
  assert.match(html, /data-pane="providers">/);
  assert.match(html, /data-pane="models" hidden/);
  assert.match(html, /data-pane="notifications" hidden/);
  assert.equal(settingsShell.MIN_WIDTH, 560);
  assert.match(html, /@media \(max-width:560px\)/);
  assert.match(html, /min-width:320px/);
  assert.match(html, /addEventListener\("resize"/);
  assert.match(html, /classList\.toggle\("hidden"/);
  assert.equal(html.includes('onclick='), false);
  assert.equal(html.includes('<script src='), false);
  assert.equal(html.includes('<link'), false);
  for (const id of [
    'apiKey-openrouter',
    'apiKey-llamaCpp',
    'baseUrl-openrouter',
    'baseUrl-llamaCpp',
    'baseUrl-ollama',
    'fetch-openrouter',
    'save-openrouter',
    'thinkerModel',
    'doerModel',
    'enabled',
    'saveModels',
  ]) {
    const hits = html.match(new RegExp(`id="${id}"`, 'g')) ?? [];
    assert.equal(hits.length, 1, id);
  }
});

test('models pane carries saved mapping; providers pane has key + fetch/test', () => {
  const models = settingsShell.renderModelsPane({
    thinkerModel: 'openai/gpt-4o',
    doerModel: 'openai/gpt-4o-mini',
    searchMode: 'local_fallback',
    cacheTtl: '1h',
  });
  assert.match(models, /value="openai\/gpt-4o"/);
  assert.match(models, /value="openai\/gpt-4o-mini"/);
  assert.match(models, /<option selected>local_fallback<\/option>/);
  assert.match(models, /<option selected>1h<\/option>/);
  assert.match(models, /id="saveModels"/);
});

test('providers pane lists all three providers; Ollama keyless, others have key/base URL', () => {
  const providers = settingsShell.renderProvidersPane({
    llamaCppBaseUrl: 'http://127.0.0.1:9000/v1',
  });
  for (const label of ['OpenRouter', 'llama.cpp', 'Ollama']) {
    assert.match(providers, new RegExp(label));
  }
  assert.match(providers, /id="apiKey-openrouter"/);
  assert.match(providers, /id="apiKey-llamaCpp"/);
  assert.match(providers, /id="baseUrl-openrouter" value="https:\/\/openrouter.ai\/api\/v1"/);
  assert.match(providers, /id="baseUrl-llamaCpp" value="http:\/\/127.0.0.1:9000\/v1"/);
  assert.match(providers, /id="baseUrl-ollama" value="http:\/\/localhost:11434\/v1"/);
  assert.match(providers, /type="password"/);
  assert.match(providers, /Fetch models/);
  assert.match(providers, /Test connection/);
  assert.equal(providers.includes('id="apiKey-ollama"'), false);
});

test('settings shell: Save busy disables until providerResult, then clears the key field', () => {
  const html = settingsShell.renderSettingsPanel({
    sidebarHtml: settingsNav.renderSidebar('providers'),
    panes: {
      providers: settingsShell.renderProvidersPane(),
      models: settingsShell.renderModelsPane({}),
      notifications: settingsShell.renderSoundsSection({}),
    },
    activeId: 'providers',
    nonce: 'N',
  });
  for (const snippet of ['setBusy(p,true,"Saving…")', 'providerResult', 'Saving…', 'status-']) {
    assert.match(html, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(html, /button:disabled/);
  assert.match(html, /k\.placeholder/);
});
