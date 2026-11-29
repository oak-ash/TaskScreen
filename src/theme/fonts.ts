import { loadFontBytes } from '../api';
import type { ReadingFont } from '../types';

const DEFAULT_STACK =
  "'HarmonyOS Sans SC', 'Noto Sans CJK SC', 'Source Han Sans SC', 'Microsoft YaHei', 'WenQuanYi Micro Hei', 'Segoe UI', sans-serif";

const loadedFamilies = new Set<string>();
const inFlight = new Map<string, Promise<string>>();

export function escapeFontFamily(family: string): string {
  return family.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\r\n]/g, ' ');
}

export function cssFontFamily(font: ReadingFont, loadedFileFamily: string | null): string {
  switch (font.kind) {
    case 'default':
      return DEFAULT_STACK;
    case 'system':
      return `'${escapeFontFamily(font.family)}', 'Noto Sans CJK SC', 'Source Han Sans SC', 'Microsoft YaHei', 'WenQuanYi Micro Hei', 'Segoe UI', sans-serif`;
    case 'file':
      return loadedFileFamily
        ? `'${escapeFontFamily(loadedFileFamily)}', 'HarmonyOS Sans SC', 'Noto Sans CJK SC', 'Source Han Sans SC', 'Microsoft YaHei', sans-serif`
        : DEFAULT_STACK;
  }
}

export interface FontLoadResult {
  family: string | null;
  warning: string | null;
}

/**
 * Loads a user-provided font file through the FontFace API. The bytes come from
 * the Rust command so the webview never needs the asset protocol or fs scope.
 */
export async function ensureReadingFont(font: ReadingFont): Promise<FontLoadResult> {
  if (font.kind !== 'file') {
    return { family: null, warning: null };
  }
  if (loadedFamilies.has(font.family)) {
    return { family: font.family, warning: null };
  }

  let task = inFlight.get(font.family);
  if (!task) {
    task = (async () => {
      const buffer = await loadFontBytes(font.path);
      const face = new FontFace(font.family, buffer, { display: 'block' });
      await face.load();
      document.fonts.add(face);
      loadedFamilies.add(font.family);
      return font.family;
    })();
    inFlight.set(font.family, task);
  }

  try {
    const family = await task;
    return { family, warning: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      family: null,
      warning: `自定义字体加载失败，已回退默认字体：${message}`,
    };
  } finally {
    inFlight.delete(font.family);
  }
}
