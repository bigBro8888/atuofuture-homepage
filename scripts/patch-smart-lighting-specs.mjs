/**
 * 将 smart-lighting 规格更新为 AMGW2100 说明书参数。
 * 用法：node scripts/patch-smart-lighting-specs.mjs [store.json路径]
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
    { label: '产品名称', value: '智能照明网关' },
    { label: '产品型号', value: 'AMGW2100' },
    { label: '处理器', value: 'Amlogic S905W 四核 ARM Cortex-A53，主频 2GHz' },
    { label: '内存 / 存储', value: '2G 内存 + 16G 存储' },
    {
      label: '无线网络',
      value: 'IEEE 802.11b/g/n 2.4G Wi-Fi；工作频段 2.400GHz ~ 2.485GHz',
    },
    { label: '有线网络', value: '100M 自适应以太网，1 个 RJ45 LAN 口' },
    { label: '外设接口', value: '1 个 HDMI 高清口、2 个 USB 口、1 张 SD 卡插槽' },
    {
      label: '通信协议',
      value: '底层 GS-LINKER MESH 自组网灯控协议；上层 MQTT 标准物联网协议',
    },
    { label: '发射功率', value: '可编程 +5 dBm（外接 USB 调试器）' },
    { label: '接收灵敏度', value: '-96 dBm' },
    { label: '通信速率', value: '1Mbps，支持跳频' },
    { label: '通信距离', value: '空旷场地单跳 >100 米，支持多跳' },
    { label: '穿墙能力', value: '非承重墙 2 堵，承重墙 1 堵' },
    { label: '网络延时', value: '典型值 1 秒' },
    { label: '组网方式', value: '灯具与网关星形网络；灯具与灯具 Mesh 网络' },
    {
      label: '组网安全',
      value: '传输层 TLS1.2 加密；应用层自定义网络 ID，最大 128 个字符',
    },
    { label: '供电方式', value: 'DC5V，大于 2A' },
    { label: '综合功耗', value: '10W' },
    { label: '外形尺寸', value: '100mm（长）× 100mm（宽）× 20mm（高）' },
    { label: '重量', value: '0.65 kg' },
    { label: '散热设计', value: '外壳无风扇散热设计，适用各种严苛环境' },
    { label: 'RTC（选配）', value: '内置实时时钟，无网络也可实现定时控制' },
    { label: '工作温度', value: '-10℃ ~ +65℃' },
    { label: '工作湿度', value: '5% ~ 90% RH' },
    { label: '质保期', value: '1 年' },
  ],
}

const PRODUCT_ID = 'smart-lighting'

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
  model: 'AMGW2100',
  rows: SPECS.rows.length,
})
