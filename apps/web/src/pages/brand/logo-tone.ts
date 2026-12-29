export type LogoTone = 'light' | 'dark';

/** Reads RGBA pixels. A picture without see-through parts brings its own background, so it has no tone. */
export function logoTone(pixels: ArrayLike<number>): LogoTone | undefined {
  let clear = 0; let shown = 0; let pale = 0; let deep = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3]! < 128) { clear++; continue; }
    const [r, g, b] = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    shown++; if (luminance > 0.6) pale++; else if (luminance < 0.18) deep++;
  }
  // A few soft edges do not make a picture see-through.
  if (!shown || clear < (clear + shown) * 0.05 || Math.max(pale, deep) < shown * 0.2) return undefined;
  return pale > deep ? 'light' : 'dark';
}
