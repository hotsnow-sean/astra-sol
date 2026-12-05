// Cuts the character out of its chroma backdrop properly.
//
// A plain chroma key leaves a halo: every edge pixel is a blend of foreground
// and backdrop, so its colour still carries magenta. Fading alpha alone cannot
// fix that — the fringe stays red on light backgrounds.
//
// The fix is colour decontamination (un-premultiplying): for an observed pixel
// `o = f*a + k*(1-a)`, the true foreground is `f = (o - k*(1-a)) / a`. With the
// backdrop colour known, the halo disappears instead of being merely faded.
//
//   node tools/cutout.mjs art/sol-pet-keyed.png art/sol-pet.png
//   node tools/cutout.mjs ... --preview out.png "#fdfaf3"   # check on a light bg
import { writeFileSync } from 'node:fs'

import { decodePng, encodePng } from './png.mjs'

const [, , input, output, ...rest] = process.argv
const previewAt = rest.indexOf('--preview')
const previewPath = previewAt >= 0 ? rest[previewAt + 1] : null
const previewBg = previewAt >= 0 ? rest[previewAt + 2] : null

// Sampled from the corners of the generated backdrop.
const KEY = [0xf1, 0x04, 0x99]
// Distance at which a pixel is considered pure backdrop, and pure foreground.
const CLEAR = 26
const SOLID = 96

const img = decodePng(input)
if (img.ch !== 3) throw new Error(`${input}: 需要 RGB 底图`)

const { w, h, data } = img
const out = { w, h, ch: 4, data: Buffer.alloc(w * h * 4) }

const clamp = v => Math.max(0, Math.min(255, Math.round(v)))

let cleared = 0
let edge = 0

for (let i = 0, j = 0; i < data.length; i += 3, j += 4) {
  const px = [data[i], data[i + 1], data[i + 2]]
  const dist = Math.sqrt(
    (px[0] - KEY[0]) ** 2 + (px[1] - KEY[1]) ** 2 + (px[2] - KEY[2]) ** 2,
  )
  let alpha = (dist - CLEAR) / (SOLID - CLEAR)
  alpha = Math.max(0, Math.min(1, alpha))

  if (alpha <= 0) {
    cleared++
    continue
  }

  // Recover the un-blended colour. Fully opaque pixels pass through untouched.
  if (alpha < 1) {
    edge++
    for (let c = 0; c < 3; c++) {
      out.data[j + c] = clamp((px[c] - KEY[c] * (1 - alpha)) / alpha)
    }
  }
  else {
    for (let c = 0; c < 3; c++) out.data[j + c] = px[c]
  }
  out.data[j + 3] = clamp(alpha * 255)
}

// Rim clean-up. Un-premultiplying only fixes pixels that ended up partially
// transparent; the outermost ring lands at full alpha with the backdrop colour
// baked in, so it keeps a pink rim on light backgrounds. Those pixels are always
// adjacent to transparency, which is exactly how they are found: desaturate any
// red/blue excess toward green within a couple of pixels of the cut.
const RIM = 5
const nearEdge = new Uint8Array(w * h)
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    if (out.data[(y * w + x) * 4 + 3] > 24) continue
    for (let dy = -RIM; dy <= RIM; dy++) {
      for (let dx = -RIM; dx <= RIM; dx++) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        nearEdge[ny * w + nx] = 1
      }
    }
  }
}

let rimmed = 0
for (let i = 0; i < w * h; i++) {
  const j = i * 4
  if (out.data[j + 3] === 0) continue
  // Thin strands end up translucent but are not "near" the cut in pixels;
  // include anything that is not fully opaque as well.
  if (nearEdge[i] === 0 && out.data[j + 3] > 240) continue
  const r = out.data[j]
  const g = out.data[j + 1]
  const b = out.data[j + 2]
  const spill = Math.min(r - g, b - g)
  if (spill <= 2) continue
  const k = Math.min(1, spill / 18)
  out.data[j] = clamp(r - (r - g) * k)
  out.data[j + 2] = clamp(b - (b - g) * k)
  rimmed++
}

// Tight crop so the view can size the figure without transparent padding.
let x0 = w
let y0 = h
let x1 = -1
let y1 = -1
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    if (out.data[(y * w + x) * 4 + 3] > 8) {
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
}
const cw = x1 - x0 + 1
const chh = y1 - y0 + 1
const cropped = { w: cw, h: chh, ch: 4, data: Buffer.alloc(cw * chh * 4) }
for (let y = 0; y < chh; y++) {
  out.data.copy(cropped.data, y * cw * 4, ((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4)
}

writeFileSync(output, encodePng(cropped))
console.log(`抠图 ${w}x${h} → ${cw}x${chh}；全透明 ${cleared} 像素，边缘反预乘 ${edge} 像素，去粉边 ${rimmed} 像素`)

if (previewPath !== null && previewBg !== null) {
  const bg = [1, 3, 5].map(o => Number.parseInt(previewBg.slice(o, o + 2), 16))
  const flat = { w: cw, h: chh, ch: 3, data: Buffer.alloc(cw * chh * 3) }
  for (let i = 0, j = 0; i < cropped.data.length; i += 4, j += 3) {
    const a = cropped.data[i + 3] / 255
    for (let c = 0; c < 3; c++) {
      flat.data[j + c] = clamp(cropped.data[i + c] * a + bg[c] * (1 - a))
    }
  }
  writeFileSync(previewPath, encodePng(flat))
  console.log(`预览（${previewBg} 底）→ ${previewPath}`)
}
