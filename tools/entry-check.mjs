// Runs the entry point against a stub host context, so a runtime error or a
// malformed stylesheet shows up here instead of as a silently missing mascot.
//
//   node --experimental-strip-types tools/entry-check.mjs light
//   node --experimental-strip-types tools/entry-check.mjs dark
//
// Verified against Node 22.12 (`--experimental-strip-types`). It loads the real
// src/entry.ts, not a build artifact, so it also catches mistakes that a type
// checker would let through.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const mode = process.argv[2] === 'dark' ? 'dark' : 'light'

// Node's type stripping needs explicit extensions on relative imports, so the
// source is staged into a scratch copy with the specifier rewritten.
const stage = '.probe/check'
mkdirSync(stage, { recursive: true })
writeFileSync(
  `${stage}/entry.ts`,
  readFileSync('package/src/entry.ts', 'utf8').replace("from './pet-image'", "from './pet-image.ts'"),
)
cpSync('package/src/pet-image.ts', `${stage}/pet-image.ts`)

const { activate } = await import('../.probe/check/entry.ts')
const pet = await import('../.probe/check/pet-image.ts')

if (!(pet.PET_ASPECT > 0.5 && pet.PET_ASPECT < 1.2)) {
  console.error(`❌ PET_ASPECT 异常：${pet.PET_ASPECT}`)
  process.exit(1)
}

let injected = null
const listeners = []
let command = null

const context = {
  extension: { id: 'pc6eff6b536b449a5a05ecdea7dec7981.astra-sol', version: '0.0.0', apiVersion: 4, executionScope: 'desktop' },
  configuration: {
    // Defaults as declared in extension.json.
    get: async () => ({ perchEnabled: true, mascotHeight: 118, mascotSink: 5, mascotDarkDim: '0.85' }),
    onChange: (listener) => { listeners.push(listener); return { dispose() {} } },
  },
  themes: {
    getActive: async () => ({ active: { descriptor: { appearance: mode } } }),
    onDidChange: (listener) => { listeners.push(listener); return { dispose() {} } },
  },
  window: {
    styles: {
      set: async (id, css) => { injected = { id, css } },
      remove: async () => { injected = null },
    },
  },
  commands: {
    register: (id, execute) => { command = { id, execute }; return { dispose() {} } },
  },
  subscriptions: { add: (disposable) => disposable },
  signal: new AbortController().signal,
}

await activate(context)
// The first apply() is fire-and-forget.
await new Promise((resolve) => setTimeout(resolve, 20))

if (!injected) {
  console.error('❌ 没有注入样式')
  process.exit(1)
}

const { css, id } = injected
const checks = [
  ['样式表 id', id === 'mascot'],
  ['贴住输入框', css.includes('.desktop-chat-composer::after')],
  ['从顶边往上画', css.includes('bottom: 100%')],
  ['限定任务页', css.includes('[data-lexora-page="lexora.tasks"]')],
  ['欢迎页隐藏', css.includes('.desktop-chat-page.is-empty') && css.includes('.has-welcome')],
  ['内嵌素材', /background-image:\s*url\("data:image\/png;base64,[A-Za-z0-9+/=]{1000,}"\)/.test(css)],
  ['不挡点击', css.includes('pointer-events: none')],
  ['宽度由比例推出', css.includes(`--as-pet-width: calc(var(--as-pet-height) * ${pet.PET_ASPECT.toFixed(4)})`)],
  ['往左让半个身位', css.includes('right: calc(14px + var(--as-pet-width) * 0.5)')],
  ['压线默认 5', css.includes('margin-bottom: -5px')],
]

let failed = 0
for (const [label, ok] of checks) {
  console.log(`${ok ? '✅' : '❌'} ${label}`)
  if (!ok) failed++
}

const shouldDim = mode === 'dark'
const dimmed = /brightness\(0\.85\)/.test(css)
console.log(`${dimmed === shouldDim ? '✅' : '❌'} 深色亮度（${mode} 应为${shouldDim ? '压暗' : '不压'}）`)
if (dimmed !== shouldDim) failed++

console.log('---- 生成的 CSS（素材内容已省略） ----')
console.log(css.replace(/base64,[^"]+/, 'base64,…'))

if (command) {
  await command.execute({ signal: new AbortController().signal, arguments: null })
  console.log('✅ 隐藏命令可执行')
}
else {
  console.log('❌ 未注册命令')
  failed++
}

console.log(failed ? `\n❌ ${failed} 项未通过` : '\n✅ 全部通过')
process.exit(failed ? 1 : 0)