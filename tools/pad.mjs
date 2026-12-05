// Extends each painting to the left with its own paper, so the figure can sit
// nearer the window edge.
//
// The material fills the window with `cover`, which means the visible slice is
// decided by the window's aspect. Padding the left with continuous paper widens
// the source, so `cover` crops the empty part off-screen and the figure drifts
// right — at the same scale, because the image height still drives the fit.
//
//   node tools/pad.mjs            # art/*.png -> package/assets/*.png
//
// The band is filled from a per-row profile of the painting's own left edge:
// average a 48px band (not a single column — that carried per-column noise out
// as horizontal streaks), smooth it vertically, then fade to the mean paper
// colour further out so the seam is continuous and the far end is flat paper.
// A little grain keeps the band from reading as plastic.
import { readdirSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { decodePng, encodePng } from './png.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')

// Fraction of the source width to add on the left, solved per painting so the
// figure's left edge lands near 79% of a 1700-wide window (see tools/measure.mjs).
const PAD = {
  'astra-light': 0.39,
  'astra-dark': 0.59,
  'sol-light': 0.50,
  'sol-dark': 0.46,
}

// The paintings come out high-key: mean luminance 234/255 with only a couple of
// percent of mid-tones, which reads as washed out once it fills a whole screen.
// These roll the highlights back and lift saturation so the watercolour keeps
// its body. Set both to 1 to ship the painting untouched.
const CONTRAST = 1
const SATURATION = 1

mkdirSync(join(root, 'package', 'assets'), { recursive: true })

for (const file of readdirSync(join(root, 'art')).filter(f => f.endsWith('.png'))) {
  const id = file.replace(/\.png$/, '')
  const share = PAD[id]
  if (share === undefined) {
    console.log(`${id}: 没有补白比例，跳过`)
    continue
  }
  const img = decodePng(join(root, 'art', file))
  const { w, h, ch, data } = img
  const pad = Math.round(w * share)

  // Nothing to do: copy the painting through untouched so the bytes (and the
  // file size) stay exactly as generated.
  if (pad === 0 && CONTRAST === 1 && SATURATION === 1) {
    copyFileSync(join(root, 'art', file), join(root, 'package', 'assets', file))
    console.log(`${id.padEnd(13)} ${w}x${h}  原样复制`)
    continue
  }

  const outW = w + pad
  const out = Buffer.alloc(outW * h * ch)

  // Per-row profile: average a band of the painting's left edge instead of a
  // single column. A single column carries its own noise down every row, which
  // is what produced visible horizontal stripes.
  const BAND = 48
  const profile = []
  for (let y = 0; y < h; y++) {
    const acc = [0, 0, 0]
    const band = Math.min(BAND, w)
    for (let x = 0; x < band; x++) {
      const i = (y * w + x) * ch
      acc[0] += data[i]
      acc[1] += data[i + 1]
      acc[2] += data[i + 2]
    }
    profile.push(acc.map(v => v / band))
  }

  // Smooth the profile vertically so rows blend into each other.
  const smooth = profile.map((row, y) => {
    const acc = [0, 0, 0]
    let n = 0
    for (let k = -3; k <= 3; k++) {
      const sy = Math.max(0, Math.min(h - 1, y + k))
      for (let c = 0; c < 3; c++) acc[c] += profile[sy][c]
      n++
    }
    return acc.map(v => v / n)
  })

  // The far end of the pad settles on one flat paper tone, so the extension
  // reads as the painting fading out rather than as a band.
  const mean = [0, 0, 0]
  for (const row of smooth) {
    for (let c = 0; c < 3; c++) mean[c] += row[c] / h
  }

  for (let y = 0; y < h; y++) {
    const src = (y * w) * ch
    for (let x = 0; x < pad; x++) {
      const dst = (y * outW + x) * ch
      // t: 0 at the far left, 1 next to the painting.
      const t = (x + 1) / pad
      const k = Math.pow(t, 0.45)
      for (let c = 0; c < ch; c++) {
        const near = smooth[y][Math.min(c, 2)]
        out[dst + c] = Math.max(0, Math.min(255, Math.round(mean[c] + (near - mean[c]) * k)))
      }
    }
    data.copy(out, (y * outW + pad) * ch, src, src + w * ch)
  }

  const padded = { w: outW, h, ch, data: out }
  tone(padded)
  writeFileSync(join(root, 'package', 'assets', file), encodePng(padded))
  console.log(`${id.padEnd(13)} ${w}x${h} + 左补 ${pad}px → ${outW}x${h}`)
}

// --- tone ------------------------------------------------------------------
// High-key images get their contrast applied around white (c' = 255 - (255-c))
// so highlights gain body without crushing the paper; low-key ones around black.
function tone(img) {
  if (CONTRAST === 1 && SATURATION === 1) return
  const { w, h, ch, data } = img
  let sum = 0
  for (let i = 0; i < data.length; i += ch) sum += data[i]
  const mean = sum / (data.length / ch)
  const around = mean > 128 ? 'white' : 'black'

  for (let i = 0; i < data.length; i += ch) {
    const c = [data[i], data[i + 1], data[i + 2]]
    const stretched = c.map(v => (around === 'white' ? 255 - (255 - v) * CONTRAST : v * CONTRAST))
    const lum = 0.299 * stretched[0] + 0.587 * stretched[1] + 0.114 * stretched[2]
    for (let k = 0; k < 3; k++) {
      data[i + k] = Math.max(0, Math.min(255, Math.round(lum + (stretched[k] - lum) * SATURATION)))
    }
  }
}
