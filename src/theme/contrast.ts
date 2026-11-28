const HEX_SHORT = /^#[0-9a-fA-F]{3}$/;
const HEX_LONG = /^#[0-9a-fA-F]{6}$/;

/** Normalises #rgb/#rrggbb to lowercase #rrggbb, or returns null. */
export function normalizeHex(value: string): string | null {
  const trimmed = value.trim();
  if (HEX_SHORT.test(trimmed)) {
    const [r, g, b] = trimmed.slice(1).split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (HEX_LONG.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return null;
}

function channel(value: number): number {
  const srgb = value / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const normalized = normalizeHex(hex);
  if (!normalized) {
    throw new Error(`Invalid colour: ${hex}`);
  }
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 2.x contrast ratio, 1..21. */
export function contrastRatio(foreground: string, background: string): number {
  const fg = relativeLuminance(foreground);
  const bg = relativeLuminance(background);
  const lighter = Math.max(fg, bg);
  const darker = Math.min(fg, bg);
  return (lighter + 0.05) / (darker + 0.05);
}

export function readingContrastWarning(background: string, textColor: string): string | null {
  const bg = normalizeHex(background);
  const fg = normalizeHex(textColor);
  if (!bg || !fg) {
    return '颜色格式应为 #RRGGBB';
  }
  const ratio = contrastRatio(fg, bg);
  if (ratio >= 4.5) {
    return null;
  }
  return `当前文字/背景对比度约 ${ratio.toFixed(1)}:1，低于 4.5:1，远距离观看可能吃力。`;
}
