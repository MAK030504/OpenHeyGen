import { wrapText } from '@openheygen/studio-core';

export interface Cue {
  start: number;
  end: number;
  text: string;
}
const seconds = (t: string) =>
  t
    .replace(',', '.')
    .split(':')
    .reduce((n, part) => 60 * n + Number(part), 0);
export function captions(text: string): Cue[] {
  return text
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .flatMap((block) => {
      const m = block.match(/([\d:.,]+)\s*-->\s*([\d:.,]+)[^\n]*\n([\s\S]+)/);
      if (!m) return [];
      const start = seconds(m[1]!),
        end = seconds(m[2]!);
      return start >= 0 && end > start
        ? [
            {
              start,
              end,
              text: m[3]!
                .replace(/<[^>]+>/g, '')
                .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')
                .replace(/\s+/g, ' ')
                .trim(),
            },
          ]
        : [];
    });
}
export function highlights(cues: Cue[], notes: string, total: number, max: number) {
  const words = notes.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [];
  const points = (c: Cue) =>
    words.filter((w) => c.text.toLowerCase().includes(w)).length * 10 +
    Number(/[?!]/.test(c.text)) * 3 +
    Math.min(2, c.text.length / 60);
  const best = [...cues].sort((a, b) => points(b) - points(a));
  const picks: Cue[] = [];
  for (const cue of best) {
    const start = Math.min(Math.max(0, total - max), Math.max(0, cue.start - 1)),
      end = Math.min(total, start + max);
    if (!picks.some((p) => p.start < end && p.end > start)) picks.push({ start, end, text: cue.text });
    if (picks.length === 5) break;
  }
  return picks;
}
export const captionColors = ['#eeeeee', '#7dffc4', '#6feaff', '#ffffff', '#ffd84d'];
export function paintCaptions(cues: Cue[], style: number, start: number, position = 0.84,
  options?: { font: string; color: string; scale: number }) {
  return (ctx: CanvasRenderingContext2D, time: number) => {
    const cue = cues.find((c) => c.start <= start + time && c.end > start + time);
    if (!cue || style < 1) return;
    const w = ctx.canvas.width, h = ctx.canvas.height;
    ctx.save();
    let sz = Math.max(1,Math.round(Math.min(w, h) * 0.055 * (options?.scale ?? 1)));
    let lines: string[];
    do {
      ctx.font = `800 ${sz}px ${options?.font ?? 'system-ui'}`;
      lines = wrapText(cue.text,w * .84,text=>ctx.measureText(text).width).lines;
      if (lines.length * sz * 1.25 < h * .86 || sz <= 1) break;
      sz = Math.max(1,sz * .8);
    } while (true);
    const baseline = Math.min(h * .92,Math.max(h*.06 + lines.length*sz*1.25, h*position));
    ctx.textAlign = 'center';
    ctx.fillStyle = options?.color ?? captionColors[style - 1]!;
    ctx.strokeStyle = style === 4 ? '#bb1420' : '#111';
    ctx.lineWidth = sz * 0.18;
    ctx.lineJoin = 'round';
    lines.forEach((l, i) => {
      const y = baseline - (lines.length - i - 1) * sz * 1.25;
      ctx.strokeText(l, w / 2, y, w * 0.88);
      ctx.fillText(l, w / 2, y, w * 0.88);
    });
    ctx.restore();
  };
}
