import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getSavedThemePreference, getSystemTheme, resolveTheme } from './useTheme.ts';

describe('useTheme helpers', () => {
  it('resolves explicit dark and light preferences regardless of system theme', () => {
    assert.equal(resolveTheme('dark', 'light'), 'dark');
    assert.equal(resolveTheme('dark', 'dark'), 'dark');
    assert.equal(resolveTheme('light', 'dark'), 'light');
    assert.equal(resolveTheme('light', 'light'), 'light');
  });

  it('resolves system preference from provided system theme', () => {
    assert.equal(resolveTheme('system', 'dark'), 'dark');
    assert.equal(resolveTheme('system', 'light'), 'light');
  });

  it('defaults to system preference and dark fallback outside browser DOM', () => {
    assert.equal(getSavedThemePreference(), 'system');
    assert.equal(getSystemTheme(), 'dark');
  });
});
