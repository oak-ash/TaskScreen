import { LitElement, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';

import { getBootstrap, loadPalette, quitApp } from './api';
import { ensureReadingFont } from './theme/fonts';
import { ThemeController } from './theme/palette';
import type { Bootstrap, LaunchMode, M3Palette } from './types';
import './components/settings-view';
import './components/reading-view';

@customElement('ts-app')
export class TsApp extends LitElement {
  @state() private bootstrap: Bootstrap | null = null;
  @state() private palette: M3Palette | null = null;
  @state() private themeController: ThemeController | null = null;
  @state() private fileFontFamily: string | null = null;
  @state() private fontWarning = '';
  @state() private loading = true;
  @state() private error = '';
  private started = false;

  createRenderRoot(): HTMLElement | DocumentFragment {
    return this;
  }

  connectedCallback(): void {
    super.connectedCallback();
    if (!this.started) {
      this.started = true;
      void this.boot();
    }
  }

  disconnectedCallback(): void {
    this.themeController?.dispose();
    super.disconnectedCallback();
  }

  private async boot(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const [bootstrap, palette] = await Promise.all([getBootstrap(), loadPalette()]);
      const controller = new ThemeController(palette, bootstrap.config.themeMode);
      controller.start();
      this.themeController = controller;
      this.bootstrap = bootstrap;
      this.palette = palette;

      const font = await ensureReadingFont(bootstrap.config.display.font);
      // Let the webview finish registering the reading font (including the
      // bundled default face) before the first reading-mode paint. Some
      // WebView2 builds keep the initial fallback glyphs until a later style
      // recalc otherwise.
      await document.fonts.ready;
      this.fileFontFamily = font.family;
      this.fontWarning = font.warning ?? '';
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    } finally {
      this.loading = false;
      await this.updateComplete;
      this.dispatchEvent(new CustomEvent('ts-ready'));
    }
  }

  private async retry(): Promise<void> {
    this.themeController?.dispose();
    this.themeController = null;
    this.bootstrap = null;
    this.palette = null;
    this.started = true;
    await this.boot();
  }

  private readonly onRequestSettings = (event: CustomEvent<Bootstrap>): void => {
    event.stopPropagation();
    this.bootstrap = event.detail;
  };

  private modeTemplate(mode: LaunchMode) {
    if (!this.bootstrap || !this.palette || !this.themeController) {
      return nothing;
    }
    if (mode === 'reading') {
      return html`
        <ts-reading-view
          .bootstrap=${this.bootstrap}
          .fileFontFamily=${this.fileFontFamily}
          .fontWarning=${this.fontWarning}
          @request-settings=${this.onRequestSettings}
        ></ts-reading-view>
      `;
    }
    return html`
      <ts-settings-view
        .bootstrap=${this.bootstrap}
        .palette=${this.palette}
        .themeController=${this.themeController}
        .fileFontFamily=${this.fileFontFamily}
        .startupFontWarning=${this.fontWarning}
      ></ts-settings-view>
    `;
  }

  render() {
    if (this.loading) {
      return html`
        <div class="app-boot" role="status">
          <div class="app-boot-mark">TaskScreen</div>
          <div class="app-boot-text">正在加载配色与任务…</div>
        </div>
      `;
    }

    if (this.error) {
      return html`
        <div class="app-error" role="alert">
          <h1>TaskScreen 启动失败</h1>
          <p>${this.error}</p>
          <div class="app-error-actions">
            <button class="system-button" @click=${this.retry}>重试</button>
            <button class="system-button" @click=${() => void quitApp()}>退出</button>
          </div>
        </div>
      `;
    }

    return this.bootstrap ? this.modeTemplate(this.bootstrap.mode) : nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'ts-app': TsApp;
  }
}
