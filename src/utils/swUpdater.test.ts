import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isValidBuildHash,
  parseVersionPayload,
  shouldAutoApplyUpdateOnCheck,
  shouldShowUpdatePrompt,
  shouldTriggerUpdateReload,
} from './swUpdater.ts';

test('isValidBuildHash accepts hex hashes and rejects placeholders', () => {
  assert.equal(isValidBuildHash('a1b2c3d4e5f6'), true);
  assert.equal(isValidBuildHash('__APP_BUILD_HASH__'), false);
  assert.equal(isValidBuildHash('short'), false);
  assert.equal(isValidBuildHash(null), false);
});

test('parseVersionPayload validates shape and trims valid hash', () => {
  assert.deepEqual(
    parseVersionPayload({ hash: ' 0123456789ab ', builtAt: '2026-12-22T00:00:00Z' }),
    { hash: '0123456789ab', builtAt: '2026-12-22T00:00:00Z' },
  );
  assert.equal(parseVersionPayload({ hash: 'invalid' }), null);
  assert.equal(parseVersionPayload(null), null);
});

test('shouldTriggerUpdateReload detects genuine update and prevents reload loops', () => {
  assert.equal(shouldTriggerUpdateReload('aaaaaaaaaaaa', 'bbbbbbbbbbbb', null), true);
  assert.equal(shouldTriggerUpdateReload('aaaaaaaaaaaa', 'aaaaaaaaaaaa', null), false);
  assert.equal(shouldTriggerUpdateReload('aaaaaaaaaaaa', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb'), false);
  assert.equal(shouldTriggerUpdateReload('__APP_BUILD_HASH__', 'bbbbbbbbbbbb', null), false);
  assert.equal(shouldTriggerUpdateReload('aaaaaaaaaaaa', 'invalid', null), false);
});

test('shouldShowUpdatePrompt suppresses dismissed hash and allows newer builds', () => {
  assert.equal(shouldShowUpdatePrompt('bbbbbbbbbbbb', null), true);
  assert.equal(shouldShowUpdatePrompt('bbbbbbbbbbbb', 'bbbbbbbbbbbb'), false);
  assert.equal(shouldShowUpdatePrompt('cccccccccccc', 'bbbbbbbbbbbb'), true);
  assert.equal(shouldShowUpdatePrompt(null, 'bbbbbbbbbbbb'), true);
});

test('shouldAutoApplyUpdateOnCheck auto-applies only on boot/F5 reload and preserves mid-session prompt', () => {
  assert.equal(
    shouldAutoApplyUpdateOnCheck({
      isBootOrReload: true,
      clientHash: 'aaaaaaaaaaaa',
      serverHash: 'bbbbbbbbbbbb',
      lastReloadedHash: null,
    }),
    true,
  );
  assert.equal(
    shouldAutoApplyUpdateOnCheck({
      isBootOrReload: false,
      clientHash: 'aaaaaaaaaaaa',
      serverHash: 'bbbbbbbbbbbb',
      lastReloadedHash: null,
    }),
    false,
  );
  assert.equal(
    shouldAutoApplyUpdateOnCheck({
      isBootOrReload: true,
      clientHash: 'bbbbbbbbbbbb',
      serverHash: 'bbbbbbbbbbbb',
      lastReloadedHash: null,
    }),
    false,
  );
  assert.equal(
    shouldAutoApplyUpdateOnCheck({
      isBootOrReload: true,
      clientHash: 'aaaaaaaaaaaa',
      serverHash: 'bbbbbbbbbbbb',
      lastReloadedHash: 'bbbbbbbbbbbb',
    }),
    false,
  );
});
