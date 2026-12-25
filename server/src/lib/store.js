import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { config } from '../config.js'

export const defaultAppFeatures = {
  title: '四大产品亮点，让电子相册更好用',
  subtitle: '从内容整理到设备投屏，手机就能掌控每一块电子纸屏幕',
  items: [
    { icon: 'photo_library', title: '相册管理', description: '手机端集中整理照片与作品，按主题归档，随时挑选要展示的内容。', accent: 'blue' },
    { icon: 'sync', title: '一键同步', description: '选中图片即可推送到电子相册，多设备内容同步更新，换画更省心。', accent: 'cyan' },
    { icon: 'cast', title: '随心投屏', description: '远程切换画框画面与展示方式，家里办公室一块屏，想换就换。', accent: 'violet' },
    { icon: 'auto_awesome', title: 'AI 创作', description: 'AI 辅助美化与生成展示画面，快速做出有氛围的电子相册内容。', accent: 'amber' },
  ],
}

export function normalizeAppFeatures(value = {}) {
  const clean = (input, fallback, max) => String(input ?? fallback ?? '').trim().slice(0, max) || fallback
  const accents = new Set(['blue', 'cyan', 'violet', 'amber'])
  const source = Array.isArray(value.items) ? value.items : []
  return {
    title: clean(value.title, defaultAppFeatures.title, 120),
    subtitle: clean(value.subtitle, defaultAppFeatures.subtitle, 240),
    items: defaultAppFeatures.items.map((fallback, index) => {
      const item = source[index] || {}
      return {
        icon: clean(item.icon, fallback.icon, 40),
        title: clean(item.title, fallback.title, 80),
        description: clean(item.description, fallback.description, 300),
        accent: accents.has(item.accent) ? item.accent : fallback.accent,
      }
    }),
  }
}

export const defaultAppButtons = {
  androidLabel: '立即下载 {version}',
  iosLabel: '前往 App Store',
  switchToAndroid: '需要 Android 版本？',
  switchToIos: '需要 iPhone 版本？',
  switchToAndroidTag: 'Android',
  switchToIosTag: 'iOS',
}

export const defaultAspaceQuickActions = [
  { id: 'energy', icon: 'bar_chart', label: '查看今日能耗', url: 'app:energy' },
  { id: 'poster', icon: 'add_photo_alternate', label: '新建AI画报', url: 'app:poster' },
  { id: 'album', icon: 'collections', label: '更新电子相册', url: 'app:album' },
  { id: 'screen', icon: 'desktop_windows', label: '预约会议室', url: 'app:screen' },
  { id: 'report', icon: 'description', label: '导出运营报表', url: '' },
  { id: 'permission', icon: 'person_add', label: '申请产品权限', url: '' },
]

export const defaultAspaceCatalog = {
  categories: [
    { id: 'twin', icon: 'deployed_code', label: '数字孪生', description: '统一呈现园区、楼宇与空间运行态势' },
    { id: 'meeting', icon: 'groups', label: '会议管理', description: '覆盖会前预约、会中控制与会后服务' },
    { id: 'content', icon: 'campaign', label: '信息发布', description: '统一管理内容生产、发布与多终端展示' },
    { id: 'asset', icon: 'business_center', label: '资产管理', description: '管理资产台账、流转与全生命周期' },
    { id: 'energy', icon: 'eco', label: '能源能耗', description: '洞察能源使用、用能异常与节能空间' },
    { id: 'carbon', icon: 'co2', label: '双碳管理', description: '支撑碳排核算、分析与减排目标管理' },
    { id: 'security', icon: 'shield_lock', label: '门禁安防', description: '统一管理通行权限、事件与安全告警' },
    { id: 'foundation', icon: 'hub', label: '智能底座', description: '沉淀空间、设备、人员和智能控制基础能力' },
    { id: 'visitor', icon: 'person_add', label: '访客管理', description: '覆盖访客邀约、审批、登记与到访服务' },
  ],
  apps: [
    { id: 'digital-twin', name: '数字孪生', category: 'twin', image: '/images/aspace-one/showcase-space.jpg', description: '园区空间可视化', url: 'http://47.95.170.47:8002/' },
    { id: 'screen', name: '会议预约', category: 'meeting', image: '/images/aspace-one/app-control.jpg', description: '会议全流程服务', url: 'http://47.95.170.47/pages/dashboard.html?_av=20260929f' },
    { id: 'deskplate', name: '桌牌管理', category: 'meeting', image: '/images/aspace-one/showcase-meeting.jpg', description: '智慧办公桌牌', url: 'https://cloud.atuofuture.com/' },
    { id: 'wireless-screen', name: '无线投屏', category: 'meeting', image: '/images/aspace-one/app-wireless.jpg', description: '会议空间', url: 'https://info-publish.atuofuture.com/publish/materials' },
    { id: 'info-publish', name: '信息发布平台', category: 'content', image: '/images/aspace-one/app-poster.jpg', description: '多终端信息发布', url: 'https://info-publish.atuofuture.com/' },
    { id: 'poster', name: 'AI画报', category: 'content', image: '/images/aspace-one/app-poster.jpg', description: '智能内容创作', url: 'http://47.103.102.65:5173/c/atuofuture/' },
    { id: 'album', name: '电子相册', category: 'content', image: '/images/aspace-one/app-album.jpg', description: '企业影像展示', url: '/app-download/' },
    { id: 'resource', name: 'AAP资产管理系统', category: 'asset', image: '/images/aspace-one/app-resource.jpg', description: '资产全生命周期管理', url: 'https://zc.atuofuture.com/' },
    { id: 'energy', name: '能源能耗', category: 'energy', image: '/images/aspace-one/app-energy.jpg', description: '园区能源精细化运营', url: 'http://47.95.170.47:8001/' },
    { id: 'carbon-management', name: '双碳管理', category: 'carbon', image: '/images/aspace-one/app-energy.jpg', description: '绿色低碳运营', url: 'http://47.95.170.47:8001/' },
    { id: 'access-security', name: '门禁安防', category: 'security', image: '/images/aspace-one/app-security.jpg', description: '通行权限与安防告警', url: '' },
    { id: 'aspace', name: '空间智能管理平台', category: 'foundation', image: '/images/aspace-one/showcase-building.jpg', description: '空间智能统一底座', url: 'https://aspacedev.atuofuture.com/' },
    { id: 'device-center', name: '设备中心', category: 'foundation', image: '/images/aspace-one/showcase-control.jpg', description: '基础能力', url: 'https://aspacedev.atuofuture.com/#/device-mgmt/products' },
    { id: 'space-center', name: '空间中心', category: 'foundation', image: '/images/aspace-one/showcase-space.jpg', description: '基础能力', url: 'https://aspacedev.atuofuture.com/#/space-list/query' },
    { id: 'permission-center', name: '权限中心', category: 'foundation', image: '/images/aspace-one/showcase-building.jpg', description: '基础能力', url: 'https://aspacedev.atuofuture.com/#/sys-list/info' },
    { id: 'person-center', name: '人员中心', category: 'foundation', image: '/images/aspace-one/showcase-meeting.jpg', description: '基础能力', url: 'https://aspacedev.atuofuture.com/#/sys-list/role-management' },
    { id: 'application-center', name: '应用中心', category: 'foundation', image: '', description: '统一应用注册、配置和运行状态管理能力正在建设中。', url: '' },
    { id: 'smart-lighting', name: '智能照明', category: 'foundation', image: '/images/aspace-one/showcase-control.jpg', description: '智能控制', url: 'https://aspacedev.atuofuture.com/#/device-mgmt/products' },
    { id: 'smart-air', name: '智能空调', category: 'foundation', image: '/images/aspace-one/app-control.jpg', description: '智能控制', url: 'https://aspacedev.atuofuture.com/#/device-mgmt/products' },
    { id: 'smart-sensor', name: '智能传感', category: 'foundation', image: '/images/aspace-one/showcase-space.jpg', description: '智能控制', url: 'https://aspacedev.atuofuture.com/#/device-mgmt/products' },
    { id: 'smart-scene', name: '智能场景', category: 'foundation', image: '/images/aspace-one/showcase-control.jpg', description: '智能控制', url: 'https://aspacedev.atuofuture.com/#/rule-list/query' },
    { id: 'visitor-booking', name: '访客邀约', category: 'visitor', image: '/images/aspace-one/app-visitor.jpg', description: '访客管理', url: 'http://47.103.102.65:18181/' },
  ],
}

export const defaultAspaceHome = {
  hero: {
    background: 'https://img.alicdn.com/imgextra/i2/52311814/O1CN01rXdBocv2JPBCHL4y_!!52311814.png',
    title: '连接空间业务\n让智能应用触手可及',
    primaryCta: '浏览应用广场',
    secondaryCta: '探索业务场景',
  },
  panorama: {
    title: '业务全景',
    lead: '从日常办公到空间运营，能力按业务链路串联协同。',
    moreLabel: '查看全部能力',
    items: [
      {
        id: 'collab',
        step: '01',
        stage: '协同',
        image: '/images/aspace-one/showcase-meeting.jpg',
        href: '',
        title: '会议与办公',
        desc: '提升空间使用效率',
        items: [
          { category: 'meeting', label: '会议预约', appId: 'screen' },
          { category: 'meeting', label: '智能门牌', appId: 'deskplate' },
          { category: 'meeting', label: '会议控制', appId: 'wireless-screen' },
        ],
      },
      {
        id: 'asset',
        step: '02',
        stage: '资产',
        image: '/images/aspace-one/app-resource.jpg',
        href: '',
        title: '资产与仓储',
        desc: '掌握资产全生命周期',
        items: [
          { category: 'asset', label: '资产台账', appId: 'resource' },
          { category: 'asset', label: 'RFID盘点', appId: 'resource' },
          { category: 'asset', label: '借还管理', appId: 'resource' },
        ],
      },
      {
        id: 'ops',
        step: '03',
        stage: '运维',
        image: '/images/aspace-one/app-energy.jpg',
        href: '',
        title: '设备与能源',
        desc: '看清运行与能源使用',
        items: [
          { category: 'foundation', label: '设备监测', appId: 'device-center' },
          { category: 'foundation', label: '空调控制', appId: 'smart-air' },
          { category: 'energy', label: '能耗分析', appId: 'energy' },
        ],
      },
      {
        id: 'service',
        step: '04',
        stage: '服务',
        image: '/images/aspace-one/showcase-building.jpg',
        href: '',
        title: '通行与服务',
        desc: '连接人员与日常服务',
        items: [
          { category: 'visitor', label: '访客接待', appId: 'visitor-booking' },
          { category: 'security', label: '门禁通行', appId: 'access-security' },
          { category: 'foundation', label: '工单巡检', appId: 'aspace' },
        ],
      },
      {
        id: 'insight',
        step: '05',
        stage: '洞察',
        image: '/images/aspace-one/showcase-space.jpg',
        href: '',
        title: '可视化与展示',
        desc: '让空间状态清晰可见',
        items: [
          { category: 'twin', label: '数字孪生', appId: 'digital-twin' },
          { category: 'content', label: '信息发布', appId: 'info-publish' },
          { category: 'content', label: '电子相框', appId: 'album' },
        ],
      },
    ],
  },
  scenes: {
    title: '从你的业务场景开始',
    lead: '围绕实际需求，发现可以协同使用的应用。',
    items: [
      {
        id: 'office',
        label: '企业办公',
        title: '让办公空间高效运转',
        lead: '连接会议、资产与日常服务，提升办公体验与管理效率。',
        image: '/images/aspace-one/showcase-meeting.jpg',
        apps: [
          { id: 'screen', label: '会议预约', icon: 'calendar_month' },
          { id: 'resource', label: '资产管理', icon: 'view_in_ar' },
          { id: 'info-publish', label: '信息发布', icon: 'description' },
        ],
      },
      {
        id: 'campus',
        label: '园区楼宇',
        title: '让园区运行状态一目了然',
        lead: '以数字孪生串联楼宇、设备与能耗，支撑运营调度与态势感知。',
        image: '/images/aspace-one/showcase-building.jpg',
        apps: [
          { id: 'digital-twin', label: '数字孪生', icon: 'deployed_code' },
          { id: 'energy', label: '能源能耗', icon: 'eco' },
          { id: 'aspace', label: '空间管理', icon: 'hub' },
        ],
      },
      {
        id: 'factory',
        label: '生产制造',
        title: '让产线周边空间更可控',
        lead: '把设备状态、环境控制与安全通行纳入统一门户，缩短现场响应链路。',
        image: '/images/aspace-one/showcase-control.jpg',
        apps: [
          { id: 'device-center', label: '设备中心', icon: 'devices_other' },
          { id: 'smart-sensor', label: '智能传感', icon: 'sensors' },
          { id: 'access-security', label: '门禁安防', icon: 'shield_lock' },
        ],
      },
      {
        id: 'warehouse',
        label: '智慧仓储',
        title: '让资产流转更清晰可追溯',
        lead: '从台账到借还、盘点，帮助仓储与行政团队掌握物资位置与状态。',
        image: '/images/aspace-one/app-resource.jpg',
        apps: [
          { id: 'resource', label: '资产管理', icon: 'inventory_2' },
          { id: 'visitor-booking', label: '访客邀约', icon: 'person_add' },
          { id: 'info-publish', label: '信息发布', icon: 'campaign' },
        ],
      },
    ],
  },
  infra: {
    title: '连接空间业务、覆盖多场景的智能应用能力',
    cta: '浏览应用广场',
    stats: [
      { value: '20', unit: '+', label: '空间智能应用' },
      { value: '9', unit: '', label: '业务能力分类' },
      { value: '300', unit: '+', label: '典型落地场景' },
      { value: '10000', unit: '+', label: '业务协同链路' },
    ],
  },
}

export const defaultAspaceHelp = {
  title: '知识库',
  lead: '搜索知识、获取帮助，让问题更快解决',
  searchPlaceholder: '搜索帮助文档、问题或关键词，例如：如何预约会议室、如何申请权限',
  docsLead: '精选指南与操作说明，快速上手 Aspace空间智能。',
  docsList: {
    mode: 'auto',
    sort: 'catalog',
    limit: 0,
    hideFeatured: true,
    manualIds: [],
  },
  hotSearches: ['会议室预约', '权限申请', '能耗数据接入', '电子相册发布', '产品说明书'],
  categories: [
    { icon: 'description', name: '全部文档' },
    { icon: 'deployed_code', name: '数字孪生' },
    { icon: 'groups', name: '会议管理' },
    { icon: 'campaign', name: '信息发布' },
    { icon: 'business_center', name: '资产管理' },
    { icon: 'eco', name: '能源能耗' },
    { icon: 'co2', name: '双碳管理' },
    { icon: 'shield_lock', name: '门禁安防' },
    { icon: 'hub', name: '智能底座' },
    { icon: 'person_add', name: '访客管理' },
  ],
  extraCategories: [
    { icon: 'menu_book', name: '产品说明书' },
  ],
  manualGroups: [
    { icon: 'lightbulb', name: '灯' },
    { icon: 'toggle_on', name: '开关插座' },
    { icon: 'sensors', name: '传感器' },
    { icon: 'tablet', name: '中控屏' },
    { icon: 'ac_unit', name: '空调' },
    { icon: 'router', name: '网关' },
  ],
  featuredDocs: [
    { title: 'Aspace空间智能快速入门指南', date: '2026-09-12', badge: '新手必读', tone: 'blue', art: 'lines' },
    { title: '能源能耗数据接入说明', date: '2026-09-10', badge: '热门文档', tone: 'teal', art: 'chart' },
  ],
  docs: [
    { id: 'doc-getting-started', title: 'Aspace空间智能快速入门指南', category: '全部文档', date: '2026-09-12', featured: true, keywords: '权限申请 账号绑定 入门', badge: '新手必读', tone: 'blue', art: 'lines', fileUrl: '' },
    { id: 'doc-energy', title: '能源能耗数据接入说明', category: '能源能耗', date: '2026-09-10', featured: true, keywords: '能耗数据接入 网关 采集', badge: '热门文档', tone: 'teal', art: 'chart', fileUrl: '' },
    { id: 'doc-poster', title: 'AI画报使用手册', category: '信息发布', date: '2026-09-08', featured: false, keywords: '模板 发布', badge: '推荐', tone: 'blue', art: 'lines', fileUrl: '' },
    { id: 'doc-album', title: '电子相册发布流程', category: '信息发布', date: '2026-09-06', featured: false, keywords: '电子相册发布 多屏同步', badge: '推荐', tone: 'blue', art: 'lines', fileUrl: '' },
    { id: 'doc-meeting', title: '会议室预约配置操作指南', category: '会议管理', date: '2026-09-03', featured: false, keywords: '会议室预约 中控屏配置 设备绑定', badge: '推荐', tone: 'blue', art: 'lines', fileUrl: '' },
    { id: 'doc-device-api', title: '设备管理平台 API 文档', category: '智能底座', date: '2026-08-28', featured: false, keywords: '接口 对接', badge: '推荐', tone: 'blue', art: 'lines', fileUrl: '' },
    { id: 'doc-delivery', title: '项目实施规范', category: '智能底座', date: '2026-08-20', featured: false, keywords: '权限申请 交付 验收', badge: '推荐', tone: 'blue', art: 'lines', fileUrl: '' },
  ],
  updates: [
    { date: '2026-09-12', title: 'Aspace空间智能快速入门指南', desc: '权限申请 账号绑定 入门' },
    { date: '2026-09-10', title: '能源能耗数据接入说明', desc: '能耗数据接入 网关 采集' },
    { date: '2026-09-08', title: 'AI画报使用手册', desc: '模板 发布' },
    { date: '2026-09-06', title: '电子相册发布流程', desc: '电子相册发布 多屏同步' },
    { date: '2026-09-03', title: '会议室预约配置操作指南', desc: '会议室预约 中控屏配置 设备绑定' },
  ],
  support: {
    title: '有任何问题，请联系我们的客服人员',
    subtitle: '留下手机号，客服将尽快与您联系',
  },
}

export function normalizeAppButtons(value = {}) {
  const clean = (input, fallback) => String(input ?? fallback ?? '').trim().slice(0, 40) || fallback
  // 角标允许清空，因此只有字段缺失时才回退到默认值。
  const optional = (input, fallback) => (input === undefined ? fallback : String(input).trim().slice(0, 12))
  return {
    androidLabel: clean(value.androidLabel, defaultAppButtons.androidLabel),
    iosLabel: clean(value.iosLabel, defaultAppButtons.iosLabel),
    switchToAndroid: clean(value.switchToAndroid, defaultAppButtons.switchToAndroid),
    switchToIos: clean(value.switchToIos, defaultAppButtons.switchToIos),
    switchToAndroidTag: optional(value.switchToAndroidTag, defaultAppButtons.switchToAndroidTag),
    switchToIosTag: optional(value.switchToIosTag, defaultAppButtons.switchToIosTag),
  }
}

const initialData = {
  apps: [{
    id: 'artink',
    name: 'AI投屏',
    description: '通过 Artink App 管理电子纸设备、同步创意内容，开启更轻盈的智能生活。',
    iconUrl: '',
    heroImageUrl: '',
    desktopBannerUrl: '/images/app-download/back.png',
    downloadTitle: 'AI投屏',
    downloadSubtitle: '随时随地，连接并管理智能空间',
    downloadDescription: '通过 Artink App 管理电子纸设备、同步创意内容，开启更轻盈的智能生活。',
    features: structuredClone(defaultAppFeatures),
    buttons: structuredClone(defaultAppButtons),
    iosStoreUrl: 'https://apps.apple.com/cn/app/id6590617105',
    androidDownloadUrl: '',
    privacyUrl: '',
    termsUrl: '',
    published: true,
    updatedAt: new Date().toISOString(),
  }],
  releases: [],
  pageConfigs: [],
  aspaceQuickActions: structuredClone(defaultAspaceQuickActions),
  aspaceCatalog: structuredClone(defaultAspaceCatalog),
  aspaceHome: structuredClone(defaultAspaceHome),
  aspaceHelp: structuredClone(defaultAspaceHelp),
  aspaceActivities: [],
  downloadEvents: [],
  demoRequests: [],
  mediaAssets: [],
  adminUsers: [],
  auditLogs: [],
  sourceHealth: { status: 'unknown', checkedAt: null, message: '' },
}

let state
let writeQueue = Promise.resolve()

async function persist() {
  const directory = path.dirname(config.dataFile)
  await mkdir(directory, { recursive: true })
  const temporary = `${config.dataFile}.tmp`
  await writeFile(temporary, JSON.stringify(state, null, 2), 'utf8')
  await rename(temporary, config.dataFile)
}

export async function initStore() {
  try {
    state = JSON.parse(await readFile(config.dataFile, 'utf8'))
  } catch {
    state = structuredClone(initialData)
  }

  for (const [key, value] of Object.entries(initialData)) {
    if (state[key] === undefined) state[key] = structuredClone(value)
  }

  if (!state.adminUsers.length) {
    state.adminUsers.push({
      id: randomUUID(),
      email: config.adminEmail.toLowerCase(),
      name: '系统管理员',
      passwordHash: await bcrypt.hash(config.adminPassword, 12),
      role: 'super_admin',
      enabled: true,
      createdAt: new Date().toISOString(),
    })
  }
  await persist()
  return state
}

export function db() {
  if (!state) throw new Error('Store has not been initialized')
  return state
}

export function save() {
  // 上一次写盘失败时不能让队列永久 rejected，否则后续所有保存都会连环失败。
  const job = writeQueue.catch(() => {}).then(persist)
  writeQueue = job.catch(() => {})
  return job
}

export function addRecord(collection, record) {
  const value = { id: randomUUID(), createdAt: new Date().toISOString(), ...record }
  db()[collection].push(value)
  return save().then(() => value)
}

export async function addAudit(user, action, target, details = {}) {
  return addRecord('auditLogs', {
    userId: user?.id || null,
    userEmail: user?.email || (user?.authSub ? `钉钉 · ${user.name}` : 'system'),
    action,
    target,
    details,
  })
}

export function publicUser(user) {
  const { passwordHash, ...safe } = user
  return safe
}
