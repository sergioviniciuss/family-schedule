import type { Location } from '@/types';

const FALLBACK = '#6b7280';

export function locationColor(location: Pick<Location, 'color'>): string {
  return /^#[0-9a-f]{6}$/i.test(location.color ?? '') ? location.color! : FALLBACK;
}

/** Pick dark or light text, whichever is easier to read on the given #rrggbb color. */
export function textColorOn(background: string): string {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(background.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return luminance > 0.19 ? '#111827' : '#ffffff';
}
