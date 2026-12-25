/**
 * 将 switch-control 产品规格更新为说明书中的开关 + 插座两套参数。
 * 用法：node scripts/patch-switch-control-specs.mjs [store.json路径]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SWITCH_CONTROL_SPECS } from '../src/data/hardware-product-details.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const storePath = path.resolve(
  process.argv[2] || path.join(__dirname, '../server/data/store.json'),
)

if (!fs.existsSync(storePath)) {
  console.error('store not found:', storePath)
  process.exit(1)
}

const raw = fs.readFileSync(storePath, 'utf8')
const store = JSON.parse(raw)
const page = (store.pageConfigs || []).find(
  (item) => item.pageKey === 'product-library' && item.locale === 'zh-CN',
)
if (!page) {
  console.error('product-library page missing')
  process.exit(1)
}

function patchItems(content) {
  if (!content || !Array.isArray(content.items)) return { changed: false, content }
  let changed = false
  const items = content.items.map((item) => {
    if (item?.id !== 'switch-control' && item?.slug !== 'switch-control') return item
    changed = true
    return {
      ...item,
      story: {
        ...(item.story || {}),
        specs: structuredClone(SWITCH_CONTROL_SPECS),
      },
    }
  })
  return { changed, content: { ...content, items } }
}

const pub = patchItems(page.publishedContent)
const draft = patchItems(page.draftContent)
if (!pub.changed && !draft.changed) {
  console.error('switch-control item not found in published/draft')
  process.exit(1)
}
page.publishedContent = pub.content
page.draftContent = draft.content
page.updatedAt = new Date().toISOString()

fs.writeFileSync(storePath, `${JSON.stringify(store, null, 2)}\n`, 'utf8')
console.log('patched', storePath, {
  published: pub.changed,
  draft: draft.changed,
  groups: SWITCH_CONTROL_SPECS.groups.map((g) => g.title),
})
