/**
 * Indexed WebM for the two tracks the studio produces. Container timestamps are in milliseconds.
 * https://www.webmproject.org/docs/container/ and https://www.matroska.org/technical/codec_specs.html#a_opus
 */
type Bytes = Uint8Array<ArrayBuffer>;
export interface WebmVideo { ms: number; key: boolean; data: Bytes }
export interface OpusAudio { head: Bytes; packets: Bytes[] }
interface WebmOptions { width: number; height: number; durationSec: number; video: WebmVideo[]; audio: OpusAudio }

export const FPS = 30;
export const SAMPLE_RATE = 48_000;
export const PACKET_MS = 20;

// EBML elements are an ID, a variable-length size, then the payload.
function uint(value: number, width = 1): Bytes {
  while (value >= 256 ** width) width++;
  const bytes = new Uint8Array(width);
  for (let i = width - 1; i >= 0; i--) { bytes[i] = value % 256; value = Math.floor(value / 256); }
  return bytes;
}
function size(length: number): Bytes {
  let width = 1;
  // The all-ones value is reserved for an unknown length.
  while (length >= 2 ** (7 * width) - 1) width++;
  const bytes = uint(length, width);
  bytes[0] = bytes[0]! | (0x80 >> (width - 1));
  return bytes;
}
function join(parts: Bytes[]): Bytes {
  const bytes = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) { bytes.set(part, offset); offset += part.length; }
  return bytes;
}
function tag(id: number, ...parts: Bytes[]): Bytes {
  return join([uint(id), size(parts.reduce((n, part) => n + part.length, 0)), ...parts]);
}
const integer = (id: number, value: number) => tag(id, uint(value));
const text = (id: number, value: string) => tag(id, new TextEncoder().encode(value));
function float(id: number, value: number): Bytes {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, value);
  return tag(id, bytes);
}

const INFO = 0x1549a966, TRACKS = 0x1654ae6b, CUES = 0x1c53bb6b;
const header = tag(0x1a45dfa3,
  integer(0x4286, 1), integer(0x42f7, 1), integer(0x42f2, 4), integer(0x42f3, 8),
  text(0x4282, 'webm'), integer(0x4287, 4), integer(0x4285, 2));

// Fixed-width offsets let us compute the index size before we know the cluster locations.
const seek = (id: number, offset: number) => tag(0x4dbb, tag(0x53ab, uint(id)), tag(0x53ac, uint(offset, 8)));
const index = (info: number, tracks: number, cues: number) => tag(0x114d9b74, seek(INFO, info), seek(TRACKS, tracks), seek(CUES, cues));
const cue = (ms: number, offset: number) => tag(0xbb, integer(0xb3, ms), tag(0xb7, integer(0xf7, 1), integer(0xf1, offset)));

function block(track: 1 | 2, ms: number, key: boolean, bytes: Bytes, extra?: Bytes): Bytes {
  // SimpleBlock carries its keyframe flag. A BlockGroup without references is a keyframe.
  const prefix = Uint8Array.of(0x80 | track, ms >> 8, ms, key && !extra ? 0x80 : 0);
  return extra ? tag(0xa0, tag(0xa1, prefix, bytes), extra) : tag(0xa3, prefix, bytes);
}

export function muxWebm({ width, height, durationSec, video, audio }: WebmOptions): Blob {
  if (!Number.isFinite(durationSec) || durationSec <= 0) throw new Error('The video needs a positive duration.');
  if (!video[0]?.key || video[0].ms !== 0) throw new Error('The video has no initial keyframe.');
  const { head, packets } = audio;
  if (head.length < 19 || new TextDecoder().decode(head.subarray(0, 8)) !== 'OpusHead' || head[9] !== 2) {
    throw new Error('The browser returned an invalid stereo Opus header.');
  }
  const delay = (head[10]! + 256 * head[11]!) / SAMPLE_RATE;
  const audioMs = (durationSec + delay) * 1000;
  const count = Math.ceil(audioMs / PACKET_MS);
  if (packets.length < count) throw new Error('The browser did not encode the full soundtrack.');
  const trimNs = Math.round((count * PACKET_MS - audioMs) * 1e6);
  // DiscardPadding is signed, in nanoseconds. Trim only the last packet.
  const padding = trimNs > 0 ? tag(0x75a2, uint(trimNs, 4)) : undefined;
  const info = tag(INFO, integer(0x2ad7b1, 1_000_000), float(0x4489, durationSec * 1000),
    text(0x4d80, 'OpenHeyGen'), text(0x5741, 'OpenHeyGen'));
  const tracks = tag(TRACKS,
    tag(0xae, integer(0xd7, 1), integer(0x73c5, 1), integer(0x83, 1), text(0x86, 'V_VP8'),
      integer(0x23e383, Math.round(1e9 / FPS)), tag(0xe0, integer(0xb0, width), integer(0xba, height))),
    tag(0xae, integer(0xd7, 2), integer(0x73c5, 2), integer(0x83, 2), text(0x86, 'A_OPUS'), tag(0x63a2, head),
      integer(0x56aa, Math.round(delay * 1e9)), integer(0x56bb, 80_000_000),
      tag(0xe1, float(0xb5, SAMPLE_RATE), integer(0x9f, 2))));

  const infoAt = index(0, 0, 0).length;
  const tracksAt = infoAt + info.length;
  let offset = tracksAt + tracks.length;
  const clusters: Blob[] = [], cues: Bytes[] = [];
  let vi = 0, ai = 0;
  while (vi < video.length) {
    const start = video[vi]!.ms;
    cues.push(cue(start, offset));
    const blocks = [integer(0xe7, start)];
    // Interleave by presentation time. Each cluster begins with a seekable keyframe.
    do {
      const frame = video[vi++]!;
      const next = video[vi]?.ms ?? Infinity;
      if (next <= frame.ms || frame.ms - start > 32767) throw new Error('Invalid video timestamp.');
      // Canvas-only encoders can hold an unchanged still for several ticks with BlockDuration.
      const length = Math.min(next, Math.round(durationSec * 1000)) - frame.ms;
      const hold = frame.key && length > Math.ceil(1000 / FPS) ? integer(0x9b, length) : undefined;
      blocks.push(block(1, frame.ms - start, frame.key, frame.data, hold));
      while (ai < count && ai * PACKET_MS < next) {
        blocks.push(block(2, ai * PACKET_MS - start, true, packets[ai]!, ai === count - 1 ? padding : undefined));
        ai++;
      }
    } while (vi < video.length && !video[vi]!.key);
    const cluster = new Blob([tag(0x1f43b675, ...blocks)]);
    clusters.push(cluster);
    offset += cluster.size;
  }
  const table = tag(CUES, join(cues));
  return new Blob([header, uint(0x18538067), size(offset + table.length), index(infoAt, tracksAt, offset),
    info, tracks, ...clusters, table], { type: 'video/webm' });
}
