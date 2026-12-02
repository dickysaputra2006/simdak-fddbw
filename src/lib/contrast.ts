export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

/**
 * Mengurai warna heksadesimal (#RRGGBB) menjadi nilai RGB 0-255.
 */
export function parseHexColor(hex: string): RgbColor {
  const cleaned = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    throw new Error(`Format warna heksadesimal tidak sah: ${hex}`);
  }
  return {
    r: Number.parseInt(cleaned.slice(0, 2), 16),
    g: Number.parseInt(cleaned.slice(2, 4), 16),
    b: Number.parseInt(cleaned.slice(4, 6), 16),
  };
}

/**
 * Menggabungkan warna depan ber-alpha (0-1) di atas warna latar solid.
 */
export function compositeOver(fg: RgbColor, alpha: number, bg: RgbColor): RgbColor {
  const clamped = Math.min(1, Math.max(0, alpha));
  return {
    r: fg.r * clamped + bg.r * (1 - clamped),
    g: fg.g * clamped + bg.g * (1 - clamped),
    b: fg.b * clamped + bg.b * (1 - clamped),
  };
}

function channelToLinear(value255: number): number {
  const srgb = value255 / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

/**
 * Menghitung luminansi relatif menurut rumus resmi WCAG 2.1.
 */
export function relativeLuminance(color: RgbColor): number {
  const r = channelToLinear(color.r);
  const g = channelToLinear(color.g);
  const b = channelToLinear(color.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Menghitung rasio kontras WCAG 2.1 antara dua warna RGB.
 */
export function contrastRatio(foreground: RgbColor, background: RgbColor): number {
  const lum1 = relativeLuminance(foreground);
  const lum2 = relativeLuminance(background);
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Token warna status resmi SIMDAK FDDBW untuk verifikasi kontras otomatis.
 */
export const STATUS_COLOR_TOKENS = {
  DISETUJUI: {
    dotHex: "#10B981",
    lightBgHex: "#D1FAE5",
    lightFgHex: "#065F46",
    darkAlpha: 0.15,
    darkFgHex: "#E6F2EE",
  },
  MENUNGGU_VERIFIKASI: {
    dotHex: "#F59E0B",
    lightBgHex: "#FEF3C7",
    lightFgHex: "#92400E",
    darkAlpha: 0.15,
    darkFgHex: "#E6F2EE",
  },
  PERLU_REVISI: {
    dotHex: "#EF4444",
    lightBgHex: "#FEE2E2",
    lightFgHex: "#991B1B",
    darkAlpha: 0.15,
    darkFgHex: "#E6F2EE",
  },
  BELUM_DIUNGGAH: {
    dotHex: "#94A3B8",
    lightBgHex: "#F1F5F9",
    lightFgHex: "#475569",
    darkAlpha: 0.15,
    darkFgHex: "#E6F2EE",
  },
} as const;
