export type LaunchMode = 'settings' | 'reading';
export type ThemeMode = 'dark' | 'light' | 'system';

export interface RangeGoal {
  rangeA: string;
  rangeB: string;
}

export interface MainTask {
  course: string;
  goals: RangeGoal[];
}

export interface SecondaryGoal {
  course: string;
  rangeA: string;
  rangeB: string;
}

export interface TaskData {
  main: MainTask;
  secondary: SecondaryGoal[];
}

export interface Presets {
  courses: string[];
  rangeA: string[];
  rangeB: string[];
}

export type ReadingFont =
  | { kind: 'default' }
  | { kind: 'system'; family: string }
  | { kind: 'file'; family: string; path: string; fileName: string };

export interface DisplaySettings {
  background: string;
  textColor: string;
  font: ReadingFont;
}

export interface TaskConfig {
  schemaVersion: number;
  task: TaskData | null;
  savedAt: number | null;
  expiryHours: number;
  presets: Presets;
  display: DisplaySettings;
  themeMode: ThemeMode;
}

export interface Bootstrap {
  mode: LaunchMode;
  config: TaskConfig;
  expired: boolean;
  expiredAt: number | null;
  loadError: string | null;
  configPath: string;
  nowMs: number;
}

export interface SaveResponse {
  config: TaskConfig;
  savedAt: number | null;
  expiresAt: number | null;
}

/** Semantic colour roles keyed by M3 role name (`on-primary`, `surface`, ...). */
export type ColorScheme = Record<string, string>;

export interface ContrastAdjustment {
  mode: string;
  pair: string;
  before: number;
  after: number;
}

export interface ContrastReport {
  checked: number;
  passed: number;
  adjustments: ContrastAdjustment[];
}

export interface M3Palette {
  seed: string;
  source: 'system' | 'fallback';
  reason: string | null;
  tones: string[];
  toneValues: number[];
  light: ColorScheme;
  dark: ColorScheme;
  contrast: ContrastReport;
}

export interface FontImport {
  path: string;
  family: string;
  fileName: string;
}

/** Editor-only row ids. They never reach the persisted JSON. */
export interface MainGoalRow extends RangeGoal {
  _key: string;
}

export interface SecondaryGoalRow extends SecondaryGoal {
  _key: string;
}

export interface TaskForm {
  mainCourse: string;
  mainGoals: MainGoalRow[];
  secondary: SecondaryGoalRow[];
}
