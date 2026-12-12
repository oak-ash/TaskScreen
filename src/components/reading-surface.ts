import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { createRef, ref } from 'lit/directives/ref.js';

import { DEFAULT_DISPLAY } from '../defaults';
import { cssFontFamily } from '../theme/fonts';
import type { DisplaySettings, TaskData } from '../types';

@customElement('ts-reading-surface')
export class ReadingSurface extends LitElement {
  @property({ attribute: false }) task: TaskData | null = null;
  @property({ attribute: false }) display: DisplaySettings = DEFAULT_DISPLAY;
  @property() fontFamily = '';

  private resizeObserver: ResizeObserver | null = null;
  private fitFrame = 0;
  private fontApplied = false;
  private readonly surfaceRef = createRef<HTMLDivElement>();

  createRenderRoot(): HTMLElement | DocumentFragment {
    return this;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.resizeObserver = new ResizeObserver(() => this.scheduleFit());
    this.resizeObserver.observe(this);
    void document.fonts.ready.then(() => this.scheduleFit());
  }

  disconnectedCallback(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    cancelAnimationFrame(this.fitFrame);
    super.disconnectedCallback();
  }

  protected updated(): void {
    const surface = this.surfaceRef.value;
    if (surface) {
      const family = this.fontFamily || cssFontFamily(this.display.font, null);
      surface.style.setProperty('--reading-bg', this.display.background);
      surface.style.setProperty('--reading-fg', this.display.textColor);
      surface.style.setProperty('--reading-font', family);
      // Keep the direct declarations in sync with the custom properties.
      // WebView2 has been observed to paint the fallback face on the first
      // reading frame when only the custom property changes.
      surface.style.backgroundColor = this.display.background;
      surface.style.color = this.display.textColor;
      if (!this.fontApplied) {
        surface.style.fontFamily = 'inherit';
        void surface.offsetWidth;
        this.fontApplied = true;
      }
      surface.style.fontFamily = family;
      surface.style.fontWeight =
        this.display.font.kind === 'default' ? '700' : '400';
    }
    this.scheduleFit();
  }

  private scheduleFit(): void {
    cancelAnimationFrame(this.fitFrame);
    this.fitFrame = requestAnimationFrame(() => this.fit());
  }

  /**
   * Shrinks the whole surface when a class has many goals. The design width is
   * the container width, so the same calculation works for the full-screen
   * reading view and for the small 16:9 preview.
   */
  private fit(): void {
    const root = this.querySelector<HTMLElement>('.reading-surface');
    if (!root) {
      return;
    }
    const panes = Array.from(root.querySelectorAll<HTMLElement>('.reading-pane'));
    if (panes.length === 0) {
      return;
    }
    root.style.setProperty('--reading-fit', '1');
    let scale = 1;
    let guard = 0;
    const overflows = () =>
      panes.some((pane) => pane.scrollHeight > pane.clientHeight + 1);
    while (overflows() && scale > 0.35 && guard < 20) {
      scale = Math.max(0.35, scale * 0.92);
      root.style.setProperty('--reading-fit', scale.toFixed(3));
      guard += 1;
    }
  }

  render() {
    const main = this.task?.main;
    const secondary = this.task?.secondary ?? [];
    const hasSecondary = secondary.length > 0;

    return html`
      <div
        class="reading-surface ${hasSecondary ? 'has-secondary' : ''}"
        data-font=${this.display.font.kind}
        ${ref(this.surfaceRef)}
      >
        <div class="reading-pane main-pane">
          <div class="pane-inner">
            <h1 class="reading-title">${main?.course ?? ''}早读任务:</h1>
            <ol class="reading-goals">
              ${(main?.goals ?? []).map(
                (goal) => html`<li>背诵${goal.rangeA}${goal.rangeB}</li>`,
              )}
            </ol>
          </div>
        </div>

        ${hasSecondary
          ? html`
              <div class="reading-divider" aria-hidden="true"></div>
              <div class="reading-pane secondary-pane">
                <div class="pane-inner">
                  <h1 class="reading-title">次要任务:</h1>
                  <ol class="reading-goals">
                    ${secondary.map(
                      (goal) =>
                        html`<li>背诵${goal.course}${goal.rangeA}${goal.rangeB}</li>`,
                    )}
                  </ol>
                </div>
              </div>
            `
          : nothing}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'ts-reading-surface': ReadingSurface;
  }
}
