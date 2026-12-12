import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { open } from '@tauri-apps/plugin-dialog';

import { clearTask, importFont, saveConfig } from '../api';
import {
  createDefaultConfig,
  DEFAULT_DISPLAY,
  MAX_EXPIRY_HOURS,
  MIN_EXPIRY_HOURS,
} from '../defaults';
import { formatDateTime, formatExpiry, formatRemaining } from '../format';
import { normalizeHex, readingContrastWarning } from '../theme/contrast';
import { cssFontFamily, ensureReadingFont } from '../theme/fonts';
import type { ThemeController } from '../theme/palette';
import type {
  Bootstrap,
  DisplaySettings,
  MainGoalRow,
  M3Palette,
  Presets,
  ReadingFont,
  SecondaryGoalRow,
  TaskConfig,
  TaskData,
  ThemeMode,
} from '../types';
import './preset-input';
import './preview-pane';

const SYSTEM_FONTS = [
  'Noto Sans CJK SC',
  'Source Han Sans SC',
  'WenQuanYi Micro Hei',
  '微软雅黑',
  '宋体',
  '黑体',
  '楷体',
  'Segoe UI',
];
let rowSequence = 0;

function nextKey(): string {
  rowSequence += 1;
  return `row-${rowSequence}`;
}

function blankMainGoal(): MainGoalRow {
  return { rangeA: '', rangeB: '', _key: nextKey() };
}

function blankSecondaryGoal(): SecondaryGoalRow {
  return { course: '', rangeA: '', rangeB: '', _key: nextKey() };
}

@customElement('ts-settings-view')
export class SettingsView extends LitElement {
  @property({ attribute: false }) bootstrap!: Bootstrap;
  @property({ attribute: false }) palette!: M3Palette;
  @property({ attribute: false }) themeController!: ThemeController;
  @property({ attribute: false }) fileFontFamily: string | null = null;
  @property() startupFontWarning = '';

  @state() private config: TaskConfig = createDefaultConfig();
  @state() private mainCourse = '';
  @state() private mainGoals: MainGoalRow[] = [blankMainGoal()];
  @state() private secondary: SecondaryGoalRow[] = [];
  @state() private secondaryEnabled = false;
  @state() private initialized = false;
  @state() private saving = false;
  @state() private dirty = false;
  @state() private statusMessage = '';
  @state() private statusKind: 'idle' | 'info' | 'success' | 'error' = 'idle';
  @state() private saveAttempted = false;
  @state() private showClearDialog = false;
  @state() private showExpiredBanner = false;
  @state() private showLoadError = false;
  @state() private previewFontFamily: string | null = null;
  @state() private fontNotice = '';
  @state() private fontNoticeKind: 'info' | 'error' = 'info';
  @state() private showStartupFontWarning = true;
  private presetRemoveLockUntil = 0;

  createRenderRoot(): HTMLElement | DocumentFragment {
    return this;
  }

  protected firstUpdated(): void {
    if (this.initialized) {
      return;
    }
    this.applyConfig(this.bootstrap.config, true);
    this.showExpiredBanner = this.bootstrap.expired;
    this.showLoadError = Boolean(this.bootstrap.loadError);
    this.showStartupFontWarning = Boolean(this.startupFontWarning);
    this.setIdleStatus();
    this.initialized = true;
  }

  private applyConfig(config: TaskConfig, resetPreviewFont: boolean): void {
    const clone = structuredClone(config);
    this.config = clone;
    this.mainCourse = clone.task?.main.course ?? '';
    const goals = clone.task?.main.goals ?? [];
    this.mainGoals = (goals.length > 0 ? goals : [{ rangeA: '', rangeB: '' }]).map(
      (goal) => ({ ...goal, _key: nextKey() }),
    );
    this.secondary = (clone.task?.secondary ?? []).map((goal) => ({
      ...goal,
      _key: nextKey(),
    }));
    this.secondaryEnabled = this.secondary.length > 0;
    if (resetPreviewFont) {
      this.previewFontFamily = this.fileFontFamily;
    }
  }

  private setIdleStatus(): void {
    if (this.config.savedAt) {
      this.statusMessage = `上次保存：${formatDateTime(this.config.savedAt)} · ${formatRemaining(
        this.config.savedAt,
        this.config.expiryHours,
        Date.now(),
      )}`;
    } else {
      this.statusMessage = '尚未保存任务';
    }
    this.statusKind = 'idle';
  }

  private markDirty(): void {
    this.dirty = true;
    this.statusMessage = '有未保存的修改';
    this.statusKind = 'idle';
  }

  private readonly onThemeChange = (event: Event): void => {
    const select = event.currentTarget as HTMLElement & { value: string };
    const mode = select.value as ThemeMode;
    this.config = { ...this.config, themeMode: mode };
    void this.themeController.setPreference(mode);
    this.markDirty();
  };

  private readonly onMainCourse = (event: CustomEvent<string>): void => {
    this.mainCourse = event.detail;
    this.markDirty();
  };

  private readonly onMainGoalChange = (
    index: number,
    field: 'rangeA' | 'rangeB',
    event: CustomEvent<string>,
  ): void => {
    this.mainGoals = this.mainGoals.map((goal, goalIndex) =>
      goalIndex === index ? { ...goal, [field]: event.detail } : goal,
    );
    this.markDirty();
  };

  private readonly addMainGoal = (): void => {
    this.mainGoals = [...this.mainGoals, blankMainGoal()];
    this.markDirty();
  };

  private readonly removeMainGoal = (index: number): void => {
    if (this.mainGoals.length <= 1) {
      return;
    }
    this.mainGoals = this.mainGoals.filter((_, goalIndex) => goalIndex !== index);
    this.markDirty();
  };

  private readonly onSecondaryToggle = (event: Event): void => {
    const toggle = event.currentTarget as HTMLElement & { selected: boolean };
    this.secondaryEnabled = toggle.selected;
    if (this.secondaryEnabled && this.secondary.length === 0) {
      this.secondary = [blankSecondaryGoal()];
    }
    this.markDirty();
  };

  private readonly onSecondaryChange = (
    index: number,
    field: 'course' | 'rangeA' | 'rangeB',
    event: CustomEvent<string>,
  ): void => {
    this.secondary = this.secondary.map((goal, goalIndex) =>
      goalIndex === index ? { ...goal, [field]: event.detail } : goal,
    );
    this.markDirty();
  };

  private readonly addSecondaryGoal = (): void => {
    this.secondary = [...this.secondary, blankSecondaryGoal()];
    this.markDirty();
  };

  private readonly removeSecondaryGoal = (index: number): void => {
    this.secondary = this.secondary.filter((_, goalIndex) => goalIndex !== index);
    this.markDirty();
  };

  private readonly onExpiryChange = (event: Event): void => {
    const field = event.currentTarget as HTMLElement & { value: string };
    const parsed = Number(field.value);
    if (Number.isNaN(parsed)) {
      return;
    }
    this.config = { ...this.config, expiryHours: Math.round(parsed) };
    this.markDirty();
  };

  private readonly onHexInput = (
    field: 'background' | 'textColor',
    event: Event,
  ): void => {
    const input = event.currentTarget as HTMLElement & { value: string };
    this.config = {
      ...this.config,
      display: { ...this.config.display, [field]: input.value },
    };
    this.markDirty();
  };

  private readonly onNativeColor = (
    field: 'background' | 'textColor',
    event: Event,
  ): void => {
    const input = event.currentTarget as HTMLInputElement;
    this.config = {
      ...this.config,
      display: { ...this.config.display, [field]: input.value },
    };
    this.markDirty();
  };

  private readonly onFontKindChange = (event: Event): void => {
    const select = event.currentTarget as HTMLElement & { value: string };
    const kind = select.value as ReadingFont['kind'];
    let font: ReadingFont;
    if (kind === 'default') {
      font = { kind: 'default' };
      this.previewFontFamily = null;
    } else if (kind === 'system') {
      const current =
        this.config.display.font.kind === 'system'
          ? this.config.display.font.family
          : '微软雅黑';
      font = { kind: 'system', family: current };
      this.previewFontFamily = null;
    } else {
      const existing =
        this.config.display.font.kind === 'file'
          ? this.config.display.font
          : null;
      font = existing ?? { kind: 'file', family: '', path: '', fileName: '' };
      this.previewFontFamily = existing ? this.previewFontFamily : null;
    }
    this.config = {
      ...this.config,
      display: { ...this.config.display, font },
    };
    this.markDirty();
  };

  private readonly onSystemFamilyInput = (event: Event): void => {
    const input = event.currentTarget as HTMLElement & { value: string };
    if (this.config.display.font.kind !== 'system') {
      return;
    }
    this.config = {
      ...this.config,
      display: {
        ...this.config.display,
        font: { kind: 'system', family: input.value },
      },
    };
    this.markDirty();
  };

  private readonly applyCommonFont = (family: string): void => {
    this.config = {
      ...this.config,
      display: {
        ...this.config.display,
        font: { kind: 'system', family },
      },
    };
    this.previewFontFamily = null;
    this.markDirty();
  };

  private readonly chooseFontFile = async (): Promise<void> => {
    try {
      const selected = await open({
        multiple: false,
        directory: false,
        title: '选择阅读字体文件',
        filters: [{ name: '字体文件', extensions: ['ttf', 'otf'] }],
      });
      if (!selected || Array.isArray(selected)) {
        return;
      }
      const imported = await importFont(selected);
      const font: ReadingFont = {
        kind: 'file',
        family: imported.family,
        path: imported.path,
        fileName: imported.fileName,
      };
      this.config = {
        ...this.config,
        display: { ...this.config.display, font },
      };
      const loaded = await ensureReadingFont(font);
      this.previewFontFamily = loaded.family;
      if (loaded.warning) {
        this.fontNotice = loaded.warning;
        this.fontNoticeKind = 'error';
      } else {
        this.fontNotice = `已导入字体：${imported.fileName}`;
        this.fontNoticeKind = 'info';
      }
      this.markDirty();
    } catch (error) {
      this.fontNotice = `字体导入失败：${error instanceof Error ? error.message : String(error)}`;
      this.fontNoticeKind = 'error';
    }
  };

  private readonly removeFontFile = (): void => {
    this.config = {
      ...this.config,
      display: {
        ...this.config.display,
        font: { kind: 'default' },
      },
    };
    this.previewFontFamily = null;
    this.fontNotice = '';
    this.markDirty();
  };

  private readonly removePreset = (
    event: Event,
    group: keyof Presets,
    value: string,
  ): void => {
    // md-input-chip removes itself from the DOM after dispatching `remove`.
    // This list is owned by Lit, so cancel the default and let Lit remove
    // exactly the chip whose state entry disappeared.
    event.preventDefault();

    const now = performance.now();
    // A touchscreen can turn one tap into a delayed compatibility mouse click.
    // The first click removes the chip and shifts the next one under the same
    // coordinates, so the ghost click would otherwise remove that neighbour.
    // Ignore the short duplicate window; the chip still cancels its own DOM
    // removal above, so the neighbour stays intact.
    if (now < this.presetRemoveLockUntil) {
      return;
    }
    if (!this.config.presets[group].includes(value)) {
      return;
    }

    this.presetRemoveLockUntil = now + 500;
    const next: Presets = {
      ...this.config.presets,
      [group]: this.config.presets[group].filter((preset) => preset !== value),
    };
    this.config = { ...this.config, presets: next };
    this.markDirty();
  };

  private readonly previewTask = (): TaskData | null => {
    const course = this.mainCourse.trim();
    const goals = this.mainGoals
      .map((goal) => ({ rangeA: goal.rangeA.trim(), rangeB: goal.rangeB.trim() }))
      .filter((goal) => goal.rangeA || goal.rangeB);
    const secondary = this.secondaryEnabled
      ? this.secondary
          .map((goal) => ({
            course: goal.course.trim(),
            rangeA: goal.rangeA.trim(),
            rangeB: goal.rangeB.trim(),
          }))
          .filter((goal) => goal.course || goal.rangeA || goal.rangeB)
      : [];
    if (!course && goals.length === 0 && secondary.length === 0) {
      return null;
    }
    return {
      main: { course: course || '未填写科目', goals },
      secondary,
    };
  };

  private readonly previewDisplay = (): DisplaySettings => ({
    ...this.config.display,
    background:
      normalizeHex(this.config.display.background) ?? DEFAULT_DISPLAY.background,
    textColor:
      normalizeHex(this.config.display.textColor) ?? DEFAULT_DISPLAY.textColor,
  });

  private buildPayload(): TaskConfig {
    const course = this.mainCourse.trim();
    const goals = this.mainGoals.map((goal) => ({
      rangeA: goal.rangeA.trim(),
      rangeB: goal.rangeB.trim(),
    }));
    const secondary = this.secondaryEnabled
      ? this.secondary
          .map((goal) => ({
            course: goal.course.trim(),
            rangeA: goal.rangeA.trim(),
            rangeB: goal.rangeB.trim(),
          }))
          .filter((goal) => goal.course || goal.rangeA || goal.rangeB)
      : [];
    const hasMainContent = course.length > 0 || goals.some((goal) => goal.rangeA || goal.rangeB);

    if (!hasMainContent && secondary.length > 0) {
      throw new Error('请先填写主任务，再设置次要任务。');
    }

    const task: TaskData | null = hasMainContent
      ? { main: { course, goals }, secondary }
      : null;

    return {
      ...this.config,
      schemaVersion: 1,
      task,
      savedAt: this.config.savedAt,
    };
  }

  private readonly save = async (): Promise<void> => {
    if (this.saving) {
      return;
    }
    this.saveAttempted = true;
    if (this.expiryError() || this.backgroundError() || this.textColorError()) {
      this.statusMessage = '请先修正标红的字段。';
      this.statusKind = 'error';
      return;
    }
    this.saving = true;
    this.statusMessage = '正在保存…';
    this.statusKind = 'info';
    try {
      const response = await saveConfig(this.buildPayload());
      this.applyConfig(response.config, false);
      const font = response.config.display.font;
      if (font.kind !== 'file') {
        this.previewFontFamily = null;
      } else if (!this.previewFontFamily) {
        const loaded = await ensureReadingFont(font);
        this.previewFontFamily = loaded.family;
        if (loaded.warning) {
          this.fontNotice = loaded.warning;
          this.fontNoticeKind = 'error';
        }
      }
      this.dirty = false;
      this.saveAttempted = false;
      this.showExpiredBanner = false;
      if (response.savedAt && response.expiresAt) {
        this.statusMessage = `已保存 · 将于 ${formatDateTime(response.expiresAt)} 过期`;
        this.statusKind = 'success';
      } else {
        this.statusMessage = '已保存显示设置（尚未设置任务）';
        this.statusKind = 'info';
      }
    } catch (error) {
      this.statusMessage = error instanceof Error ? error.message : String(error);
      this.statusKind = 'error';
    } finally {
      this.saving = false;
    }
  };

  private readonly clear = async (): Promise<void> => {
    this.showClearDialog = false;
    try {
      const config = await clearTask();
      this.applyConfig(config, true);
      this.dirty = false;
      this.saveAttempted = false;
      this.showExpiredBanner = false;
      this.statusMessage = '任务已清除，预设与显示设置已保留。';
      this.statusKind = 'info';
    } catch (error) {
      this.statusMessage = error instanceof Error ? error.message : String(error);
      this.statusKind = 'error';
    }
  };

  private expiryError(): string {
    const hours = this.config.expiryHours;
    if (!Number.isInteger(hours) || hours < MIN_EXPIRY_HOURS || hours > MAX_EXPIRY_HOURS) {
      return `过期时长必须是 ${MIN_EXPIRY_HOURS}–${MAX_EXPIRY_HOURS} 之间的整数。`;
    }
    return '';
  }

  private backgroundError(): string {
    return normalizeHex(this.config.display.background)
      ? ''
      : '背景色必须是 #RRGGBB 格式。';
  }

  private textColorError(): string {
    return normalizeHex(this.config.display.textColor)
      ? ''
      : '文字色必须是 #RRGGBB 格式。';
  }

  private fieldError(message: string): string {
    return this.saveAttempted ? message : '';
  }

  private banner(kind: 'info' | 'error', text: string, onClose: () => void) {
    return html`
      <div class="banner ${kind}" role="status">
        <span>${text}</span>
        <button class="banner-close" type="button" aria-label="关闭提示" @click=${onClose}>
          ×
        </button>
      </div>
    `;
  }

  private renderThemeOptions() {
    const options: Array<{ value: ThemeMode; label: string }> = [
      { value: 'dark', label: '深色' },
      { value: 'light', label: '浅色' },
      { value: 'system', label: '跟随系统' },
    ];
    return options.map(
      (option) => html`
        <md-select-option
          value=${option.value}
          ?selected=${this.config.themeMode === option.value}
        >
          <div slot="headline">${option.label}</div>
        </md-select-option>
      `,
    );
  }

  private renderPresetGroup(title: string, values: string[], group: keyof Presets) {
    return html`
      <div class="preset-group">
        <h3>${title}</h3>
        ${values.length === 0
          ? html`<p class="empty-hint">保存后，使用过的${title}会出现在这里。</p>`
          : html`
              <md-chip-set class="chip-row">
                ${repeat(
                  values,
                  (value) => value,
                  (value) => html`
                    <md-input-chip
                      label=${value}
                      @remove=${(event: Event) =>
                        this.removePreset(event, group, value)}
                    ></md-input-chip>
                  `,
                )}
              </md-chip-set>
            `}
      </div>
    `;
  }

  render() {
    if (!this.initialized) {
      return html`<div class="settings-loading">正在载入设置…</div>`;
    }

    const font = this.config.display.font;
    const contrastWarning = readingContrastWarning(
      this.config.display.background,
      this.config.display.textColor,
    );
    const previewTask = this.previewTask();
    const previewFont = cssFontFamily(font, this.previewFontFamily);
    const deadline = formatExpiry(this.config.savedAt, this.config.expiryHours);

    return html`
      <div class="settings-shell">
        <header class="app-header">
          <div class="app-title">
            <p class="eyebrow">TaskScreen · 教室早读</p>
            <h1>早读任务设置</h1>
            <p class="subtitle">
              保存后，用 <code>--reading</code> 或 <code>-r</code> 启动即可全屏显示。
              预览会随输入实时更新。
            </p>
          </div>
          <div class="header-controls">
            <md-outlined-select label="主题" @change=${this.onThemeChange}>
              ${this.renderThemeOptions()}
            </md-outlined-select>
            <div class="save-indicator ${this.statusKind}" role="status">
              ${this.statusMessage}
            </div>
          </div>
        </header>

        ${this.showExpiredBanner
          ? this.banner(
              'info',
              '上次任务已过期并自动清除，预设值与显示设置已保留。',
              () => {
                this.showExpiredBanner = false;
              },
            )
          : nothing}
        ${this.showLoadError && this.bootstrap.loadError
          ? this.banner('error', this.bootstrap.loadError, () => {
              this.showLoadError = false;
            })
          : nothing}
        ${this.fontNotice
          ? this.banner(this.fontNoticeKind, this.fontNotice, () => {
              this.fontNotice = '';
            })
          : nothing}
        ${this.showStartupFontWarning && this.startupFontWarning
          ? this.banner('error', this.startupFontWarning, () => {
              this.showStartupFontWarning = false;
            })
          : nothing}

        <div class="settings-grid">
          <div class="settings-column">
            <section class="card">
              <div class="card-heading">
                <div>
                  <h2>主任务</h2>
                  <p>每天早读的主要科目，仅限一科；每条范围会生成一行。</p>
                </div>
                <span class="badge">必填</span>
              </div>

              <ts-preset-input
                label="科目"
                .value=${this.mainCourse}
                .presets=${this.config.presets.courses}
                @value-change=${this.onMainCourse}
              ></ts-preset-input>

              <div class="goal-list">
                ${repeat(
                  this.mainGoals,
                  (goal) => goal._key,
                  (goal, index) => html`
                    <div class="goal-row">
                      <span class="row-number" aria-hidden="true">${index + 1}</span>
                      <ts-preset-input
                        label="范围 A"
                        .value=${goal.rangeA}
                        .presets=${this.config.presets.rangeA}
                        @value-change=${(event: CustomEvent<string>) =>
                          this.onMainGoalChange(index, 'rangeA', event)}
                      ></ts-preset-input>
                      <ts-preset-input
                        label="范围 B"
                        .value=${goal.rangeB}
                        .presets=${this.config.presets.rangeB}
                        @value-change=${(event: CustomEvent<string>) =>
                          this.onMainGoalChange(index, 'rangeB', event)}
                      ></ts-preset-input>
                      <md-icon-button
                        aria-label=${`删除第 ${index + 1} 条`}
                        ?disabled=${this.mainGoals.length <= 1}
                        @click=${() => this.removeMainGoal(index)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            d="M6 6l12 12M18 6L6 18"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                          />
                        </svg>
                      </md-icon-button>
                    </div>
                  `,
                )}
              </div>
              <p class="hint">
                范围 A 与 B 会直接拼接。可在 A 末尾或 B 开头加连接词，例如
                A=第一课至、B=第五课，显示为“背诵第一课至第五课”。
              </p>
              <md-outlined-button @click=${this.addMainGoal}>
                添加背诵条目
              </md-outlined-button>
            </section>

            <section class="card">
              <div class="card-heading">
                <div>
                  <h2>次要任务</h2>
                  <p>可选，可添加任意多个科目/条目，显示在早读界面右侧。</p>
                </div>
                <md-switch
                  ?selected=${this.secondaryEnabled}
                  aria-label="启用次要任务"
                  @change=${this.onSecondaryToggle}
                ></md-switch>
              </div>

              ${this.secondaryEnabled
                ? html`
                    <div class="goal-list">
                      ${repeat(
                        this.secondary,
                        (goal) => goal._key,
                        (goal, index) => html`
                          <div class="goal-row goal-row-secondary">
                            <span class="row-number" aria-hidden="true">${index + 1}</span>
                            <ts-preset-input
                              label="科目"
                              .value=${goal.course}
                              .presets=${this.config.presets.courses}
                              @value-change=${(event: CustomEvent<string>) =>
                                this.onSecondaryChange(index, 'course', event)}
                            ></ts-preset-input>
                            <ts-preset-input
                              label="范围 A"
                              .value=${goal.rangeA}
                              .presets=${this.config.presets.rangeA}
                              @value-change=${(event: CustomEvent<string>) =>
                                this.onSecondaryChange(index, 'rangeA', event)}
                            ></ts-preset-input>
                            <ts-preset-input
                              label="范围 B"
                              .value=${goal.rangeB}
                              .presets=${this.config.presets.rangeB}
                              @value-change=${(event: CustomEvent<string>) =>
                                this.onSecondaryChange(index, 'rangeB', event)}
                            ></ts-preset-input>
                            <md-icon-button
                              aria-label=${`删除次要任务第 ${index + 1} 条`}
                              @click=${() => this.removeSecondaryGoal(index)}
                            >
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path
                                  d="M6 6l12 12M18 6L6 18"
                                  fill="none"
                                  stroke="currentColor"
                                  stroke-width="2"
                                  stroke-linecap="round"
                                />
                              </svg>
                            </md-icon-button>
                          </div>
                        `,
                      )}
                    </div>
                    <md-outlined-button @click=${this.addSecondaryGoal}>
                      添加次要条目
                    </md-outlined-button>
                  `
                : html`<p class="empty-hint">
                    未启用次要任务时，早读界面只显示主任务区域。
                  </p>`}
            </section>

            <section class="card">
              <div class="card-heading">
                <div>
                  <h2>显示设置</h2>
                  <p>这些设置只影响早读全屏界面，不改变设置界面的配色。</p>
                </div>
              </div>

              <div class="color-grid">
                <div class="color-control">
                  <input
                    class="native-color"
                    type="color"
                    aria-label="选择阅读背景色"
                    .value=${normalizeHex(this.config.display.background) ??
                    DEFAULT_DISPLAY.background}
                    @input=${(event: Event) => this.onNativeColor('background', event)}
                  />
                  <md-outlined-text-field
                    label="阅读背景色"
                    .value=${this.config.display.background}
                    ?error=${Boolean(this.fieldError(this.backgroundError()))}
                    error-text=${this.fieldError(this.backgroundError())}
                    @input=${(event: Event) => this.onHexInput('background', event)}
                  ></md-outlined-text-field>
                </div>
                <div class="color-control">
                  <input
                    class="native-color"
                    type="color"
                    aria-label="选择阅读文字色"
                    .value=${normalizeHex(this.config.display.textColor) ??
                    DEFAULT_DISPLAY.textColor}
                    @input=${(event: Event) => this.onNativeColor('textColor', event)}
                  />
                  <md-outlined-text-field
                    label="阅读文字色"
                    .value=${this.config.display.textColor}
                    ?error=${Boolean(this.fieldError(this.textColorError()))}
                    error-text=${this.fieldError(this.textColorError())}
                    @input=${(event: Event) => this.onHexInput('textColor', event)}
                  ></md-outlined-text-field>
                </div>
              </div>
              ${contrastWarning
                ? html`<p class="warning-text">${contrastWarning}</p>`
                : html`<p class="ok-text">阅读文字/背景对比度符合 4.5:1。</p>`}

              <md-divider></md-divider>

              <div class="font-settings">
                <md-outlined-select
                  label="阅读字体"
                  @change=${this.onFontKindChange}
                >
                  <md-select-option
                    value="default"
                    ?selected=${font.kind === 'default'}
                  >
                    <div slot="headline">默认字体（HarmonyOS Sans SC）</div>
                  </md-select-option>
                  <md-select-option
                    value="system"
                    ?selected=${font.kind === 'system'}
                  >
                    <div slot="headline">系统已安装字体</div>
                  </md-select-option>
                  <md-select-option value="file" ?selected=${font.kind === 'file'}>
                    <div slot="headline">本地字体文件（.ttf / .otf）</div>
                  </md-select-option>
                </md-outlined-select>

                ${font.kind === 'system'
                  ? html`
                      <md-outlined-text-field
                        label="字体名称"
                        .value=${font.family}
                        supporting-text="填写系统中已安装的字体名称，例如：Noto Sans CJK SC 或微软雅黑"
                        @input=${this.onSystemFamilyInput}
                      ></md-outlined-text-field>
                      <md-chip-set class="chip-row">
                        ${SYSTEM_FONTS.map(
                          (family) => html`
                            <md-assist-chip
                              label=${family}
                              @click=${() => this.applyCommonFont(family)}
                            ></md-assist-chip>
                          `,
                        )}
                      </md-chip-set>
                    `
                  : nothing}

                ${font.kind === 'file'
                  ? html`
                      <div class="font-file-row">
                        <div class="font-file-meta">
                          <strong>${font.fileName || '尚未选择字体文件'}</strong>
                          <span>${font.path || '导入后会复制到应用配置目录。'}</span>
                        </div>
                        <div class="font-file-actions">
                          <md-outlined-button @click=${this.chooseFontFile}>
                            选择字体文件…
                          </md-outlined-button>
                          <md-text-button @click=${this.removeFontFile}>
                            移除
                          </md-text-button>
                        </div>
                      </div>
                    `
                  : nothing}

                <p class="hint">
                  自定义字体只作用于早读全屏界面。字体文件会复制到应用配置目录，
                  原文件移动后仍可使用。
                </p>
              </div>

              <md-divider></md-divider>

              <div class="expiry-settings">
                <md-outlined-text-field
                  type="number"
                  label="过期时长（小时）"
                  min=${MIN_EXPIRY_HOURS}
                  max=${MAX_EXPIRY_HOURS}
                  .value=${String(this.config.expiryHours)}
                  ?error=${Boolean(this.fieldError(this.expiryError()))}
                  error-text=${this.fieldError(this.expiryError())}
                  @change=${this.onExpiryChange}
                ></md-outlined-text-field>
                <p class="hint">
                  以最后保存时间为基准，默认 24 小时，允许
                  ${MIN_EXPIRY_HOURS}–${MAX_EXPIRY_HOURS} 小时。
                  ${this.config.savedAt ? `当前任务将于 ${deadline} 过期。` : '保存任务后开始计时。'}
                </p>
              </div>
            </section>

            <section class="card">
              <div class="card-heading">
                <div>
                  <h2>预设值</h2>
                  <p>保存任务时，使用过的科目与范围会自动加入预设；点击 × 可移除。</p>
                </div>
              </div>
              <div class="preset-groups">
                ${this.renderPresetGroup('科目', this.config.presets.courses, 'courses')}
                ${this.renderPresetGroup('范围 A', this.config.presets.rangeA, 'rangeA')}
                ${this.renderPresetGroup('范围 B', this.config.presets.rangeB, 'rangeB')}
              </div>
            </section>
          </div>

          <aside class="preview-column">
            <section class="card preview-card">
              <div class="card-heading">
                <div>
                  <h2>实时预览</h2>
                  <p>16:9 缩小版，与全屏早读布局一致。</p>
                </div>
                <span class="badge">预览</span>
              </div>
              <ts-preview-pane
                .task=${previewTask}
                .display=${this.previewDisplay()}
                .fontFamily=${previewFont}
              ></ts-preview-pane>
              <p class="hint">
                序号由渲染时生成，不存储在任务数据中；预览不包含退出按钮。
              </p>
            </section>

            <section class="card meta-card">
              <h2>动态配色</h2>
              <dl class="meta-list">
                <div>
                  <dt>来源</dt>
                  <dd>${this.palette.source === 'system' ? 'Windows 系统强调色' : '默认种子色'}</dd>
                </div>
                <div>
                  <dt>种子色</dt>
                  <dd><code>${this.palette.seed}</code></dd>
                </div>
                <div>
                  <dt>对比度检查</dt>
                  <dd>
                    ${this.palette.contrast.passed}/${this.palette.contrast.checked}
                    对达到 4.5:1
                    ${this.palette.contrast.adjustments.length > 0
                      ? `（已校正 ${this.palette.contrast.adjustments.length} 项）`
                      : ''}
                  </dd>
                </div>
              </dl>
              ${this.palette.reason
                ? html`<p class="hint">${this.palette.reason}</p>`
                : nothing}
              <p class="hint">
                设置界面只使用 primary / surface / outline / error 语义角色，
                减少额外色系。
              </p>
            </section>
          </aside>
        </div>

        <footer class="sticky-actions">
          <div class="footer-meta">
            <span>${this.dirty ? '有未保存修改' : '配置已同步'}</span>
            <span class="config-path" title=${this.bootstrap.configPath}>
              ${this.bootstrap.configPath}
            </span>
          </div>
          <div class="footer-actions">
            <md-text-button
              class="danger"
              ?disabled=${this.saving}
              @click=${() => {
                this.showClearDialog = true;
              }}
            >
              清除任务
            </md-text-button>
            <md-filled-button ?disabled=${this.saving} @click=${this.save}>
              ${this.saving ? '保存中…' : '保存任务'}
            </md-filled-button>
          </div>
        </footer>

        <md-dialog
          ?open=${this.showClearDialog}
          @closed=${() => {
            this.showClearDialog = false;
          }}
        >
          <div slot="headline">清除当前任务？</div>
          <div slot="content">
            主任务和次要任务会被清空；预设值、配色、字体和过期设置会保留。
          </div>
          <div slot="actions">
            <md-text-button
              @click=${() => {
                this.showClearDialog = false;
              }}
            >
              取消
            </md-text-button>
            <md-text-button class="danger" ?disabled=${this.saving} @click=${this.clear}>
              清除任务
            </md-text-button>
          </div>
        </md-dialog>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'ts-settings-view': SettingsView;
  }
}
