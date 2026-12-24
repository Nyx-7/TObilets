import assert from 'node:assert/strict';
import test from 'node:test';
import { isWinterSeasonActive, WINTER_SEASON_CONFIG, type WinterSeasonConfig } from './season.ts';

test('isWinterSeasonActive handles auto mode across year boundary', () => {
  const autoCfg: WinterSeasonConfig = { ...WINTER_SEASON_CONFIG, mode: 'auto' };

  assert.equal(isWinterSeasonActive(new Date(2026, 11, 1), autoCfg), true); // Dec 1
  assert.equal(isWinterSeasonActive(new Date(2026, 11, 31), autoCfg), true); // Dec 31
  assert.equal(isWinterSeasonActive(new Date(2026, 0, 15), autoCfg), true); // Jan 15
  assert.equal(isWinterSeasonActive(new Date(2026, 1, 28), autoCfg), true); // Feb 28
  assert.equal(isWinterSeasonActive(new Date(2024, 1, 29), autoCfg), true); // Feb 29 leap year

  assert.equal(isWinterSeasonActive(new Date(2026, 2, 1), autoCfg), false); // Mar 1
  assert.equal(isWinterSeasonActive(new Date(2026, 6, 15), autoCfg), false); // Jul 15
  assert.equal(isWinterSeasonActive(new Date(2026, 10, 30), autoCfg), false); // Nov 30
});

test('isWinterSeasonActive respects forced on and off modes regardless of date', () => {
  const summer = new Date(2026, 6, 15);
  const winter = new Date(2026, 11, 25);

  const onCfg: WinterSeasonConfig = { ...WINTER_SEASON_CONFIG, mode: 'on' };
  const offCfg: WinterSeasonConfig = { ...WINTER_SEASON_CONFIG, mode: 'off' };

  assert.equal(isWinterSeasonActive(summer, onCfg), true);
  assert.equal(isWinterSeasonActive(winter, onCfg), true);
  assert.equal(isWinterSeasonActive(summer, offCfg), false);
  assert.equal(isWinterSeasonActive(winter, offCfg), false);
});

test('isWinterSeasonActive handles same-year custom range', () => {
  const customCfg: WinterSeasonConfig = {
    mode: 'auto',
    startMonth: 3,
    startDay: 10,
    endMonth: 5,
    endDay: 20,
    enableSnow: true,
    enableGarland: true,
  };
  assert.equal(isWinterSeasonActive(new Date(2026, 2, 9), customCfg), false);
  assert.equal(isWinterSeasonActive(new Date(2026, 2, 10), customCfg), true);
  assert.equal(isWinterSeasonActive(new Date(2026, 4, 20), customCfg), true);
  assert.equal(isWinterSeasonActive(new Date(2026, 4, 21), customCfg), false);
});
