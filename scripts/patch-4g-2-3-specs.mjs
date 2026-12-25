/**
 * 将 4g-2-3（4G空调网关）规格更新为 AGAC-GW11 说明书参数。
 * 用法：node scripts/patch-4g-2-3-specs.mjs [store.json路径]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const storePath = path.resolve(
  process.argv[2] || path.join(__dirname, '../server/data/store.json'),
)

const SPECS = {
  title: '产品参数',
  groups: [],
  rows: [
    { label: '产品名称', value: 'VRV 空调网关' },
    { label: '产品型号', value: 'AGAC-GW11' },
    { label: '产品尺寸', value: '108×87×60mm' },
    { label: '输入电源', value: 'DC 12V/0.5A' },
    { label: '消耗功率', value: '2.0W 以下' },
    { label: '待机功耗', value: '≤2W' },
    { label: '通讯方式', value: '4G 无线、10M/100M 自适应有线网口' },
    { label: '扩展接口', value: 'KNX、RS485' },
    { label: '通讯协议', value: 'MQTT 3.1.1 / 5.0、Modbus RTU' },
    { label: '4G 模块', value: '全网通 4G Cat.1 / Cat.4（可选）' },
    { label: '总线接口', value: 'RVSP-2×0.75 专用通讯端子' },
    { label: '通讯线材', value: 'RVSP-2×0.75 屏蔽双绞通讯线' },
    { label: '防护等级', value: 'IP30' },
    { label: '安装方式', value: '标准 35mm 导轨安装' },
    { label: '工作温度', value: '-10℃ ~ +50℃' },
    { label: '工作湿度', value: '10%~90%RH（无凝露）' },
    { label: '质保期', value: '1 年' },
  ],
}

const PRODUCT_ID = '4g-2-3'

if (!fs.existsSync(storePath)) {
  console.error('store not found:', storePath)
  process.exit(1)
}

const store = JSON.parse(fs.readFileSync(storePath, 'utf8'))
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
    if (item?.id !== PRODUCT_ID && item?.slug !== PRODUCT_ID) return item
    changed = true
    return {
      ...item,
      story: {
        ...(item.story || {}),
        specs: structuredClone(SPECS),
      },
    }
  })
  return { changed, content: { ...content, items } }
}

const pub = patchItems(page.publishedContent)
const draft = patchItems(page.draftContent)
if (!pub.changed && !draft.changed) {
  console.error(`${PRODUCT_ID} not found in published/draft`)
  process.exit(1)
}
page.publishedContent = pub.content
page.draftContent = draft.content
page.updatedAt = new Date().toISOString()

fs.writeFileSync(storePath, `${JSON.stringify(store, null, 2)}\n`, 'utf8')
console.log('patched', storePath, {
  published: pub.changed,
  draft: draft.changed,
  model: 'AGAC-GW11',
  rows: SPECS.rows.length,
})
