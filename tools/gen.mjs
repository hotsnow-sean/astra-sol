// Builds the astra-sol theme documents from the four paintings.
//
//   node tools/gen.mjs [--hist]
//
// art/<id>.png is copied to package/assets/<id>.png byte-for-byte first (the
// package needs the images, and re-encoding them only loses quality). Two things
// are then measured from each painting instead of being hard-coded, so
// regenerating the art only needs a re-run:
//   * paper  — the mean colour of the empty left strip, which is what the
//              interface sits on;
//   * accent — the mean of the most saturated greenish pixels on the right,
//              where the figure is.
// Everything else is derived from those two.
//
// The paintings are used as generated, with no padding. An earlier version
// widened them on the left to move the figure toward the window edge; that only
// did anything when the workspace was wider than the artwork's 3:2, and it cost
// ~2MB per image plus a flat band of fake paper that appeared on ultra-wide
// layouts. Measured on a real window at every size and theme: no visible
// difference. See README for what an unpadded image does on a very wide pane.
import { copyFileSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateSync } from 'node:zlib'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const pkg = join(root, 'package')

const PLUGIN_ID = 'pc6eff6b536b449a5a05ecdea7dec7981.astra-sol'

const THEMES = [
  {
    id: 'astra-light', label: '阿星 · 温室午后', mode: 'light', asset: 'astra-light.png',
    welcome: { zh: '温室里想事情，答案会自己长出来。', en: 'Thinking in the greenhouse — answers tend to grow on their own.' },
  },
  {
    id: 'astra-dark', label: '阿星 · 星空夜', mode: 'dark', asset: 'astra-dark.png',
    welcome: { zh: '星图铺开了，我们把这一题啃到底。', en: 'Star charts are out. Let us take this one all the way down.' },
  },
  {
    id: 'sol-light', label: '小太阳 · 书架晨光', mode: 'light', asset: 'sol-light.png',
    welcome: { zh: '书翻到第一页，今天的事一件件来。', en: 'First page is open — one thing at a time today.' },
  },
  {
    id: 'sol-dark', label: '小太阳 · 灯下夜读', mode: 'dark', asset: 'sol-dark.png',
    welcome: { zh: '灯留着呢，读完这一页就收工。', en: 'The lamp stays on. One more page, then we call it a night.' },
  },
]

// --- png reading ----------------------------------------------------------
function decodePng(path) {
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

const hslOf = (r, g, b) => {  r /= 255; g /= 255; b /= 255
  const hi = Math.max(r, g, b)
  const lo = Math.min(r, g, b)
  const d = hi - lo
  const l = (hi + lo) / 2
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (d !== 0) {
    if (hi === r) h = ((g - b) / d + 6) % 6
    else if (hi === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
  }
  return [h * 60, s, l]
}

// Build a hex colour from a hue plus the saturation and lightness we want.
// Sampling gives us the painting's hue; its saturation is watercolour-weak, so
// the usable values are set here instead.
function fromHsl(hue, sat, light) {
  const c = (1 - Math.abs(2 * light - 1)) * sat
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = light - c / 2
  const [r, g, b] = hue < 60 ? [c, x, 0]
    : hue < 120 ? [x, c, 0]
      : hue < 180 ? [0, c, x]
        : hue < 240 ? [0, x, c]
          : hue < 300 ? [x, 0, c]
            : [c, 0, x]
  return hx([(r + m) * 255, (g + m) * 255, (b + m) * 255])
}

// --- colour helpers -------------------------------------------------------
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const hx = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => {
  const [x, y] = [rgb(a), rgb(b)]
  return hx([0, 1, 2].map(i => x[i] + (y[i] - x[i]) * t))
}
const darken = (h, t) => mix(h, '#000000', t)
const lighten = (h, t) => mix(h, '#ffffff', t)
const a = (h, alpha) => h.slice(0, 7) + Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, '0')
const luminance = h => {
  const [r, g, b] = rgb(h).map(v => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const onColor = bg => (luminance(bg) > 0.45 ? darken(bg, 0.88) : '#fffdfa')

function sample(img) {
  const { w, h, ch, data } = img
  // Paper: the empty strip the interface sits on.
  let r = 0, g = 0, b = 0, n = 0
  for (let y = Math.floor(h * 0.1); y < h * 0.9; y += 3) {
    for (let x = 0; x < w * 0.14; x += 3) {
      const i = (y * w + x) * ch
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++
    }
  }
  const paper = hx([r / n, g / n, b / n])

  // Accent: the greenest saturated pixels over the figure, weighted toward
  // mid lightness so a highlight or a deep shadow does not win.
  const picks = []
  let hueSum = 0
  let hueW = 0
  for (let y = 0; y < h; y += 3) {
    for (let x = Math.floor(w * 0.42); x < w; x += 3) {
      const i = (y * w + x) * ch
      const [hue, s, l] = hslOf(data[i], data[i + 1], data[i + 2])
      if (s > 0.15 && l > 0.15 && l < 0.85 && hue > 80 && hue < 200) {
        const weight = s * Math.min(l, 1 - l)
        picks.push([weight, i])
        hueSum += hue * weight
        hueW += weight
      }
    }
  }
  picks.sort((p, q) => q[0] - p[0])
  const top = picks.slice(0, Math.max(1, Math.floor(picks.length * 0.08)))
  let ar = 0, ag = 0, ab = 0
  for (const [, i] of top) {
    ar += data[i]; ag += data[i + 1]; ab += data[i + 2]
  }
  const accent = top.length === 0 ? '#7fc49b' : hx([ar / top.length, ag / top.length, ab / top.length])
  const hue = hueW === 0 ? 150 : hueSum / hueW

  if (process.argv.includes('--hist')) {
    const buckets = new Map()
    for (let y = 0; y < h; y += 3) {
      for (let x = Math.floor(w * 0.42); x < w; x += 3) {
        const i = (y * w + x) * ch
        const [hue0, s, l] = hslOf(data[i], data[i + 1], data[i + 2])
        if (s > 0.15 && l > 0.15 && l < 0.85) {
          const b = Math.floor(hue0 / 20) * 20
          buckets.set(b, (buckets.get(b) ?? 0) + 1)
        }
      }
    }
    const top6 = [...buckets].sort((p, q) => q[1] - p[1]).slice(0, 6).map(([b, n]) => `${b}-${b + 20}°:${n}`)
    console.log(`   色相分布 ${top6.join('  ')}`)
  }

  return { paper, accent, hue, accentSamples: top.length }
}

function colors(spec, paper, accentRaw, hue) {
  const dark = spec.mode === 'dark'
  // Every painting hangs on the whole window, so the panel colour *is* the only
  // thing between text and the artwork: each layer adds just enough paper to
  // carry its own text, and the artwork reads through everywhere. Going as far
  // as xiaoke's 56% surface would flood the paper with paper.
  const CANVAS = 0.08
  const veil = total => (total - CANVAS) / (1 - CANVAS)
  // Target opacities, before the canvas is folded in. Measured, not eyeballed:
  // compositing the real painting under each layer and reading WCAG contrast
  // back, the layer that decides secondary text (`muted`) is the sidebar. Stars
  // and other small bright motifs still cost contrast where one lands behind a
  // label, which is why the sidebar sits at 88% instead of something rounder.
  //
  // `surface` is the one layer that carries cards and the workbench base at the
  // same time; it sits just under xiaoke's 56% so the artwork still reads behind
  // a card. `user` goes the other way: a bubble is a message, so it keeps close to
  // opaque paper instead of turning into another window onto the painting.
  const layer = { surface: 0.60, subtle: 0.50, composer: 0.78, user: 0.88, sidebar: 0.88, code: 0.78, codeHeader: 0.90 }

  // Text and panel anchors are derived from the paper, tinted toward the
  // painting's own hue so the palette reads as one family.
  const ink = dark ? fromHsl(hue, 0.14, 0.96) : fromHsl(hue, 0.32, 0.09)
  const t1 = mix(paper, ink, 0.88)
  const t2 = mix(paper, ink, 0.70)
  const t3 = mix(paper, ink, 0.52)
  const s1 = dark ? mix(paper, '#ffffff', 0.035) : mix(paper, '#ffffff', 0.35)
  const s2 = dark ? mix(paper, '#ffffff', 0.065) : mix(paper, '#ffffff', 0.62)

  // The sampled green is a watercolour wash (saturation around 15%). Keep its
  // hue, set a saturation that can carry text and small icons, and pick a
  // lightness that works as a button colour in each mode.
  const accent = dark ? fromHsl(hue, 0.42, 0.62) : fromHsl(hue, 0.40, 0.36)
  const roles = dark
    ? { danger: '#de7368', success: '#7fc48f', warning: '#deb25c', pro: '#a3b0e8' }
    : { danger: '#a6453c', success: '#4c7a52', warning: '#a0701f', pro: '#6b5e96' }
  const { danger, success, warning, pro } = roles
  const readable = c => (dark ? lighten(c, 0.06) : darken(c, 0.06))
  const panel = dark ? lighten(s2, 0.03) : darken(s1, 0.035)

  return {
    canvas: a(paper, CANVAS),
    surface: a(s1, veil(layer.surface)),
    // `raised` is what the host feeds naive-ui (popovers, modals, inputs), which
    // derives hover and border colours from it. It therefore ships opaque — a
    // translucent popover over a painting is unreadable.
    raised: s2,
    subtle: a(paper, veil(layer.subtle)),
    reading: a(s2, 0),
    'reading-fg': t1,
    composer: a(s2, veil(layer.composer)),
    'composer-fg': t1,
    'user-message': a(mix(s2, accent, 0.10), veil(layer.user)),

    'app-sidebar': a(s1, veil(layer.sidebar)),
    'app-sidebar-fg': t2,
    'workspace-sidebar': a(s1, veil(layer.sidebar)),
    'workspace-sidebar-fg': t2,

    fg: t1,
    strong: t1,
    muted: t3,
    disabled: a(t3, 0.55),

    border: a(t1, 0.16),
    'border-strong': a(t1, 0.28),

    hover: a(t1, 0.06),
    pressed: a(t1, 0.12),
    selected: a(accent, 0.16),
    'selected-hover': a(accent, 0.22),
    'hover-fg': t1,
    'selected-fg': t1,
    'pressed-fg': t1,

    'nav-hover': a(t1, 0.06),
    'nav-selected': a(accent, 0.16),
    'nav-selected-hover': a(accent, 0.22),
    'nav-pressed': a(t1, 0.12),
    'nav-foreground': t2,

    accent,
    'accent-hover': dark ? lighten(accent, 0.10) : darken(accent, 0.08),
    'accent-pressed': dark ? lighten(accent, 0.18) : darken(accent, 0.16),
    'accent-text': readable(accent),
    'on-accent': onColor(accent),
    focus: accent,
    avatar: accent,
    'avatar-foreground': onColor(accent),

    'accent-subtle': a(accent, 0.10),
    'accent-surface': a(accent, 0.14),
    'accent-surface-hover': a(accent, 0.20),
    'accent-surface-pressed': a(accent, 0.26),
    'accent-border': a(accent, 0.40),
    'accent-border-hover': a(accent, 0.55),
    'accent-on-surface': readable(accent),

    success, warning, danger,
    'success-solid': success,
    'warning-solid': warning,
    'danger-solid': danger,
    'success-surface': a(success, 0.14),
    'success-surface-hover': a(success, 0.20),
    'success-border': a(success, 0.40),
    'warning-surface': a(warning, 0.14),
    'warning-surface-hover': a(warning, 0.20),
    'warning-border': a(warning, 0.40),
    'danger-surface': a(danger, 0.14),
    'danger-surface-hover': a(danger, 0.20),
    'danger-border': a(danger, 0.40),
    gold: warning,
    'gold-surface': a(warning, 0.16),
    link: readable(accent),

    'text-selection': a(accent, 0.30),
    'text-selection-inactive': a(t3, 0.22),
    'text-selection-match': a(warning, 0.35),

    // `quote` is the blockquote's TEXT colour in the host, not a background.
    quote: t2,
    'quote-border': a(accent, 0.45),
    'inline-code': a(t1, 0.07),
    'inline-code-fg': mix(t1, accent, 0.35),

    code: a(panel, veil(layer.code)),
    'code-fg': t1,
    'code-header': a(dark ? lighten(panel, 0.03) : darken(panel, 0.03), veil(layer.codeHeader)),
    'code-border': a(t1, 0.14),
    'code-line-number': a(t3, 0.70),

    'table-header': a(t1, 0.05),
    'table-border': a(t1, 0.14),
    'table-stripe': a(t1, 0.035),
    'table-hover': a(t1, 0.07),

    'canvas-grid': a(t1, 0.08),
    'diff-added': success,
    'diff-removed': danger,

    editor: panel,
    'editor-fg': t1,
    'editor-line': a(t1, 0.05),
    'editor-gutter': a(t1, 0.03),
    'editor-cursor': accent,

    'syntax-comment': mix(t3, success, 0.18),
    'syntax-keyword': pro,
    'syntax-string': success,
    'syntax-number': warning,
    'syntax-function': accent,
    'syntax-type': lighten(pro, 0.15),
    'syntax-variable': t1,
    'syntax-operator': t2,

    'terminal-background': dark ? darken(paper, 0.62) : darken(paper, 0.86),
    'terminal-foreground': lighten(paper, 0.88),
    'terminal-muted': mix(lighten(paper, 0.60), t3, 0.35),
    'terminal-scrollbar': a(lighten(paper, 0.60), 0.28),
    'terminal-mauve': lighten(pro, 0.22),
    'terminal-blue': dark ? '#9ab4e0' : '#9ab4e0',
    'terminal-green': lighten(success, 0.22),
    'terminal-yellow': lighten(warning, 0.20),
    'terminal-peach': lighten(accent, 0.24),
    'terminal-maroon': lighten(danger, 0.12),
    'terminal-sky': '#a6d2e0',
    'terminal-rosewater': '#f4ded4',

    'data-violet': lighten(pro, 0.05),
    'data-cyan': dark ? '#8ec6d8' : '#5d9db0',
    'data-blue': dark ? '#9fb3f0' : '#5d78c0',
  }
}

// --- emit -----------------------------------------------------------------
mkdirSync(join(pkg, 'themes'), { recursive: true })

const contributes = []
const measured = []

for (const spec of THEMES) {
  // The package needs the paintings itself; copy them in unchanged so the
  // shipped bytes are exactly what came out of the image model.
  mkdirSync(join(pkg, 'assets'), { recursive: true })
  copyFileSync(join(root, 'art', spec.asset), join(pkg, 'assets', spec.asset))
  const img = decodePng(join(pkg, 'assets', spec.asset))
  const { paper, accent, hue, accentSamples } = sample(img)
  measured.push({ id: spec.id, paper, accent, accentSamples })

  // Where the painting hangs.
  //
  // `window` covers every page *and* both sidebars and the title bar: each scene
  // is meant to be one continuous room around the whole client, not a picture
  // inside a frame. This only works together with the looser layer alphas above —
  // with near-opaque panels the artwork would be visible in the workspace alone.
  //
  // The chibi helper is the one thing that is *not* a window material: she is
  // injected as a pseudo element on the composer (see src/entry.ts).
  const materials = [{
    anchor: 'window',
    color: paper,
    image: `assets/${spec.asset}`,
    size: 'cover',
    position: [100, 50],
    opacity: 1,
    imageOpacity: 1,
  }]

  const doc = {
    schemaVersion: 1,
    colors: colors(spec, paper, accent, hue),
    shape: { radius: { micro: 5, icon: 5, control: 7, menu: 9, 'menu-item': 5 } },
    motion: { 'state-duration': 140 },
    welcome: { text: { 'zh-CN': spec.welcome.zh, 'en-US': spec.welcome.en } },
    materials,
  }
  writeFileSync(join(pkg, 'themes', `${spec.id}.json`), JSON.stringify(doc, null, 2) + '\n')
  contributes.push({
    id: `${PLUGIN_ID}.${spec.id}`,
    label: spec.label,
    appearance: spec.mode,
    path: `themes/${spec.id}.json`,
  })
  console.log(`${spec.id.padEnd(13)} ${spec.mode.padEnd(5)} 纸色 ${paper}  采样绿 ${accent} (${accentSamples} 像素, 色相 ${Math.round(hue)}°)  ${img.w}x${img.h}`)
}

const manifest = {
  schemaVersion: 1,
  format: 'source',
  id: PLUGIN_ID,
  name: '阿星与小太阳',
  author: 'hotsnow',
  description: '阿星（Astra）与小太阳（Sol）四套插画主题，外加一只趴在输入框边上的 Q 版小太阳。',
  version: JSON.parse(readFileSync(join(pkg, 'extension.json'), 'utf8')).version,
  apiVersion: 4,
  engines: { lexora: '>=0.24.0' },
  entry: 'src/entry.ts',
  permissions: { windowEffects: true },
  contributes: {
    themes: contributes,
    commands: [
      { id: `${PLUGIN_ID}.reapply`, title: '重新应用 Q 版助手', hidden: true },
    ],
    // The `extension.actions` menu is both a manual "apply now" entry and the
    // trigger that makes the host activate this plugin at all: the host only
    // activates plugins on demand, and reads the plugin list for any plugin that
    // declares this menu.
    menus: [
      { id: `${PLUGIN_ID}.action`, command: `${PLUGIN_ID}.reapply`, target: 'extension.actions', order: 0 },
    ],
    // Placement is handled by injected CSS (see src/entry.ts), so there is no
    // width or offset to calibrate any more — only the figure's own size and
    // how far its cut-off bottom edge presses onto the composer line.
    settings: {
      modules: [{ id: `${PLUGIN_ID}.settings`, title: '阿星与小太阳', order: 0 }],
      groups: [{ id: `${PLUGIN_ID}.perch-group`, module: `${PLUGIN_ID}.settings`, title: 'Q 版助手', order: 0 }],
      items: [
        {
          id: `${PLUGIN_ID}.perch-enabled`,
          key: 'perchEnabled',
          group: `${PLUGIN_ID}.perch-group`,
          order: -1,
          type: 'boolean',
          default: true,
          title: '显示 Q 版助手',
          description: '关掉后她不再出现，主题本身不受影响。',
        },
        {
          id: `${PLUGIN_ID}.mascot-height`,
          key: 'mascotHeight',
          group: `${PLUGIN_ID}.perch-group`,
          order: 0,
          type: 'number',
          min: 40,
          max: 400,
          default: 118,
          title: '形象高度（像素）',
          description: '图始终贴住输入框的右上角，大小只影响它有多高。',
        },
        {
          id: `${PLUGIN_ID}.mascot-sink`,
          key: 'mascotSink',
          group: `${PLUGIN_ID}.perch-group`,
          order: 1,
          type: 'number',
          min: -60,
          max: 120,
          default: 5,
          title: '压线深度（像素）',
          description: '素材底部是她的指尖。往下沉一点，手就压在输入框的顶边上；调大更往下压，调小则悬空。',
        },
        {
          id: `${PLUGIN_ID}.perch-dim`,
          key: 'mascotDarkDim',
          group: `${PLUGIN_ID}.perch-group`,
          order: 2,
          type: 'select',
          default: '0.85',
          title: '深色主题下的亮度',
          description: '素材偏亮，浅色主题看着刚好，放在深色背景上会显得扎眼。这里只影响深色主题。',
          options: [
            { label: '原样（1.0）', value: '1' },
            { label: '稍暗（0.9）', value: '0.9' },
            { label: '柔和（0.85，默认）', value: '0.85' },
            { label: '更暗（0.75）', value: '0.75' },
            { label: '很暗（0.65）', value: '0.65' },
          ],
        },
      ],
    },
  },
}
writeFileSync(join(pkg, 'extension.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log(`\n${contributes.length} themes + extension.json written`)
