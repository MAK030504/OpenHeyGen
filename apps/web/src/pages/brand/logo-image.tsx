import { useState } from 'react';
import { logoTone, type LogoTone } from './logo-tone.ts';

/** Small enough to read quickly, large enough to keep thin letters. */
const SIDE = 64;
function toneOf(image: HTMLImageElement): LogoTone | undefined {
  const scale = Math.min(1, SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return undefined;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return logoTone(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
}
/** A logo that tells the styles whether it is pale or dark, so it is never white on white or black on black. */
export function LogoImage({ src, alt }: { src: string; alt: string }) {
  const [tone, setTone] = useState<LogoTone>();
  return <img src={src} alt={alt} data-tone={tone} onLoad={(e) => setTone(toneOf(e.currentTarget))} />;
}
