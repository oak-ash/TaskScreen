import type { DisplaySettings, Presets, TaskConfig } from './types';

export const DEFAULT_COURSES = [
  '语文',
  '数学',
  '英语',
  '物理',
  '化学',
  '生物',
  '政治',
  '历史',
  '地理',
];

/**
 * Reading-mode defaults are user data, not Material semantic colours. They are
 * independent of the generated palette and stay valid if dynamic colour fails.
 */
export const DEFAULT_DISPLAY: DisplaySettings = {
  background: '#0B1220',
  textColor: '#F2F5F9',
  font: { kind: 'default' },
};

export const DEFAULT_PRESETS: Presets = {
  courses: DEFAULT_COURSES,
  rangeA: [],
  rangeB: [],
};

export const MAX_PRESET_VALUES = 30;
export const MIN_EXPIRY_HOURS = 1;
export const MAX_EXPIRY_HOURS = 168;

export function createDefaultConfig(): TaskConfig {
  return {
    schemaVersion: 1,
    task: null,
    savedAt: null,
    expiryHours: 24,
    presets: {
      courses: [...DEFAULT_PRESETS.courses],
      rangeA: [],
      rangeB: [],
    },
    display: {
      background: DEFAULT_DISPLAY.background,
      textColor: DEFAULT_DISPLAY.textColor,
      font: { kind: 'default' },
    },
    themeMode: 'dark',
  };
}
