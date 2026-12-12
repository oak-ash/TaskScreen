import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { createRef, ref } from 'lit/directives/ref.js';

import { quitApp, switchToSettings } from '../api';
import { formatDateTime } from '../format';
import { cssFontFamily } from '../theme/fonts';
import type { Bootstrap } from '../types';
import './reading-surface';

@customElement('ts-reading-view')
export class ReadingView extends LitElement {
  @property({ attribute: false }) bootstrap!: Bootstrap;
  @property({ attribute: false }) fileFontFamily: string | null = null;
  @property() fontWarning = '';
  @state() private confirming = false;
  private cancelFocused = false;
  private fontApplied = false;
  private readonly rootRef = createRef<HTMLDivElement>();
  private readonly primaryRef = createRef<HTMLDivElement>();

  createRenderRoot(): HTMLElement | DocumentFragment {
    return this;
  }

  protected firstUpdated(): void {
    // WebView2 can keep the pre-font glyph raster for the first reading
    // frame. Re-apply the family after the first paint so the text is
    // rasterized again with the configured face, matching the state after
    // the exit dialog has forced a repaint.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (this.isConnected) {
          this.forceFontRepaint();
        }
      });
    });
  }

  private forceFontRepaint(): void {
    const elements = [
      this.rootRef.value,
      this.querySelector<HTMLElement>('.reading-surface'),
    ];
    for (const element of elements) {
      if (!element) {
        continue;
      }
      const family = element.style.fontFamily;
      if (!family) {
        continue;
      }
      element.style.fontFamily = 'inherit';
      void element.offsetWidth;
      element.style.fontFamily = family;
    }
  }

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this.onKeyDown);
    document.documentElement.classList.add('reading-mode');
  }

  disconnectedCallback(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    document.documentElement.classList.remove('reading-mode');
    super.disconnectedCallback();
  }

  private applyDisplayStyles(): void {
    const display = this.bootstrap?.config.display;
    if (!display) {
      return;
    }
    const family = cssFontFamily(display.font, this.fileFontFamily);
    const root = this.rootRef.value;
    if (root) {
      root.style.setProperty('--reading-bg', display.background);
      root.style.setProperty('--reading-fg', display.textColor);
      root.style.setProperty('--reading-font', family);
      // Custom properties used inside font-family do not always trigger a
      // font re-resolution on the first WebView2 paint. Set the family
      // directly as well so the first frame already uses the configured face.
      root.style.backgroundColor = display.background;
      root.style.color = display.textColor;
      if (!this.fontApplied) {
        // Force a font re-resolution after the initial layout. This makes the
        // first WebView2 frame use the configured face instead of a cached
        // fallback, without waiting for a dialog or resize to repaint it.
        root.style.fontFamily = 'inherit';
        void root.offsetWidth;
        this.fontApplied = true;
      }
      root.style.fontFamily = family;
    }
    const primary = this.primaryRef.value;
    if (primary) {
      primary.style.backgroundColor = display.textColor;
      primary.style.color = display.background;
    }
  }

  protected updated(): void {
    this.applyDisplayStyles();

    if (this.confirming && !this.cancelFocused) {
      this.cancelFocused = true;
      this.querySelector<HTMLButtonElement>('.dialog-cancel')?.focus();
    }
    if (!this.confirming) {
      this.cancelFocused = false;
    }
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.exit();
    }
  };

  private readonly exit = (): void => {
    void quitApp().catch((error) => {
      console.error('[TaskScreen] quit failed', error);
    });
  };

  private readonly createTask = async (): Promise<void> => {
    try {
      const bootstrap = await switchToSettings();
      this.dispatchEvent(
        new CustomEvent('request-settings', {
          detail: bootstrap,
          bubbles: true,
          composed: true,
        }),
      );
    } catch (error) {
      console.error('[TaskScreen] switch to settings failed', error);
    }
  };

  private readonly cancel = (): void => {
    this.confirming = false;
  };

  private readonly stopPropagation = (event: Event): void => {
    event.stopPropagation();
  };

  private readonly preventContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  private exitButton() {
    return html`
      <button
        class="reading-exit"
        type="button"
        aria-label="退出早读模式"
        title="退出早读（Esc 直接退出）"
        @click=${() => {
          this.confirming = true;
        }}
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
      </button>
    `;
  }

  private confirmTemplate() {
    return html`
      <div class="reading-scrim" @click=${this.cancel}>
        <div
          class="reading-dialog"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="reading-exit-title"
          @click=${this.stopPropagation}
        >
          <h2 id="reading-exit-title">确定要退出早读吗？</h2>
          <p>退出后需要重新启动程序才能回到早读界面。</p>
          <div class="reading-dialog-actions">
            <button class="read-btn dialog-cancel" type="button" @click=${this.cancel}>
              取消
            </button>
            <button class="read-btn read-btn-danger" type="button" @click=${this.exit}>
              退出
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private expiredText(): string {
    return this.bootstrap.expiredAt
      ? `任务已于 ${formatDateTime(this.bootstrap.expiredAt)} 过期，旧任务已清空。`
      : '任务已过期，旧任务已清空。';
  }

  render() {
    const config = this.bootstrap.config;
    const display = config.display;
    const fontFamily = cssFontFamily(display.font, this.fileFontFamily);
    const task = config.task;
    const hasTask = task !== null && task.main.goals.length > 0;

    if (!hasTask) {
      return html`
        <div
          class="reading-root no-task"
          data-font=${display.font.kind}
          ${ref(this.rootRef)}
          @contextmenu=${this.preventContextMenu}
        >
          ${this.exitButton()}
          <div class="no-task-content">
            <h1>未设置任务，是否现在创建？</h1>
            ${this.bootstrap.expired
              ? html`<p class="reading-note">${this.expiredText()}</p>`
              : nothing}
            ${this.fontWarning
              ? html`<p class="reading-note reading-warning">${this.fontWarning}</p>`
              : nothing}
            <div class="no-task-actions">
              <div class="primary-action" ${ref(this.primaryRef)}>
                <button
                  class="read-btn primary-action-button"
                  type="button"
                  @click=${this.createTask}
                >
                  现在创建
                </button>
              </div>
              <button
                class="read-btn"
                type="button"
                @click=${() => {
                  this.confirming = true;
                }}
              >
                退出
              </button>
            </div>
          </div>
          ${this.confirming ? this.confirmTemplate() : nothing}
        </div>
      `;
    }

    return html`
      <div
        class="reading-root"
        data-font=${display.font.kind}
        ${ref(this.rootRef)}
        @contextmenu=${this.preventContextMenu}
      >
        ${this.exitButton()}
        <ts-reading-surface
          .task=${task}
          .display=${display}
          .fontFamily=${fontFamily}
        ></ts-reading-surface>
        ${this.fontWarning
          ? html`<p class="reading-warning reading-warning-corner">${this.fontWarning}</p>`
          : nothing}
        ${this.confirming ? this.confirmTemplate() : nothing}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'ts-reading-view': ReadingView;
  }
}
