/**
 * 上传 N18C 图片并新建/更新「会议信息屏」商品详情。
 * 用法（服务器上）：
 *   node scripts/patch-n18c-meeting-info-screen.mjs [/tmp/n18c] [store.json]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../server/src/config.js'
import { isOssConfigured, uploadPublicObject } from '../server/src/lib/oss.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const imageRoot = path.resolve(process.argv[2] || '/tmp/n18c')
const storePath = path.resolve(process.argv[3] || config.dataFile)

const CATEGORY_ID = 'space-business' // 空间与业务终端
const PRODUCT_ID = 'meeting-info-screen'
const PRODUCT_SLUG = 'meeting-info-screen'

const SPECS = {
  title: '产品参数',
  groups: [],
  rows: [
    { label: '产品名称', value: '会议信息屏（签到屏）' },
    { label: '产品型号', value: 'Artink N18C' },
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
      label: '人脸摄像头',
      value:
        '可见光 + IR 双目，1600×1200，200 万 + 200 万像素；940nm 红外补光，支持活体检测',
    },
    {
      label: '网络',
      value: '10M/100M 有线网口 1 路；双频 Wi-Fi 2.4G + 5G',
    },
    { label: '蓝牙', value: '双蓝牙设计，支持 BLE 5.0 与 MESH，支持音频传输' },
    { label: '声音', value: '内置扬声器 2 个' },
    { label: '灯带', value: '两侧深色隐蔽设计；全彩 1677 万色，可程序设置' },
    { label: '接口', value: '门禁控制继电器 1 路、RS485 1 路、干节点 1 路' },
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
      folder: 'hardware/n18c',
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
    { url: urls.checkin, caption: '签到界面' },
    { url: urls.entrance, caption: '门口展示' },
    { url: urls.inSession, caption: '会中状态' },
    { url: urls.touch, caption: '触控交互' },
    { url: urls.boardroom, caption: '会议室场景' },
  ]

  const album = [
    { url: urls.checkin, caption: '签到' },
    { url: urls.entrance, caption: '入口' },
    { url: urls.face, caption: '人脸识别' },
    { url: urls.scan, caption: '扫码签到' },
    { url: urls.detail, caption: '细节' },
    { url: urls.studio, caption: '产品棚拍' },
    { url: urls.pin, caption: '安装示意' },
    { url: urls.huddle, caption: '小会议室' },
    { url: urls.corridor, caption: '走廊门口' },
    { url: urls.agenda, caption: '议程展示' },
    { url: urls.seminar, caption: '研讨空间' },
    { url: urls.hotel, caption: '酒店会务' },
  ]

  const story = {
    hero: {
      title: '会议信息屏',
      headline: '会议信息展示、参会签到与门禁联动，一体完成。',
      description:
        'Artink N18C 为 10.95 英寸墙面会议信息屏（签到屏），支持人脸、二维码、密码三种签到，并可联动门禁开锁，适用于会议室、办公区与展厅入口。',
      ctaLabel: '查看产品参数',
      ctaHref: '#hpi-specs',
      backgroundImage: urls.boardroom,
      deviceImage: urls.checkin,
    },
    showcase: {
      title: '产品亮点',
      subtitle: '全贴合触控、双目活体检测、多种签到方式，门口会务一站搞定。',
      mediaType: 'image',
      image: urls.checkin,
      gallery,
      model3d: { src: '', title: '', poster: '' },
      points: [
        { title: '10.95 寸全贴合', desc: '1920×1200，AG 防眩光 + AF 防指纹，接近亮屏。' },
        { title: '双目活体检测', desc: '可见光 + IR，940nm 无红曝补光，强光下更稳。' },
        { title: '三种签到方式', desc: '人脸、二维码、密码，签到结果实时刷新。' },
        { title: '门禁联动', desc: '继电器 1 路，签到成功可联动开锁；支持 RS485。' },
      ],
    },
    capabilities: {
      title: '核心能力',
      items: [
        { icon: 'badge', title: '会议签到', desc: '人脸 / 二维码 / 密码，现场快速核验。' },
        { icon: 'meeting_room', title: '会议信息', desc: '门口显示当前会议与签到状态。' },
        { icon: 'lock_open', title: '门禁联动', desc: '继电器输出开锁，对接门禁系统。' },
        { icon: 'wifi', title: '双频联网', desc: '有线网口 + Wi-Fi 2.4G/5G，PoE+ 供电。' },
      ],
    },
    value: {
      title: '签到与门禁链路',
      subtitle: '从门口展示会议信息，到签到核验与门禁开锁，形成会务入口闭环。',
      diagramImage: urls.scan,
    },
    howItWorks: {
      title: '从到达门口，到完成签到',
      stages: [
        { title: '查看会议', caption: '门口屏幕显示当前会议与状态', image: urls.entrance },
        { title: '选择签到', caption: '人脸、二维码或密码完成核验', image: urls.face },
        { title: '结果确认', caption: '签到结果实时刷新到屏幕', image: urls.checkin },
        { title: '门禁联动', caption: '继电器输出开锁信号（按配置）', image: urls.inSession },
      ],
    },
    specs: SPECS,
    videos: { title: '使用视频', items: [] },
    detailImages: {
      title: '产品详情信息',
      subtitle: 'Artink N18C 会议信息屏',
      items: [
        { url: urls.detail, caption: '细节特写' },
        { url: urls.studio, caption: '产品外观' },
        { url: urls.pin, caption: '安装示意' },
        { url: urls.touch, caption: '触控交互' },
      ],
    },
    scenarios: {
      title: '一套会务入口能力，适配多种空间',
      items: [
        {
          title: '会议室门口',
          subtitle: '会议信息展示与签到入口',
          desc: '门口展示当前会议，参会人完成签到后进入，状态实时同步。',
          sceneImage: urls.boardroom,
          logoImage: '',
          icon: 'meeting_room',
          tags: [
            { label: '会议展示', icon: 'event', logoImage: '' },
            { label: '人脸签到', icon: 'face', logoImage: '' },
            { label: '门禁联动', icon: 'lock_open', logoImage: '' },
          ],
        },
        {
          title: '办公区入口',
          subtitle: '分区签到与通行管理',
          desc: '支持密码与二维码签到，便于访客与员工在入口完成核验。',
          sceneImage: urls.corridor,
          logoImage: '',
          icon: 'apartment',
          tags: [
            { label: '二维码', icon: 'qr_code', logoImage: '' },
            { label: '密码签到', icon: 'password', logoImage: '' },
            { label: '状态刷新', icon: 'sync', logoImage: '' },
          ],
        },
        {
          title: '展厅与会务',
          subtitle: '活动签到与现场引导',
          desc: '适用于展厅、研讨与酒店会务入口的信息展示与签到。',
          sceneImage: urls.seminar,
          logoImage: '',
          icon: 'campaign',
          tags: [
            { label: '活动签到', icon: 'how_to_reg', logoImage: '' },
            { label: '现场引导', icon: 'assistant_direction', logoImage: '' },
            { label: '会务对接', icon: 'hub', logoImage: '' },
          ],
        },
      ],
    },
    cases: {
      title: '实际案例',
      items: [
        { title: '总部会议室', desc: '门口展示会议日程，人脸签到后联动门禁放行。', image: urls.boardroom },
        { title: '开放工位会客区', desc: '小会议室入口完成签到与占用状态展示。', image: urls.huddle },
        { title: '酒店会务', desc: '会务入口展示议程，支持扫码与人脸签到。', image: urls.hotel },
      ],
    },
    album: {
      title: '产品图拍',
      items: album,
    },
    closing: {
      title: '让会议信息屏进入你的会务入口',
      desc: '按会议室布局、签到方式与门禁对接需求，一起确认适合的部署方案。',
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
    name: '会议信息屏',
    tag: 'N18C',
    hardwareLine: 'space',
    category: CATEGORY_ID,
    coverImage: urls.checkin,
    shortDescription: '会议信息展示、人脸/二维码/密码签到与门禁联动。',
    fullDescription:
      'Artink N18C 会议信息屏（签到屏），10.95 英寸全贴合触控，双目活体检测，支持人脸、二维码、密码签到，并可联动门禁开锁，适用于会议室与办公入口。',
    published: true,
    releasedAt: new Date().toISOString().slice(0, 10),
    capabilities: ['会议信息展示', '多种签到方式', '门禁联动', '双目活体检测'],
    scenarios: ['会议室门口', '办公区入口', '展厅会务'],
    detailCtaLabel: '查看产品详情',
    solutionLabel: '相关方案',
    solutionHref: '/solutions/',
    linkedHardwareIds: ['control-screen', 'e-table-sign'],
    story,
  }
}

async function main() {
  if (!fs.existsSync(storePath)) {
    console.error('store not found:', storePath)
    process.exit(1)
  }

  const files = {
    checkin: 'main/N18C-M01-checkin.png',
    entrance: 'main/N18C-M02-entrance.png',
    inSession: 'main/N18C-M03-in-session.png',
    touch: 'main/N18C-M04-touch.png',
    boardroom: 'main/N18C-M05-boardroom.png',
    detail: 'gallery/N18C-G01-detail.png',
    huddle: 'gallery/N18C-G02-huddle.png',
    face: 'gallery/N18C-G03-face.png',
    hotel: 'gallery/N18C-G04-hotel.png',
    seminar: 'gallery/N18C-G05-seminar.png',
    corridor: 'gallery/N18C-G06-corridor.png',
    studio: 'gallery/N18C-G07-studio.png',
    scan: 'gallery/N18C-G08-scan.png',
    tea: 'gallery/N18C-G09-tea.png',
    agenda: 'gallery/N18C-G10-agenda.png',
    pin: 'gallery/N18C-G11-pin.png',
    video: 'gallery/N18C-G12-video.png',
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
  console.log('patched meeting-info-screen', {
    published: pub.changed,
    draft: draft.changed,
    cover: urls.checkin,
    category: CATEGORY_ID,
    specs: SPECS.rows.length,
    oss: isOssConfigured(),
  })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
