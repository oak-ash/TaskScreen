import { invoke } from '@tauri-apps/api/core';
import type {
  Bootstrap,
  FontImport,
  M3Palette,
  SaveResponse,
  TaskConfig,
} from './types';

export function getBootstrap(): Promise<Bootstrap> {
  return invoke<Bootstrap>('get_bootstrap');
}

export function saveConfig(config: TaskConfig): Promise<SaveResponse> {
  return invoke<SaveResponse>('save_config', { config });
}

export function clearTask(): Promise<TaskConfig> {
  return invoke<TaskConfig>('clear_task');
}

export function getM3Palette(accentColor: string | null): Promise<M3Palette> {
  return invoke<M3Palette>('get_m3_palette', { accentColor });
}

export async function fetchAccentColor(): Promise<string | null> {
  try {
    return await invoke<string | null>('plugin:window-integration|get_accent_color');
  } catch {
    return null;
  }
}

/**
 * The window-integration plugin exposes get_accent_color as an IPC command, not
 * as a public Rust function. The frontend fetches the OS colour, while all
 * parsing, fallback and palette generation still happen in the Rust command.
 */
export async function loadPalette(): Promise<M3Palette> {
  const accent = await fetchAccentColor();
  return getM3Palette(accent);
}

export function importFont(sourcePath: string): Promise<FontImport> {
  return invoke<FontImport>('import_font', { sourcePath });
}

export function loadFontBytes(path: string): Promise<ArrayBuffer> {
  return invoke<ArrayBuffer>('load_font_bytes', { path });
}

export function switchToSettings(): Promise<Bootstrap> {
  return invoke<Bootstrap>('switch_to_settings');
}

export function quitApp(): Promise<void> {
  return invoke<void>('quit_app');
}
