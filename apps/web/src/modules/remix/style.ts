import { canvas, convert } from '../common/convert.ts';
import type { Media } from '../common/files.tsx';
import { processFrames } from '../common/process-frames.ts';
import { withVision } from '../common/vision.ts';
import type { VisionModel } from '../common/vision-models.ts';
import type { LOOKS } from './looks.tsx';

export type PaintModel = Exclude<VisionModel, 'Detail'>;
export const paintModels: PaintModel[] = ['Mosaic', 'Candy', 'Udnie'];
type Progress = (fraction: number) => void;

// ONNX_HUB_MANIFEST.json at the revision pinned in common/vision-models.ts lists
// [1,3,224,224] for both ports of all three models. Use RGB planes in [0,255].
const side = 224;
const pixels = side * side;
function rgbPlanes(rgba: Uint8ClampedArray) {
  const data = new Float32Array(3 * pixels);
  for (let i = 0; i < pixels; i++) {
    data[i] = rgba[4*i]!;
    data[pixels+i] = rgba[4*i+1]!;
    data[2*pixels+i] = rgba[4*i+2]!;
  }
  return data;
}

function paintPlanes(rgba: Uint8ClampedArray, planes: Float32Array) {
  if (planes.length !== 3 * pixels) throw Error('The style model returned an unexpected frame size. Try another style.');
  // Uint8ClampedArray clips the model output. Leave the source alpha alone.
  for (let i = 0; i < pixels; i++) {
    rgba[4*i] = planes[i]!;
    rgba[4*i+1] = planes[pixels+i]!;
    rgba[4*i+2] = planes[2*pixels+i]!;
  }
}

export async function restyle(media: Media, model: PaintModel, amount: number, signal: AbortSignal, progress: Progress) {
  if (!paintModels.includes(model) || !(amount > 0 && amount <= 1)) throw Error('Choose an art style and strength.');
  const { width, height } = media;
  if (width * height > 3840 * 2160) throw Error('Choose a clip up to 4K.');
  const surface = canvas(side, side).getContext('2d', { willReadFrequently: true })!;
  surface.imageSmoothingQuality = 'high';
  return withVision(model, signal, progress, (infer, tick) =>
    processFrames(media, media, async (source, target) => {
      surface.globalCompositeOperation = 'copy';
      surface.drawImage(source, 0, 0, side, side);
      const image = surface.getImageData(0, 0, side, side);
      const output = await infer(rgbPlanes(image.data), [1, 3, side, side]);
      signal.throwIfAborted();
      paintPlanes(image.data, output);
      surface.putImageData(image, 0, 0);

      // Blend against the full-size original so a light style preserves fine detail.
      target.save();
      target.globalCompositeOperation = 'copy';
      target.drawImage(source, 0, 0);
      target.globalCompositeOperation = 'source-over';
      target.globalAlpha = amount;
      target.imageSmoothingQuality = 'high';
      target.drawImage(surface.canvas, 0, 0, width, height);
      target.restore();
    }, signal, tick),
  );
}

export function filterClip(media: Media, look: typeof LOOKS[number], signal: AbortSignal, progress: Progress) {
  const probe = canvas(1, 1).getContext('2d')!;
  if (!('filter' in probe)) throw Error('This browser cannot apply video filters. Choose a local art style or use a recent Chrome.');
  probe.filter = look.filter;
  if (probe.filter === 'none') throw Error('This filter is not supported here. Choose another style.');
  const colors = look.wash?.match(/rgb\([^)]+\)/g);
  return convert(media, {
    width: media.width, height: media.height, filter: look.filter,
    paint(g) {
      if (colors?.length !== 2) return;
      // Match the direction, opacity and blend mode of the gallery preview.
      const angle = 125 * Math.PI / 180;
      const x = media.width / 2, y = media.height / 2;
      const length = x * Math.abs(Math.sin(angle)) + y * Math.abs(Math.cos(angle));
      const dx = length * Math.sin(angle), dy = -length * Math.cos(angle);
      const wash = g.createLinearGradient(x-dx, y-dy, x+dx, y+dy);
      wash.addColorStop(0, colors[0]!);
      wash.addColorStop(1, colors[1]!);
      g.save();
      g.globalCompositeOperation = 'hard-light';
      g.globalAlpha = 0.8;
      g.fillStyle = wash;
      g.fillRect(0, 0, media.width, media.height);
      g.restore();
    },
  }, signal, progress);
}
