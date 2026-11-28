import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

@customElement('ts-preset-input')
export class PresetInput extends LitElement {
  @property() label = '';
  @property() value = '';
  @property({ attribute: false }) presets: string[] = [];
  @property() supportingText = '';
  @property() error = '';
  @state() private customMode = false;

  createRenderRoot(): HTMLElement | DocumentFragment {
    return this;
  }

  private emit(value: string): void {
    this.dispatchEvent(
      new CustomEvent('value-change', {
        detail: value,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private onSelect(event: Event): void {
    const select = event.currentTarget as HTMLElement & { value: string };
    const value = select.value;
    if (value === '__custom__') {
      this.customMode = true;
      void this.updateComplete.then(() => {
        this.querySelector<HTMLElement>('md-outlined-text-field')?.focus();
      });
      return;
    }
    this.customMode = false;
    this.emit(value);
  }

  private onInput(event: Event): void {
    const field = event.currentTarget as HTMLElement & { value: string };
    this.emit(field.value);
  }

  render() {
    const isPreset = this.presets.includes(this.value);
    const showCustom =
      this.presets.length === 0 || this.customMode || !isPreset;

    if (this.presets.length === 0) {
      return html`
        <md-outlined-text-field
          class="preset-text-field"
          label=${this.label}
          .value=${this.value}
          supporting-text=${this.supportingText}
          ?error=${Boolean(this.error)}
          error-text=${this.error}
          @input=${this.onInput}
        ></md-outlined-text-field>
      `;
    }

    return html`
      <div class="preset-input">
        <md-outlined-select
          class="preset-select"
          label=${`${this.label}预设`}
          @change=${this.onSelect}
        >
          ${this.presets.map(
            (preset) => html`
              <md-select-option
                value=${preset}
                ?selected=${!showCustom && preset === this.value}
              >
                <div slot="headline">${preset}</div>
              </md-select-option>
            `,
          )}
          <md-select-option value="__custom__" ?selected=${showCustom}>
            <div slot="headline">自定义…</div>
          </md-select-option>
        </md-outlined-select>
        ${showCustom
          ? html`
              <md-outlined-text-field
                class="preset-text-field"
                label=${this.label}
                .value=${this.value}
                supporting-text=${this.supportingText}
                ?error=${Boolean(this.error)}
                error-text=${this.error}
                @input=${this.onInput}
              ></md-outlined-text-field>
            `
          : nothing}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'ts-preset-input': PresetInput;
  }
}
