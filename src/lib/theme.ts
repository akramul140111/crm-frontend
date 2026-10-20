const DEFAULT_BRAND = '#2f5bea';

function channel(value: string) {
  return Number.parseInt(value, 16) / 255;
}

function linearize(value: number) {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string) {
  const value = hex.slice(1);
  const [red, green, blue] = [
    channel(value.slice(0, 2)),
    channel(value.slice(2, 4)),
    channel(value.slice(4, 6)),
  ];
  return 0.2126 * linearize(red) + 0.7152 * linearize(green) + 0.0722 * linearize(blue);
}

function contrastRatio(first: string, second: string) {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Tenant primary colours are allowed only when white text on the colour meets
 * WCAG AA normal-text contrast. This prevents an inaccessible brand override.
 */
export function accessibleBrand(value?: string | null) {
  const color = value?.trim();
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return DEFAULT_BRAND;
  return contrastRatio(color, '#ffffff') >= 4.5 ? color : DEFAULT_BRAND;
}

export function brandContrast(color: string) {
  return contrastRatio(color, '#ffffff') >= 4.5 ? '#ffffff' : '#111827';
}
