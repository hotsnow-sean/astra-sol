// Where does the figure start? Walk columns from the left, compare each
// column's spread against the paper tone; the first column that clearly
// departs is the figure's left edge. Also predicts where it lands on screen
// under the current `cover` setup and under a left-padded variant.
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

function decodePng(path) {
  const b = readFileSync(path)
  let off = 8
  let ihdr = null
  const idat = []
  while (off < b.length) {
    const len = b.readUInt32BE(off)
    const type = b.toString('latin1', off + 4, off + 8)
    const data = b.subarray(off + 8, off + 8 + len)
    if (type === 'IHDR') ihdr = { w: data.readUInt32BE(0), h: data.readUInt32BE(4), color: data[9] }
    else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
    off += 12 + len
  }
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[ihdr.color]
  const raw = inflateSync(Buffer.concat(idat))
  const { w, h } = ihdr
  const stride = w * ch
  const out = Buffer.alloc(stride * h)
  let p = 0
  for (let y = 0; y < h; y++) {
    const f = raw[p++]
    const line = raw.subarray(p, p + stride)
    p += stride
    const cur = out.subarray(y * stride, (y + 1) * stride)
    const prev = y === 0 ? null : out.subarray((y - 1) * stride, y * stride)
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0
      const c = prev ? prev[i] : 0
      const bl = prev && i >= ch ? prev[i - ch] : 0
      let v = line[i]
      if (f === 1) v += a
      else if (f === 2) v += c
      else if (f === 3) v += (a + c) >> 1
      else if (f === 4) {
        const pp = a + c - bl
        const pa = Math.abs(pp - a)
        const pb = Math.abs(pp - c)
        const pc = Math.abs(pp - bl)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? c : bl
      }
      cur[i] = v & 0xff
    }
  }
  return { w, h, ch, data: out }
}

// Figure edge: first column whose pixels spread more than the paper does.
function figureEdge(img) {
  const { w, h, ch, data } = img
  const colSd = []
  for (let x = 0; x < w; x += 2) {
    let s = 0, s2 = 0, n = 0
    for (let y = 0; y < h; y += 4) {
      const i = (y * w + x) * ch
      const v = (data[i] + data[i + 1] + data[i + 2]) / 3
      s += v
      s2 += v * v
      n++
    }
    colSd.push(Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)))
  }
  const base = colSd.slice(0, Math.floor(colSd.length * 0.1))
  const paperSd = base.reduce((p, q) => p + q, 0) / base.length
  const limit = Math.max(paperSd * 2.5, paperSd + 6)
  for (let k = 0; k < colSd.length; k++) {
    if (colSd[k] > limit && colSd[Math.min(k + 2, colSd.length - 1)] > limit) {
      return (k * 2) / w
    }
  }
  return 1
}

// Where the image lands for a given window, `cover`, and optional left pad.
function place(imgW, imgH, pad, winW, winH, posX) {
  const W = imgW + pad
  const s = Math.max(winW / W, winH / imgH)
  const drawnW = W * s
  const slack = drawnW - winW
  const left = -slack * posX // background-position semantics
  return { s, left, drawnW }
}

const files = process.argv.slice(2)
const windows = [[1700, 1000], [2560, 1000], [1400, 900]]

for (const path of files) {
  const img = decodePng(path)
  const name = path.split(/[\\/]/).pop()
  const edge = figureEdge(img)
  console.log(`\n${name}  ${img.w}x${img.h}  人物左缘在 ${(edge * 100).toFixed(1)}%`)

  for (const [ww, wh] of windows) {
    const now = place(img.w, img.h, 0, ww, wh, 0.5)
    const nowX = (now.left + edge * img.w * now.s) / ww
    const pad = Math.round(img.w * 0.33)
    const padPos = place(img.w, img.h, pad, ww, wh, 0.5)
    const padX = (padPos.left + (pad + edge * img.w) * padPos.s) / ww
    console.log(
      `   窗口 ${ww}x${wh}: 现在人物左缘 ${(nowX * 100).toFixed(0)}%  →  左侧补 ${pad}px 后 ${(padX * 100).toFixed(0)}%`,
    )
  }

  // Solve the smallest left pad that pushes the figure to the target at a
  // 1700x1000 window; report where that lands on the other window sizes.
  const TARGET = 0.79
  let solved = null
  for (let p = 0; p <= 1.2; p += 0.01) {
    const pad = Math.round(img.w * p)
    const q = place(img.w, img.h, pad, 1700, 1000, p * 0.5)
    const x = (q.left + (pad + edge * img.w) * q.s) / 1700
    if (x >= TARGET) {
      solved = { p, pad, x }
      break
    }
  }
  if (solved !== null) {
    const others = windows.map(([ww, wh]) => {
      const q = place(img.w, img.h, solved.pad, ww, wh, solved.p * 0.5)
      const x = (q.left + (solved.pad + edge * img.w) * q.s) / ww
      return `${ww}x${wh}:${(x * 100).toFixed(0)}%`
    })
    console.log(`   解: 左侧补 ${solved.pad}px (${(solved.p * 100).toFixed(0)}%) → 1700 窗口下 ${(solved.x * 100).toFixed(0)}%；其余 ${others.join('  ')}`)
  }
  else {
    console.log('   解: 补到 120% 也推不到 79%')
  }
}
