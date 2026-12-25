/**
 * 将 product-mv9fuk1f（温湿度传感器）规格更新为 ABTH21 说明书参数。
 * 用法：node scripts/patch-product-mv9fuk1f-specs.mjs [store.json路径]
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
    { label: '产品名称', value: '温湿度传感器' },
    { label: '产品型号', value: 'ABTH21' },
    { label: '主体材质', value: 'ABS+硅胶' },
    { label: '颜色', value: '白色' },
    { label: '规格尺寸', value: '70.6×38×17.8mm' },
    { label: '重量', value: '37.5g' },
    { label: '防护等级', value: 'IP66' },
    { label: '电池型号', value: '2pcs 锂铁电池' },
    { label: '电池容量', value: '1000mAh' },
    { label: '使用寿命', value: '3~5 年' },
    { label: '传感器', value: '温湿度传感器' },
    { label: '温度测量范围', value: '-20℃~60℃' },
    { label: '温度测量精度', value: '0℃~60℃：±0.5℃；≤0℃：±1℃' },
    { label: '温度分辨率', value: '0.05℃' },
    { label: '湿度测量范围', value: '0~100%RH' },
    {
      label: '湿度测量精度',
      value: '10%RH~90%RH（@25℃）：±5%RH；≤10%RH 或 ≥90%RH（@25℃）：±7%RH',
    },
    { label: '湿度分辨率', value: '0.05%RH' },
    { label: '采样周期', value: '出厂按需配置' },
    { label: 'LED', value: '有' },
    { label: 'OTA', value: '支持' },
    { label: '通信方式', value: 'BLE 5.0' },
    { label: '最大通信距离', value: '空旷环境 100m（涉及遮挡时适当减少）' },
    { label: '安装方式', value: '双面胶粘贴固定' },
    { label: '工作温度', value: '-20℃~60℃' },
    { label: '工作湿度', value: '0%RH~100%RH' },
    { label: '质保期', value: '1 年' },
  ],
}

const PRODUCT_ID = 'product-mv9fuk1f'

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
  model: 'ABTH21',
  rows: SPECS.rows.length,
})
