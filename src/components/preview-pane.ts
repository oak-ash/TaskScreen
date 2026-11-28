import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';

import { DEFAULT_DISPLAY } from '../defaults';
import type { DisplaySettings, TaskData } from '../types';
import './reading-surface';

@customElement('ts-preview-pane')
export class PreviewPane extends LitElement {
  @property({ attribute: false }) task: TaskData | null = null;
  @property({ attribute: false }) display: DisplaySettings = DEFAULT_DISPLAY;
  @property() fontFamily = '';

  createRenderRoot(): HTMLElement | DocumentFragment {
    return this;
  }

  render() {
    const hasContent =
      this.task !== null &&
      (this.task.main.course.trim().length > 0 ||
        this.task.main.goals.some(
          (goal) => goal.rangeA.trim() || goal.rangeB.trim(),
        ));

    return html`
      <div class="preview-frame">
        <div class="preview-stage">
          ${hasContent
            ? html`
                <ts-reading-surface
                  .task=${this.task}
                  .display=${this.display}
                  .fontFamily=${this.fontFamily}
                ></ts-reading-surface>
              `
            : html`<div class="preview-empty">
                <strong>预览区域</strong>
                <span>填写主任务后，这里会按 16:9 实时显示早读效果。</span>
              </div>`}
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'ts-preview-pane': PreviewPane;
  }
}
