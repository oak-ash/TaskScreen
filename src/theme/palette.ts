import { getCurrentWindow } from '@tauri-apps/api/window';
import type { M3Palette, ThemeMode } from '../types';

type ResolvedTheme = 'light' | 'dark';

/**
 * Writes the generated semantic roles to :root and swaps the full scheme when
 * the preference is "system". The app defaults to dark, so OS changes are only
 * observed while the user explicitly asks to follow the system.
 */
export class ThemeController {
  private readonly palette: M3Palette;
  private preference: ThemeMode;
  private resolved: ResolvedTheme = 'dark';
  private media: MediaQueryList | null = null;
  private unlisten: (() => void) | null = null;
  private attached = false;
  private disposed = false;

  constructor(palette: M3Palette, preference: ThemeMode) {
    this.palette = palette;
    this.preference = preference;
  }

  start(): void {
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    this.resolved =
      this.preference === 'system' ? (systemDark ? 'dark' : 'light') : this.preference;
    this.apply(this.resolved);
    if (this.preference === 'system') {
      void this.attachSystemListeners();
    }
  }

  async setPreference(preference: ThemeMode): Promise<void> {
    this.preference = preference;
    if (preference === 'system') {
      await this.attachSystemListeners();
      this.apply(this.systemTheme());
      return;
    }
    this.detachSystemListeners();
    this.apply(preference);
  }

  dispose(): void {
    this.disposed = true;
    this.detachSystemListeners();
  }

  private systemTheme(): ResolvedTheme {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  private apply(theme: ResolvedTheme): void {
    if (this.disposed) {
      return;
    }
    this.resolved = theme;
    const scheme = theme === 'dark' ? this.palette.dark : this.palette.light;
    const root = document.documentElement;
    for (const [role, value] of Object.entries(scheme)) {
      root.style.setProperty(`--md-sys-color-${role}`, value);
    }
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
  }

  private readonly onMediaChange = (): void => {
    if (this.preference === 'system') {
      this.apply(this.media?.matches ? 'dark' : 'light');
    }
  };

  private async attachSystemListeners(): Promise<void> {
    if (this.attached || this.disposed) {
      return;
    }
    this.attached = true;
    this.media = window.matchMedia('(prefers-color-scheme: dark)');
    this.media.addEventListener('change', this.onMediaChange);

    try {
      const window = getCurrentWindow();
      const unlisten = await window.onThemeChanged(({ payload }) => {
        if (this.preference !== 'system') {
          return;
        }
        if (payload === 'light' || payload === 'dark') {
          this.apply(payload);
        } else {
          this.apply(this.systemTheme());
        }
      });
      if (this.disposed) {
        unlisten();
        return;
      }
      this.unlisten = unlisten;
    } catch {
      // matchMedia above remains the fallback when the Tauri event is
      // unavailable (for example, in a non-Tauri browser preview).
      this.unlisten = null;
    }
  }

  private detachSystemListeners(): void {
    this.attached = false;
    this.media?.removeEventListener('change', this.onMediaChange);
    this.media = null;
    this.unlisten?.();
    this.unlisten = null;
  }
}
