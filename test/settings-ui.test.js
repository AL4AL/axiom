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
