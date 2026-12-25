/**
 * 上传 ABCL-24 图片并新建/更新「引导变色灯」商品详情。
 * 用法（服务器上）：
 *   node scripts/patch-abcl-24-guide-light.mjs [/tmp/abcl-24] [store.json]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../server/src/config.js'
import { isOssConfigured, uploadPublicObject } from '../server/src/lib/oss.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const imageRoot = path.resolve(process.argv[2] || '/tmp/abcl-24')
const storePath = path.resolve(process.argv[3] || config.dataFile)

const CATEGORY_ID = 'sense-iot' // 感知、执行与物联
const PRODUCT_ID = 'guide-color-light'
const PRODUCT_SLUG = 'guide-color-light'

const SPECS = {
  title: '产品参数',
  groups: [],
  rows: [
    { label: '产品名称', value: '物联网车道引导变色指示灯' },
    { label: '产品型号', value: 'ABCL-24' },
    { label: '输入电压', value: 'AC220V' },
    { label: '主照明功率', value: '5W' },
    { label: '光效', value: '80Lm/W' },
    { label: '主照明光通量', value: '400lm' },
    { label: '色温 / 灯色', value: 'RGBW（红、绿、蓝、白四色）' },
    { label: '设置', value: '蓝牙 or 红外' },
    { label: '防护等级', value: 'IP54' },
    { label: '规格尺寸', value: 'φ133×60mm' },
    { label: '材质', value: 'PC+ABS 阻燃材料' },
    { label: '通讯方式', value: 'BLE 5.0' },
    { label: '无线控制', value: '内置无线通讯控制模块，经网关接入管理平台' },
    { label: '电源', value: '随机标配电源适配器' },
    { label: '感应功能', value: '不带感应' },
    { label: '控制方式', value: '平台经无线网关下发灯色与引导路径指令' },
    { label: '联动对象', value: '车闸 / 车牌识别系统（由现场系统提供）' },
    { label: '适用场景', value: '停车场车道引导，可联动车闸按车牌执行专项引导' },
    { label: '质保期', value: '1 年' },
  ],
}

function readPng(rel) {
  const full = path.join(imageRoot, rel)
  if (!fs.existsSync(full)) throw new Error(`missing image: ${full}`)
  return fs.readFileSync(full)
}

async function uploadLocalOrOss(buffer, filename) {
  if (isOssConfigured()) {
    const uploaded = await uploadPublicObject({
      buffer,
      contentType: 'image/png',
      folder: 'hardware/abcl-24',
      filename,
    })
    return uploaded.url
  }
  const dir = path.join(config.uploadDir, 'images')
  fs.mkdirSync(dir, { recursive: true })
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '-')
  fs.writeFileSync(path.join(dir, safe), buffer)
  return `/api/public/uploads/images/${safe}`
}

function buildItem(urls) {
  const gallery = [
    { url: urls.green, caption: '绿色引导' },
    { url: urls.blue, caption: '蓝色状态' },
    { url: urls.rgbw, caption: 'RGBW 四色' },
    { url: urls.route, caption: '路径引导' },
    { url: urls.red, caption: '红色提示' },
  ]

  const album = [
    { url: urls.green, caption: '绿色' },
    { url: urls.blue, caption: '蓝色' },
    { url: urls.red, caption: '红色' },
    { url: urls.white, caption: '白色' },
    { url: urls.unlit, caption: '熄灭状态' },
    { url: urls.rim, caption: '灯圈细节' },
    { url: urls.scale, caption: '尺寸示意' },
    { url: urls.driver, caption: '驱动电源' },
    { url: urls.entry, caption: '入口引导' },
    { url: urls.ramp, caption: '坡道场景' },
    { url: urls.parking, caption: '停车楼层' },
    { url: urls.routing, caption: '路径联动' },
  ]

  const story = {
    hero: {
      title: '车道引导变色指示灯',
      headline: 'RGBW 四色车道引导，按车牌路径点亮指定灯色。',
      description:
        'ABCL-24 物联网车道引导变色指示灯，由红、绿、蓝、白四色灯珠组成，经 BLE 网关接入平台，可与车闸、车牌识别联动，引导车辆驶入指定区域。',
      ctaLabel: '查看产品参数',
      ctaHref: '#hpi-specs',
      backgroundImage: urls.parking,
      deviceImage: urls.green,
    },
    showcase: {
      title: '产品亮点',
      subtitle: '平台统一配置灯色与路径，停车场车道引导一目了然。',
      mediaType: 'image',
      image: urls.green,
      gallery,
      model3d: { src: '', title: '', poster: '' },
      points: [
        { title: 'RGBW 四色', desc: '红、绿、蓝、白按平台指令切换，引导更清晰。' },
        { title: '车牌联动', desc: '识别指定车牌后，路径上的灯按预设颜色点亮。' },
        { title: 'BLE 5.0 接入', desc: '内置无线模块，经网关接入管理平台。' },
        { title: 'IP54 防护', desc: 'PC+ABS 阻燃材质，适配停车场环境。' },
      ],
    },
    capabilities: {
      title: '核心能力',
      items: [
        { icon: 'palette', title: '四色显示', desc: 'RGBW 灯珠，按需切换引导灯色。' },
        { icon: 'route', title: '路径引导', desc: '平台配置车道路径，按灯位点亮。' },
        { icon: 'directions_car', title: '车闸联动', desc: '对接车牌识别与车闸，专项引导入场。' },
        { icon: 'bluetooth', title: '无线接入', desc: 'BLE 5.0，经网关统一管理与下发。' },
      ],
    },
    value: {
      title: '车牌联动引导链路',
      subtitle: '从车牌识别到平台下发，路径上的灯按预设颜色点亮，完成专项引导。',
      diagramImage: urls.routing,
    },
    howItWorks: {
      title: '从车辆驶入，到路径点亮',
      stages: [
        { title: '车牌识别', caption: '车闸 / 识别系统完成车牌采集', image: urls.barrier },
        { title: '匹配路径', caption: '平台匹配车牌与引导灯路径', image: urls.route },
        { title: '网关下发', caption: '经 BLE 网关向路径灯下发指令', image: urls.blue },
        { title: '灯色引导', caption: '灯按预设颜色点亮，引导停入指定区域', image: urls.green },
      ],
    },
    specs: SPECS,
    videos: { title: '使用视频', items: [] },
    detailImages: {
      title: '产品详情信息',
      subtitle: 'ABCL-24 物联网车道引导变色指示灯',
      items: [
        { url: urls.rim, caption: '灯圈细节' },
        { url: urls.scale, caption: '尺寸示意' },
        { url: urls.driver, caption: '电源与驱动' },
        { url: urls.white, caption: '白色状态' },
      ],
    },
    scenarios: {
      title: '一套引导能力，适配多种停车场景',
      items: [
        {
          title: '停车场车道',
          subtitle: '入口与主通道专项引导',
          desc: '指定车牌驶入后，路径灯按预设颜色点亮，引导车辆停入指定区域。',
          sceneImage: urls.entry,
          logoImage: '',
          icon: 'local_parking',
          tags: [
            { label: '车道引导', icon: 'route', logoImage: '' },
            { label: '车牌联动', icon: 'directions_car', logoImage: '' },
            { label: '四色显示', icon: 'palette', logoImage: '' },
          ],
        },
        {
          title: '坡道与楼层',
          subtitle: '多层车库路径指示',
          desc: '沿坡道与楼层布置灯位，按平台路径完成跨层引导。',
          sceneImage: urls.ramp,
          logoImage: '',
          icon: 'garage',
          tags: [
            { label: '坡道指示', icon: 'trending_up', logoImage: '' },
            { label: '楼层引导', icon: 'layers', logoImage: '' },
            { label: '平台配置', icon: 'tune', logoImage: '' },
          ],
        },
        {
          title: '酒店与园区',
          subtitle: '贵宾车位与专项通道',
          desc: '为指定车辆配置专属灯色路径，提升通行体验与管理效率。',
          sceneImage: urls.hotel,
          logoImage: '',
          icon: 'apartment',
          tags: [
            { label: '贵宾通道', icon: 'star', logoImage: '' },
            { label: '专项引导', icon: 'flag', logoImage: '' },
            { label: '网关接入', icon: 'hub', logoImage: '' },
          ],
        },
      ],
    },
    cases: {
      title: '实际案例',
      items: [
        { title: '商业停车场', desc: '入口识别后按路径点亮引导灯，减少找位绕行。', image: urls.parking },
        { title: '酒店车库', desc: '贵宾车牌联动专项灯色，直达指定车位区域。', image: urls.hotel },
        { title: '园区地下库', desc: '坡道与楼层灯位协同，完成跨层车道引导。', image: urls.ramp },
      ],
    },
    album: {
      title: '产品图拍',
      items: album,
    },
    closing: {
      title: '让车道引导变色指示灯进入你的停车项目',
      desc: '按车道布局、网关覆盖与车牌联动规则，一起确认适合的部署方案。',
      primaryLabel: '预约方案演示',
      softLinks: [
        { label: '查看技术资料', action: 'demo' },
        { label: '获取产品文档', action: 'demo' },
      ],
    },
  }

  return {
    id: PRODUCT_ID,
    slug: PRODUCT_SLUG,
    name: '车道引导变色指示灯',
    tag: 'ABCL-24',
    hardwareLine: 'space',
    category: CATEGORY_ID,
    coverImage: urls.green,
    shortDescription: 'RGBW 车道引导灯，支持车牌联动路径点亮。',
    fullDescription:
      'ABCL-24 物联网车道引导变色指示灯，RGBW 四色显示，BLE 5.0 经网关接入平台，可与车闸、车牌识别联动，用于停车场车道专项引导。',
    published: true,
    releasedAt: new Date().toISOString().slice(0, 10),
    capabilities: ['RGBW 四色', '车牌路径联动', 'BLE 5.0 接入', 'IP54 防护'],
    scenarios: ['停车场车道', '坡道楼层', '酒店园区车库'],
    detailCtaLabel: '查看产品详情',
    solutionLabel: '相关方案',
    solutionHref: '/solutions/',
    linkedHardwareIds: ['gateway', 'smart-lighting'],
    story,
  }
}

async function main() {
  if (!fs.existsSync(storePath)) {
    console.error('store not found:', storePath)
    process.exit(1)
  }

  const files = {
    green: 'main/ABCL-24-M01-green.png',
    blue: 'main/ABCL-24-M02-blue.png',
    rgbw: 'main/ABCL-24-M03-rgbw.png',
    route: 'main/ABCL-24-M04-route.png',
    red: 'main/ABCL-24-M05-red.png',
    unlit: 'gallery/ABCL-24-G01-unlit.png',
    rim: 'gallery/ABCL-24-G02-rim.png',
    entry: 'gallery/ABCL-24-G03-entry.png',
    ramp: 'gallery/ABCL-24-G04-ramp.png',
    barrier: 'gallery/ABCL-24-G05-barrier.png',
    driver: 'gallery/ABCL-24-G06-driver.png',
    charge: 'gallery/ABCL-24-G07-charge.png',
    white: 'gallery/ABCL-24-G08-white.png',
    parking: 'gallery/ABCL-24-G09-parking-deck.png',
    hotel: 'gallery/ABCL-24-G10-hotel.png',
    scale: 'gallery/ABCL-24-G11-scale.png',
    routing: 'gallery/ABCL-24-G12-routing.png',
  }

  const urls = {}
  for (const [key, rel] of Object.entries(files)) {
    const name = path.basename(rel).toLowerCase()
    process.stdout.write(`upload ${name} ... `)
    urls[key] = await uploadLocalOrOss(readPng(rel), name)
    console.log(urls[key])
  }

  const nextItem = buildItem(urls)
  const store = JSON.parse(fs.readFileSync(storePath, 'utf8'))
  const page = (store.pageConfigs || []).find(
    (item) => item.pageKey === 'product-library' && item.locale === 'zh-CN',
  )
  if (!page) {
    console.error('product-library page missing')
    process.exit(1)
  }

  function patchItems(content) {
    if (!content || !Array.isArray(content.items)) {
      return { changed: false, content: { ...(content || {}), items: [nextItem] } }
    }
    const idx = content.items.findIndex(
      (item) => item?.id === PRODUCT_ID || item?.slug === PRODUCT_SLUG,
    )
    const items = [...content.items]
    if (idx >= 0) items[idx] = { ...items[idx], ...nextItem, story: nextItem.story }
    else items.push(nextItem)
    return { changed: true, content: { ...content, items } }
  }

  const pub = patchItems(page.publishedContent)
  const draft = patchItems(page.draftContent)
  page.publishedContent = pub.content
  page.draftContent = draft.content
  page.updatedAt = new Date().toISOString()
  fs.writeFileSync(storePath, `${JSON.stringify(store, null, 2)}\n`, 'utf8')
  console.log('patched guide-color-light', {
    published: pub.changed,
    draft: draft.changed,
    cover: urls.green,
    category: CATEGORY_ID,
    specs: SPECS.rows.length,
    oss: isOssConfigured(),
  })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
