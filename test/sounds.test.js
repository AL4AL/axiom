const assert = require('node:assert/strict');
const test = require('node:test');

const sounds = require('../packages/core/sounds');

/**
 * @returns {{calls: Array<{command: string, args: string[]}>, spawn: Function}}
 */
function makeMockSpawn() {
  /** @type {Array<{command: string, args: string[]}>} */
  const calls = [];
  /**
   * @param {string} command
   * @param {string[]} args
   * @returns {object}
   */
  function spawn(command, args) {
    calls.push({ command, args: [...args] });
    return { unref() {}, on() {} };
  }
  return { calls, spawn };
}

test('resolvePlayer: darwin complete uses afplay with bundled Axiom sound', () => {
  const target = sounds.resolvePlayer('darwin', 'complete', 50);
  assert.equal(target?.command, 'afplay');
  assert.equal(target?.args?.[0], '-v');
  assert.equal(target?.args?.[1], '0.5');
  assert.match(target?.args?.[2] ?? '', /complete-axiom\.wav$/);
});

test('resolvePlayer: darwin needsYou omits -v when volume is null', () => {
  const target = sounds.resolvePlayer('darwin', 'needsYou', null);
  assert.equal(target?.command, 'afplay');
  assert.match(target?.args?.[0] ?? '', /complete-axiom\.wav$/);
});

/**
 * @param {string} player
 * @returns {boolean}
 */
function isPaplay(player) {
  return player === 'paplay';
}

/**
 * @param {string} player
 * @returns {boolean}
 */
function isAplay(player) {
  return player === 'aplay';
}

test('resolvePlayer: linux picks first existing player with bundled sound', () => {
  const target = sounds.resolvePlayer('linux', 'complete', 50, isPaplay);
  assert.equal(target?.command, 'paplay');
  assert.match(target?.args?.[0] ?? '', /complete-axiom\.wav$/);
});

test('resolvePlayer: linux falls back to aplay when paplay missing', () => {
  const target = sounds.resolvePlayer('linux', 'needsYou', 50, isAplay);
  assert.equal(target?.command, 'aplay');
  assert.match(target?.args?.[0] ?? '', /complete-axiom\.wav$/);
});

test('resolvePlayer: win32 error plays bundled sound via SoundPlayer', () => {
  const target = sounds.resolvePlayer('win32', 'error', 50);
  assert.equal(target?.command, 'powershell');
  assert.match(target?.args?.[1] ?? '', /SoundPlayer/);
  assert.match(target?.args?.[1] ?? '', /complete-axiom\.wav/);
});

test('resolvePlayer: unknown platform and kind return null', () => {
  assert.equal(sounds.resolvePlayer('freebsd', 'complete', 50), null);
  const unknownKind = /** @type {'complete'|'needsYou'|'error'|'batch'} */ ('thinking');
  assert.equal(sounds.resolvePlayer('darwin', unknownKind, 50), null);
});

test('playSound: darwin complete spawns afplay', () => {
  const mock = makeMockSpawn();
  const fired = sounds.playSound('complete', {}, { platform: 'darwin', spawn: mock.spawn });
  assert.equal(fired, true);
  assert.equal(mock.calls.length, 1);
  assert.equal(mock.calls[0].command, 'afplay');
});

test('toggle: master enabled=false never spawns', () => {
  const mock = makeMockSpawn();
  const fired = sounds.playSound(
    'complete',
    { enabled: false },
    { platform: 'darwin', spawn: mock.spawn }
  );
  assert.equal(fired, false);
  assert.equal(mock.calls.length, 0);
});

test('toggle: per-kind off blocks only that kind', () => {
  const mock = makeMockSpawn();
  const player = sounds.createSoundPlayer(
    { onComplete: false },
    { platform: 'darwin', spawn: mock.spawn, now: () => 1000 }
  );
  assert.equal(player.play('complete'), false);
  assert.equal(mock.calls.length, 0);
  assert.equal(player.play('error'), true);
  assert.equal(mock.calls.length, 1);
});

test('cooldown suppresses repeat chimes, then allows after the window', () => {
  const mock = makeMockSpawn();
  let nowMs = 0;
  const player = sounds.createSoundPlayer(
    {},
    { platform: 'darwin', spawn: mock.spawn, now: () => nowMs }
  );
  assert.equal(player.play('complete'), true);
  assert.equal(player.play('error'), false);
  assert.equal(mock.calls.length, 1);
  nowMs = 1000;
  assert.equal(player.play('error'), true);
  assert.equal(mock.calls.length, 2);
});

test('cooldownMs=null disables suppression', () => {
  const mock = makeMockSpawn();
  const player = sounds.createSoundPlayer(
    { cooldownMs: null },
    { platform: 'darwin', spawn: mock.spawn, now: () => 0 }
  );
  assert.equal(player.play('complete'), true);
  assert.equal(player.play('error'), true);
  assert.equal(mock.calls.length, 2);
});

test('spawn error is swallowed: play never throws', () => {
  /**
   * @returns {void}
   */
  function brokenSpawn() {
    throw new Error('ENOENT');
  }
  const fired = sounds.playSound('complete', {}, { platform: 'darwin', spawn: brokenSpawn });
  assert.equal(fired, false);
});

test('volume=null plays without -v on macOS', () => {
  const mock = makeMockSpawn();
  const player = sounds.createSoundPlayer(
    { volume: null },
    { platform: 'darwin', spawn: mock.spawn }
  );
  assert.equal(player.play('complete'), true);
  assert.equal(mock.calls[0].args.includes('-v'), false);
});

test('parseSoundsConfig applies schema defaults and honors explicit null', () => {
  const defaults = sounds.parseSoundsConfig({});
  assert.equal(defaults.enabled, true);
  assert.equal(defaults.cooldownMs, 1000);
  assert.equal(defaults.volume, 50);
  const custom = sounds.parseSoundsConfig({ cooldownMs: null, volume: null, enabled: false });
  assert.equal(custom.cooldownMs, null);
  assert.equal(custom.volume, null);
  assert.equal(custom.enabled, false);
});
