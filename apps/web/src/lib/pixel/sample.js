// Adapted from AnticPan/mini-pixel-art (MIT). See scripts/licenses/mini-pixel-art.txt.
// docs/index.html and mini_pixel_art_onnx.py at b0ba29f8994082ab1af89351bcce9f2d86919269.
export function caption(prompt, vocabulary) {
  const words = prompt.toLowerCase().match(/[a-z0-9]+(?:[-'][a-z0-9]+)*/g)?.slice(0, 12) || []
  const ids = new BigInt64Array(24)
  ids[12] = 2n
  if (!words.some(w => Object.hasOwn(vocabulary, w))) {
    throw new Error('Try a short English description such as a blue shield or a green apple.')
  }
  words.forEach((word, i) => {
    ids[i] = Object.hasOwn(vocabulary, word) ? BigInt(vocabulary[word]) : 1n
  })
  return ids
}

function gaussian(seed) {
  const random = () => {
    seed |= 0
    seed = seed + 0x6d2b79f5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  const noise = new Float32Array(1024)
  for (let i = 0; i < noise.length; i += 2) {
    const radius = Math.sqrt(-2 * Math.log(Math.max(random(), 1e-12)))
    const angle = 2 * Math.PI * random()
    noise[i] = radius * Math.cos(angle)
    noise[i + 1] = radius * Math.sin(angle)
  }
  return noise
}

export async function denoise(seed, predict, reference) {
  const state = gaussian(seed)
  const times = Array.from({ length: 16 }, (_, i) => 1 - 0.95 * i / 15).concat(0)
  // An image-conditioned start uses the same flow path and prediction head.
  // Keep a fixed clean/noise pair outside the selection throughout sampling.
  let start = 0, clean, mask, noise
  if (reference) {
    const {rgba, strength, region} = reference
    if (rgba?.length !== 1024 || !(strength > 0 && strength <= 1)) throw Error('Invalid reference.')
    start = Math.min(15, Math.round((1-strength)*15/.95))
    clean = new Float32Array(1024)
    mask = new Uint8Array(256)
    noise = state.slice()
    for (let p=0; p<256; ++p) {
      const x = (p%16 + .5)/16, y = (Math.floor(p/16) + .5)/16
      mask[p] = +(x>=region.x && x<region.x+region.w && y>=region.y && y<region.y+region.h)
      for (let channel=0; channel<4; ++channel) {
        const i = p+channel*256
        clean[i] = rgba[p*4+channel]/127.5 - 1
        state[i] = times[start]*noise[i]+(1-times[start])*clean[i]
      }
    }
    if (!mask.some(Boolean)) throw Error('The picture selection is too small. Choose a larger area.')
  }
  for (let step = start; step < 16; step++) {
    const output = await predict(state, times[step], step)
    const ratio = times[step + 1] / times[step]
    for (let i = 0; i < state.length; i++) {
      if (mask && !mask[i%256]) {
        state[i] = times[step+1]*noise[i]+(1-times[step+1])*clean[i]
        continue
      }
      const base = output[1024 + i]
      const guidance = i < 768 ? 1.5 : 1
      state[i] = ratio * state[i] + (1 - ratio) * (base + guidance * (output[i] - base))
    }
  }
  return state
}

export function decode(state, palette) {
  const rgba = new Uint8ClampedArray(1024)
  const colors = Float32Array.from(palette, p => p / 127.5 - 1)
  for (let i = 0; i < 256; i++) {
    if (state[768 + i] < 0) continue
    let best = Infinity, color = 0
    for (let j = 3; j < colors.length; j += 3) {
      const distance = (state[i] - colors[j])**2 + (state[i+256] - colors[j+1])**2 + (state[i+512] - colors[j+2])**2
      if (distance < best) {
        best = distance
        color = j
      }
    }
    if (color > 0) {
      rgba.set(palette.subarray(color, color+3), i*4)
      rgba[i*4+3] = 255
    }
  }
  if (!rgba.some(x => x)) throw new Error('The picture came out blank. Try a different description or seed.')
  return rgba
}
