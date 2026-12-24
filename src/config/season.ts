export type SeasonOverrideMode = 'auto' | 'on' | 'off';

export interface WinterSeasonConfig {
  mode: SeasonOverrideMode;
  startMonth: number;
  startDay: number;
  endMonth: number;
  endDay: number;
  enableSnow: boolean;
  enableGarland: boolean;
}

/**
 * Управление новогодним / зимним режимом на всём сайте Studium.
 * Достаточно поменять ОДНО значение `mode`:
 * - 'auto' - включается автоматически зимой (с 1 декабря по 29 февраля) и сам выключается весной;
 * - 'on'   - включён принудительно в любое время года;
 * - 'off'  - полностью отключён на всём сайте (переключатель в настройках скрыт).
 */
export const WINTER_SEASON_CONFIG: WinterSeasonConfig = {
  mode: 'auto',
  startMonth: 12, // Декабрь
  startDay: 1,
  endMonth: 2, // Февраль
  endDay: 29,
  enableSnow: true,
  enableGarland: true,
};

/**
 * Проверяет, активен ли зимний сезон для переданной даты и конфига.
 * Корректно поддерживает переход через Новый год (например, 1 декабря - 29 февраля).
 */
export function isWinterSeasonActive(
  date: Date = new Date(),
  config: WinterSeasonConfig = WINTER_SEASON_CONFIG,
): boolean {
  if (config.mode === 'on') return true;
  if (config.mode === 'off') return false;

  const month = date.getMonth() + 1; // 1..12
  const day = date.getDate(); // 1..31
  const current = month * 100 + day;
  const start = config.startMonth * 100 + config.startDay;
  const end = config.endMonth * 100 + config.endDay;

  if (start <= end) {
    return current >= start && current <= end;
  }
  // Wraps across year boundary (e.g. Dec 1 .. Feb 29)
  return current >= start || current <= end;
}
