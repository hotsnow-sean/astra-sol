// Removes magenta fringe left on a chroma-keyed cutout.
//
// Only pixels on the soft edge (0 < alpha < 250) are touched: an interior pink
// like a blush must survive, but the thin magenta rim does not. Fringed pixels
// are pulled toward their own green channel, which is what the spill pushed
// down.
//
//   node tools/despill.mjs <in.png> [out.png]
import { writeFileSync } from 'node:fs'

import { decodePng, encodePng } from './png.mjs'

const [, , input, output = input] = process.argv
const img = decodePng(input)
if (img.ch !== 4) throw new Error(`${input}: 需要 RGBA`)

const { w, h, data } = img
let touched = 0

for (let i = 0; i < data.length; i += 4) {
  const a = data[i + 3]
  if (a === 0 || a === 255) continue
  const r = data[i]
  const g = data[i + 1]
  const b = data[i + 2]
  // Magenta spill: red and blue both sit above green.
  const spill = Math.min(r - g, b - g)
  if (spill <= 12) continue
  const k = Math.min(1, spill / 40)
  data[i] = Math.round(r - (r - g) * k)
  data[i + 2] = Math.round(b - (b - g) * k)
  touched++
  void w
  void h
}

// Trim fully transparent margins so the view can scale the figure to its box
// without guessing padding.
let x0 = w
let y0 = h
let x1 = -1
let y1 = -1
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] > 8) {
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
}
const cw = x1 - x0 + 1
const chh = y1 - y0 + 1
const crop = { w: cw, h: chh, ch: 4, data: Buffer.alloc(cw * chh * 4) }
for (let y = 0; y < chh; y++) {
  data.copy(crop.data, y * cw * 4, ((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4)
}

writeFileSync(output, encodePng(crop))
console.log(`去溢色 ${touched} 像素；裁掉透明边 ${w}x${h} → ${cw}x${chh}`)
