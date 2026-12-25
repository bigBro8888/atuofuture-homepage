/**
 * 将 control-screen 规格更新为 Artink N18 说明书参数。
 * 用法：node scripts/patch-control-screen-specs.mjs [store.json路径]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const storePath = path.resolve(
  process.argv[2] || path.join(__dirname, '../server/data/store.json'),
)

const CONTROL_SCREEN_N18_SPECS = {
  title: '产品参数',
  groups: [],
  rows: [
    { label: '产品名称', value: '智能中控屏' },
    { label: '产品型号', value: 'Artink N18' },
    { label: '操作系统', value: 'Android 11' },
    {
      label: '处理器',
      value:
        '四核 64 位 ARM Cortex-A55（1.8GHz）；1TOPS NPU；Mali-G52 GPU；支持 4K@60fps 视频解码',
    },
    {
      label: '屏幕',
      value:
        '全贴合 10.95 寸，1920×1200，165.5×254mm；AG 防眩光 + AF 防指纹；亮度自动调节与接近亮屏',
    },
    { label: '存储', value: '4G + 32G' },
    {
      label: '网络',
      value: '10M/100M 有线网口 1 路；双频 Wi-Fi 2.4G + 5G',
    },
    {
      label: '网关功能',
      value:
        '支持蓝牙开关/插座/空调/窗帘/传感器等自组网；多设备独立上下行；AES128 动态加密；无遮挡 30m，工程建议 ≤15m',
    },
    { label: '蓝牙', value: '双蓝牙设计，支持 BLE 5.0 与 MESH，支持音频传输' },
    { label: '声音', value: '内置扬声器 2 个' },
    { label: '灯带', value: '两侧深色隐蔽设计；全彩 1677 万色，可程序设置' },
    {
      label: '付费选配接口',
      value: '继电器输出 1 路、RS485 1 路、RS232 1 路、干节点 1 路',
    },
    { label: 'OTA 升级', value: '支持' },
    { label: '外框', value: '铝合金 CNC 一体成型，阳极氧化处理' },
    {
      label: '机身尺寸',
      value: 'L256.38×W167.88×H9.5mm（不包括 86 底座部分）',
    },
    { label: '开关', value: '物理软开关控制显示/开关机；支持物理复位' },
    { label: '防静电', value: '人体接触静电 4kV' },
    { label: '供电方式', value: 'PoE+ 或 DC12V/2A（电源适配器付费选配）' },
    { label: '安装方式', value: '86 底盒安装（86×86×60mm）' },
    { label: '工作温度', value: '0℃ ~ +45℃' },
    { label: '相对湿度', value: '≤ 95% RH（无凝露）' },
    { label: '质保期', value: '1 年' },
  ],
}

const PRODUCT_ID = 'control-screen'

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
        specs: structuredClone(CONTROL_SCREEN_N18_SPECS),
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
  model: 'Artink N18',
  rows: CONTROL_SCREEN_N18_SPECS.rows.length,
})
