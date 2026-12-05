// Minimal PNG codec for 8-bit RGB/RGBA non-interlaced images — enough for the
// paintings this project ships, with no dependencies.
import { readFileSync } from 'node:fs'
import { inflateSync, deflateSync } from 'node:zlib'

export function decodePng(path) {
  const b = readFileSync(path)
  let off = 8
  let ihdr = null
  const idat = []
  while (off < b.length) {
    const len = b.readUInt32BE(off)
    const type = b.toString('latin1', off + 4, off + 8)
    const data = b.subarray(off + 8, off + 8 + len)
    if (type === 'IHDR') ihdr = { w: data.readUInt32BE(0), h: data.readUInt32BE(4), depth: data[8], color: data[9], interlace: data[12] }
    else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
    off += 12 + len
  }
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[ihdr.color]
  if (!ch) throw new Error(`${path}: colour type ${ihdr.color} unsupported`)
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

const crcTable = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()

export function encodePng(img) {
  const { w, h, ch, data } = img
  const stride = w * ch
  const raw = Buffer.alloc((stride + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0
    data.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const chunk = (type, payload) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), payload])
    let c = -1
    for (const byte of body) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
    const len = Buffer.alloc(4)
    len.writeUInt32BE(payload.length)
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE((c ^ -1) >>> 0)
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = ch === 4 ? 6 : ch === 3 ? 2 : 0
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
