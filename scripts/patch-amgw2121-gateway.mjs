/**
 * 上传 AMGW2121 图片并完善「多功能网关」商品详情（分类：网关产品）。
 * 用法（服务器上）：
 *   node scripts/patch-amgw2121-gateway.mjs [/tmp/amgw2121] [store.json]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../server/src/config.js'
import { isOssConfigured, uploadPublicObject } from '../server/src/lib/oss.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const imageRoot = path.resolve(process.argv[2] || '/tmp/amgw2121')
const storePath = path.resolve(process.argv[3] || config.dataFile)

const CATEGORY_ID = 'c-3f8beeb9' // 网关产品
const PRODUCT_ID = 'gateway'

const SPECS = {
  title: '产品参数',
  groups: [],
  rows: [
    { label: '产品名称', value: '多功能 IoT 网关' },
    { label: '产品型号', value: 'AMGW2121' },
    {
      label: '产品形态',
      value: '有线 + 双频 Wi-Fi + 4G（付费选配）+ 双蓝牙 + Mesh 多模网关',
    },
    {
      label: '无线网络',
      value: '支持 Wi-Fi 6，2.4GHz 与 5GHz 双频；Station / SoftAP / Station+SoftAP',
    },
    { label: '无线协议', value: '符合 IEEE 802.11 b/g/n/ac/ax' },
    { label: '蓝牙', value: '双蓝牙设计，支持 BLE 5.0 及以上版本' },
    {
      label: '蓝牙组网',
      value: '设备与网关多对多通讯及自组网；无须手动绑定；支持 BLE Mesh',
    },
    { label: '通讯安全', value: 'AES128 动态加密，防窥探与防重放攻击' },
    { label: '最大通信距离', value: '空旷环境 100 米；工程建议 ≤30 米，有遮挡适当减少' },
    { label: '有线网络', value: '10M/100M 有线网口，支持 PoE 供电' },
    { label: '移动通信（付费选配）', value: '支持 4G' },
    {
      label: '定位（付费选配）',
      value: 'GPS 与北斗双模定位，配有源天线；与 RS232 选配不可同时选配',
    },
    { label: 'IR 红外（付费选配）', value: '1 路' },
    {
      label: 'RS232（付费选配）',
      value: '1 路，隔离电压 3000V 与端口 TVS 保护；与定位选配不可同时选配',
    },
    {
      label: 'RS485（付费选配）',
      value: '1 路，隔离电压 3000V 与端口 TVS 保护',
    },
    { label: '智能门锁控制（付费选配）', value: '支持' },
    {
      label: '电源接口',
      value: 'USB Type-C 5V/3A（适配器付费选配）、PoE 供电',
    },
    { label: '静态功耗', value: '小于 10W' },
    { label: '外壳材质', value: 'PC' },
    { label: '工作温度', value: '-10℃ ~ +55℃' },
    { label: '工作湿度', value: '0% ~ 90%RH（无冷凝）' },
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
      folder: 'hardware/amgw2121',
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

async function main() {
  if (!fs.existsSync(storePath)) {
    console.error('store not found:', storePath)
    process.exit(1)
  }

  const files = {
    cover: 'main/AMGW2121-M01-front.png',
    angle: 'main/AMGW2121-M02-angle.png',
    office: 'main/AMGW2121-M03-office.png',
    suite: 'main/AMGW2121-M04-suite.png',
    detail: 'main/AMGW2121-M05-detail.png',
    white: 'gallery/AMGW2121-G01-white.png',
    living: 'gallery/AMGW2121-G02-living.png',
    ethernet: 'gallery/AMGW2121-G03-ethernet.png',
    rack: 'gallery/AMGW2121-G04-rack.png',
    scale: 'gallery/AMGW2121-G05-scale.png',
    management: 'gallery/AMGW2121-G06-management.png',
    profile: 'gallery/AMGW2121-G07-profile.png',
    lobby: 'gallery/AMGW2121-G08-lobby.png',
    meeting: 'gallery/AMGW2121-G09-meeting.png',
    building: 'gallery/AMGW2121-G10-building.png',
    mesh: 'gallery/AMGW2121-G11-mesh.png',
    studio: 'gallery/AMGW2121-G12-studio.png',
  }

  const urls = {}
  for (const [key, rel] of Object.entries(files)) {
    const name = path.basename(rel).toLowerCase()
    process.stdout.write(`upload ${name} ... `)
    urls[key] = await uploadLocalOrOss(readPng(rel), name)
    console.log(urls[key])
  }

  const gallery = [
    { url: urls.cover, caption: '产品主图' },
    { url: urls.angle, caption: '侧面视角' },
    { url: urls.office, caption: '办公场景' },
    { url: urls.suite, caption: '套件组合' },
    { url: urls.detail, caption: '细节特写' },
  ]

  const album = [
    { url: urls.cover, caption: '正面' },
    { url: urls.angle, caption: '角度' },
    { url: urls.white, caption: '白底产品' },
    { url: urls.ethernet, caption: '有线接口' },
    { url: urls.rack, caption: '机柜部署' },
    { url: urls.profile, caption: '侧面轮廓' },
    { url: urls.scale, caption: '尺寸示意' },
    { url: urls.mesh, caption: 'Mesh 组网' },
    { url: urls.management, caption: '平台管理' },
    { url: urls.studio, caption: '产品棚拍' },
    { url: urls.office, caption: '办公空间' },
    { url: urls.meeting, caption: '会议空间' },
  ]

  const story = {
    hero: {
      title: '多功能 IoT 网关',
      headline: '有线、Wi-Fi 6、双蓝牙 Mesh，一把接入空间设备。',
      description:
        'AMGW2121 集有线网络、双频 Wi-Fi 6、双蓝牙与 Mesh 于一体，向下接入蓝牙设备与有线扩展，向上连接管理平台，适用于办公、酒店与住宅空间。',
      ctaLabel: '查看产品参数',
      ctaHref: '#hpi-specs',
      backgroundImage: urls.office,
      deviceImage: urls.cover,
    },
    showcase: {
      title: '产品亮点',
      subtitle: '多模接入、自动入网、平台联动，一套网关覆盖空间 IoT。',
      mediaType: 'image',
      image: urls.cover,
      gallery,
      model3d: { src: '', title: '', poster: '' },
      points: [
        { title: 'Wi-Fi 6 双频', desc: '2.4G / 5G，支持 Station、SoftAP 与 Station+SoftAP。' },
        { title: '双蓝牙自组网', desc: 'BLE 5.0 + Mesh，设备通电自动入网，无须逐台绑定。' },
        { title: 'AES128 加密', desc: '蓝牙链路动态加密，具备防窥探与防重放能力。' },
        { title: 'PoE / Type-C', desc: '有线网口支持 PoE，也可 USB Type-C 5V/3A 供电。' },
      ],
    },
    capabilities: {
      title: '核心能力',
      items: [
        { icon: 'wifi', title: '多模上联', desc: '有线、双频 Wi-Fi，4G 付费选配作回传。' },
        { icon: 'bluetooth', title: '蓝牙 Mesh', desc: '多对多通讯与自组网，覆盖空旷约 100 米。' },
        { icon: 'cable', title: '有线扩展', desc: 'IR / RS232 / RS485 / 门锁控制均可付费选配。' },
        { icon: 'shield', title: '安全可靠', desc: 'AES128 动态加密，静态功耗小于 10W。' },
      ],
    },
    value: {
      title: '接入与联动链路',
      subtitle: '从现场设备入网，到平台配置与场景联动，形成可管理的空间 IoT 闭环。',
      diagramImage: urls.mesh,
    },
    howItWorks: {
      title: '从设备通电，到平台可控',
      stages: [
        { title: '上电启动', caption: 'PoE 或 Type-C 供电，等待系统就绪', image: urls.cover },
        { title: '网络接入', caption: '优先有线网口，也可接入双频 Wi-Fi', image: urls.ethernet },
        { title: '设备入网', caption: '蓝牙设备通电自动发现并入网', image: urls.mesh },
        { title: '平台管理', caption: '查看在线状态、联动配置与远程升级', image: urls.management },
      ],
    },
    specs: SPECS,
    videos: { title: '使用视频', items: [] },
    detailImages: {
      title: '产品详情信息',
      subtitle: 'AMGW2121 多功能 IoT 网关',
      items: [
        { url: urls.detail, caption: '细节特写' },
        { url: urls.suite, caption: '套件示意' },
        { url: urls.scale, caption: '尺寸示意' },
        { url: urls.rack, caption: '部署示意' },
      ],
    },
    scenarios: {
      title: '一套网关，适配多种空间',
      items: [
        {
          title: '办公空间',
          subtitle: '会议室与开放工位设备统一接入',
          desc: '蓝牙开关、传感器等通电入网，配合中控与平台完成场景联动。',
          sceneImage: urls.office,
          logoImage: '',
          icon: 'apartment',
          tags: [
            { label: '自动入网', icon: 'bluetooth', logoImage: '' },
            { label: '场景联动', icon: 'hub', logoImage: '' },
            { label: '远程管理', icon: 'cloud', logoImage: '' },
          ],
        },
        {
          title: '酒店与客房',
          subtitle: '客房设备集中接入与管控',
          desc: '支持门锁等付费选配扩展，便于客房侧设备统一到管理平台。',
          sceneImage: urls.lobby,
          logoImage: '',
          icon: 'hotel',
          tags: [
            { label: '门锁选配', icon: 'lock', logoImage: '' },
            { label: '有线扩展', icon: 'cable', logoImage: '' },
            { label: '平台配置', icon: 'tune', logoImage: '' },
          ],
        },
        {
          title: '楼宇与公区',
          subtitle: '楼层部署与 Mesh 覆盖',
          desc: '工程建议覆盖约 30 米，有遮挡时增加网关，保障设备稳定在线。',
          sceneImage: urls.building,
          logoImage: '',
          icon: 'domain',
          tags: [
            { label: '楼层覆盖', icon: 'cell_tower', logoImage: '' },
            { label: 'Mesh 组网', icon: 'device_hub', logoImage: '' },
            { label: 'PoE 供电', icon: 'power', logoImage: '' },
          ],
        },
      ],
    },
    cases: {
      title: '实际案例',
      items: [
        { title: '办公楼宇接入', desc: '开放工位与会议室设备统一入网，平台集中查看在线状态。', image: urls.office },
        { title: '会议空间联动', desc: '开关、传感器与中控协同，支撑会前会后场景切换。', image: urls.meeting },
        { title: '公区设备管理', desc: '大堂与公区节点按楼层部署网关，保障通信距离与稳定。', image: urls.lobby },
      ],
    },
    album: {
      title: '产品图拍',
      items: album,
    },
    closing: {
      title: '让多功能网关进入你的空间项目',
      desc: '按空间覆盖、供电方式与选配接口，一起确认适合的部署方案。',
      primaryLabel: '预约方案演示',
      softLinks: [
        { label: '查看技术资料', action: 'demo' },
        { label: '获取产品文档', action: 'demo' },
      ],
    },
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
        name: '多功能网关',
        slug: 'gateway',
        category: CATEGORY_ID,
        hardwareLine: item.hardwareLine || 'space',
        published: true,
        coverImage: urls.cover,
        shortDescription: 'Wi-Fi 6 / 双蓝牙 Mesh / PoE，空间设备多模接入网关。',
        fullDescription:
          '多功能 IoT 网关 AMGW2121，集有线网络、双频 Wi-Fi 6、双蓝牙与 Mesh 于一体，支持 PoE 与 Type-C 供电，4G、定位、IR、RS232、RS485 与门锁控制可付费选配。',
        tag: 'AMGW2121',
        detailCtaLabel: item.detailCtaLabel || '查看产品详情',
        solutionLabel: item.solutionLabel || '相关方案',
        solutionHref: item.solutionHref || '/solutions/',
        capabilities: ['Wi-Fi 6 双频', '双蓝牙 Mesh', 'PoE 供电', '多协议扩展'],
        scenarios: ['办公空间', '酒店客房', '楼宇公区'],
        story,
      }
    })
    return { changed, content: { ...content, items } }
  }

  const pub = patchItems(page.publishedContent)
  const draft = patchItems(page.draftContent)
  if (!pub.changed && !draft.changed) {
    console.error(`${PRODUCT_ID} not found`)
    process.exit(1)
  }
  page.publishedContent = pub.content
  page.draftContent = draft.content
  page.updatedAt = new Date().toISOString()
  fs.writeFileSync(storePath, `${JSON.stringify(store, null, 2)}\n`, 'utf8')
  console.log('patched gateway', {
    published: pub.changed,
    draft: draft.changed,
    cover: urls.cover,
    category: CATEGORY_ID,
    specs: SPECS.rows.length,
    oss: isOssConfigured(),
  })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
