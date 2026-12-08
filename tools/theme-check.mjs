// Checks the generated theme documents as a set, which the compiler never sees:
// a theme JSON is data, so a missing colour key or a mistyped material anchor is
// not a build error — it just renders wrong at runtime.
//
//   node tools/theme-check.mjs
//
// What it verifies:
//   * every theme declared in extension.json has a document that loads;
//   * all four declare the same colour keys (the host derives missing ones, so
//     a drifting set means the four themes quietly disagree about what they set);
//   * every colour is #RRGGBB or #RRGGBBAA;
//   * every material points at an asset that exists in the package, and uses an
//     anchor the host documents.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pkg = resolve(here, '..', 'package')

const ANCHORS = new Set(['window', 'app.sidebar', 'workbench.sidebar', 'workbench.workspace', 'workbench.pane', 'task.history', 'composer.input'])
const COLOR = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i

const manifest = JSON.parse(readFileSync(join(pkg, 'extension.json'), 'utf8'))
const problems = []
const docs = []

for (const theme of manifest.contributes.themes) {
  const path = join(pkg, theme.path)
  if (!existsSync(path)) {
    problems.push(`${theme.id}: 清单指向的 ${theme.path} 不存在`)
    continue
  }
  const doc = JSON.parse(readFileSync(path, 'utf8'))
  docs.push({ id: theme.id.split('.').pop(), doc })

  for (const [key, value] of Object.entries(doc.colors ?? {})) {
    if (typeof value !== 'string' || !COLOR.test(value)) {
      problems.push(`${theme.id}: colors.${key} = ${JSON.stringify(value)} 不是 #RRGGBB(AA)`)
    }
  }

  for (const material of doc.materials ?? []) {
    if (!ANCHORS.has(material.anchor)) {
      problems.push(`${theme.id}: 未知材质锚点 ${material.anchor}`)
    }
    if (material.image !== undefined) {
      const asset = join(pkg, material.image)
      if (!existsSync(asset)) {
        problems.push(`${theme.id}: 材质图片 ${material.image} 不存在`)
      }
    }
    if (material.color !== undefined && !COLOR.test(material.color)) {
      problems.push(`${theme.id}: 材质底色 ${material.color} 不是 #RRGGBB(AA)`)
    }
  }

  if (Object.keys(doc.colors ?? {}).length === 0) {
    problems.push(`${theme.id}: 没有 colors`)
  }
}

const base = docs[0]
for (const { id, doc } of docs.slice(1)) {
  const keys = new Set(Object.keys(doc.colors ?? {}))
  const baseKeys = new Set(Object.keys(base.doc.colors ?? {}))
  for (const key of baseKeys) {
    if (!keys.has(key)) problems.push(`${id}: 缺少颜色键 ${key}（${base.id} 有）`)
  }
  for (const key of keys) {
    if (!baseKeys.has(key)) problems.push(`${id}: 多出颜色键 ${key}（${base.id} 没有）`)
  }
}

const assets = readdirSync(join(pkg, 'assets'))
const used = new Set(docs.flatMap(({ doc }) => (doc.materials ?? []).map(m => m.image).filter(Boolean).map(p => p.split('/').pop())))
for (const file of assets) {
  if (!used.has(file)) problems.push(`assets/${file} 没有被任何主题引用`)
}

const keyCount = Object.keys(base?.doc.colors ?? {}).length
console.log(`${docs.length} 套主题，各 ${keyCount} 个颜色键，材质锚点 ${[...new Set(docs.flatMap(({ doc }) => doc.materials.map(m => m.anchor)))].join(' / ')}`)
if (problems.length === 0) {
  console.log('✅ 主题文档一致，无未知键、无非法值、无孤立素材')
  process.exit(0)
}
for (const problem of problems) console.error(`❌ ${problem}`)
process.exit(1)