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
export function paintCaptions(cues: Cue[], style: number, start: number) {
  return (ctx: CanvasRenderingContext2D, time: number) => {
    const cue = cues.find((c) => c.start <= start + time && c.end > start + time);
    if (!cue || style < 1) return;
    const w = ctx.canvas.width,
      h = ctx.canvas.height,
      sz = Math.round(Math.min(w, h) * 0.055);
    ctx.save();
    ctx.font = `800 ${sz}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillStyle = ['', '#eee', '#7dffc4', '#6feaff', '#fff', '#ffd84d'][style]!;
    const lines: string[] = [];
    let line = '';
    for (const word of cue.text.split(' ')) {
      if (line && ctx.measureText(line + ' ' + word).width > w * 0.84) {
        lines.push(line);
        line = '';
      }
      line = (line + ' ' + word).trim();
    }
    lines.push(line);
    ctx.strokeStyle = style === 4 ? '#bb1420' : '#111';
    ctx.lineWidth = sz * 0.18;
    ctx.lineJoin = 'round';
    lines.forEach((l, i) => {
      const y = h * 0.84 - (lines.length - i - 1) * sz * 1.25;
      ctx.strokeText(l, w / 2, y, w * 0.88);
      ctx.fillText(l, w / 2, y, w * 0.88);
    });
    ctx.restore();
  };
}
