import { randomUUID } from 'node:crypto'
import { db } from '../../lib/store.js'
import { HARDWARE_PRODUCTS } from '../../../../src/data/hardware-catalog.js'
import { buildProductStory } from '../../../../src/data/hardware-product-details.js'

export const PRODUCT_LIBRARY_PAGE_KEY = 'product-library'

const LINE_IDS = new Set(['space', 'retail', 'consumer'])

/** 全部商品页 / 后台商品分类（按业务分类表） */
export const PRODUCT_LIBRARY_CATEGORIES = [
  { id: 'control-interaction', name: '控制与交互', lineId: 'space' },
  { id: 'sense-iot', name: '感知、执行与物联', lineId: 'space' },
  { id: 'space-business', name: '空间与业务终端', lineId: 'space' },
]

/** 静态目录商品 → 新分类 */
const PRODUCT_LIBRARY_CATEGORY_BY_PRODUCT_ID = {
  'control-screen': 'control-interaction',
  gateway: 'control-interaction',
  'switch-control': 'control-interaction',
  'e-table-sign': 'control-interaction',
  'smart-door-sign': 'space-business',
  'meeting-info-screen': 'space-business',
  'guide-color-light': 'sense-iot',
  'desk-screen': 'control-interaction',
  'smart-hvac': 'control-interaction',
  'smart-lighting': 'sense-iot',
  sensor: 'sense-iot',
  'energy-meter': 'sense-iot',
  'eink-frame': 'sense-iot',
  'smart-meeting': 'space-business',
  'office-device': 'space-business',
  aap: 'space-business',
  'cast-box': 'space-business',
  'info-publish-box': 'space-business',
}

/** 旧分类 id → 新分类 */
const LEGACY_CATEGORY_TO_LIBRARY = {
  'space-terminal': 'control-interaction',
  'env-control': 'control-interaction',
  'edge-access': 'control-interaction',
  'sense-meter': 'sense-iot',
  'meeting-office': 'space-business',
  'asset-inventory': 'space-business',
  'consumer-devices': 'sense-iot',
}

function cleanText(value, fallback = '', max = 2000) {
  return String(value ?? fallback ?? '').trim().slice(0, max)
}

function cleanCategoryId(value, fallback = '') {
  const text = String(value ?? fallback ?? '').trim().toLowerCase()
  const id = text.replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  return id.slice(0, 40)
}

function cleanUrl(value, fallback = '') {
  // 明确传空字符串表示用户清空，不要回填默认图
  if (value === '' || value === null) return ''
  if (value === undefined) {
    const fb = String(fallback ?? '').trim()
    if (!fb) return ''
    return cleanUrl(fb, '')
  }
  const url = String(value).trim()
  if (!url) return ''
  if (url.startsWith('/') && !url.startsWith('//')) return url.slice(0, 1000)
  try {
    const parsed = new URL(url)
    if (!['http:', 'https:'].includes(parsed.protocol)) return ''
    return parsed.toString().slice(0, 2000)
  } catch {
    return ''
  }
}

function cleanHref(value, fallback = '') {
  const text = String(value ?? '').trim()
  if (!text) return fallback || ''
  if (text.startsWith('#') && text.length < 80) return text
  if (text.startsWith('/') && !text.startsWith('//')) return text.slice(0, 1000)
  if (/^https?:\/\//i.test(text)) return cleanUrl(text, fallback)
  return `/${text.replace(/^\/+/, '')}`.slice(0, 1000)
}

function cleanSlug(value, fallback = '') {
  const raw = String(value || fallback || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return (raw || fallback || `p-${randomUUID().slice(0, 8)}`).slice(0, 60)
}

function cleanLines(value, maxItems = 8, maxLen = 80) {
  const list = Array.isArray(value)
    ? value
    : String(value || '')
      .split(/[\n,，]+/)
      .map((item) => item.trim())
  return list.map((item) => cleanText(item, '', maxLen)).filter(Boolean).slice(0, maxItems)
}

function emptyStory(product = {}) {
  const cover = product.coverImage || ''
  const name = product.name || '未命名产品'
  return {
    hero: {
      title: name,
      headline: product.shortDescription || '',
      description: product.fullDescription || product.shortDescription || '',
      ctaLabel: '查看它如何工作',
      ctaHref: '#hpi-how',
      backgroundImage: '',
      deviceImage: cover,
    },
    showcase: {
      title: '产品亮点',
      subtitle: '',
      mediaType: 'image',
      image: cover,
      gallery: cover
        ? [{ url: cover, caption: '产品主图' }, { url: '', caption: '' }, { url: '', caption: '' }, { url: '', caption: '' }, { url: '', caption: '' }]
        : [
            { url: '', caption: '' },
            { url: '', caption: '' },
            { url: '', caption: '' },
            { url: '', caption: '' },
            { url: '', caption: '' },
          ],
      model3d: { src: '', title: '', poster: '' },
      points: [
        { title: '', desc: '' },
        { title: '', desc: '' },
        { title: '', desc: '' },
        { title: '', desc: '' },
      ],
    },
    capabilities: {
      title: '核心能力',
      items: [
        { icon: 'sensors', title: '', desc: '' },
        { icon: 'cloud_upload', title: '', desc: '' },
        { icon: 'notifications_active', title: '', desc: '' },
        { icon: 'bolt', title: '', desc: '' },
      ],
    },
    value: {
      title: '原理与链路',
      subtitle: '',
      diagramImage: '',
    },
    howItWorks: {
      title: '',
      stages: [
        { title: '', caption: '', image: '' },
        { title: '', caption: '', image: '' },
        { title: '', caption: '', image: '' },
        { title: '', caption: '', image: '' },
      ],
    },
    specs: {
      title: '产品参数',
      groups: [],
      rows: [{ label: '', value: '' }],
    },
    videos: {
      title: '使用视频',
      items: [],
    },
    detailImages: {
      title: '产品详情信息',
      subtitle: '',
      items: [],
    },
    scenarios: {
      title: '应用场景',
      items: [
        {
          title: '',
          subtitle: '',
          desc: '',
          sceneImage: '',
          logoImage: '',
          icon: 'groups',
          tags: [
            { label: '', icon: 'touch_app', logoImage: '' },
            { label: '', icon: 'link', logoImage: '' },
            { label: '', icon: 'restart_alt', logoImage: '' },
          ],
        },
        {
          title: '',
          subtitle: '',
          desc: '',
          sceneImage: '',
          logoImage: '',
          icon: 'apartment',
          tags: [
            { label: '', icon: 'eco', logoImage: '' },
            { label: '', icon: 'deployed_code', logoImage: '' },
            { label: '', icon: 'monitoring', logoImage: '' },
          ],
        },
        {
          title: '',
          subtitle: '',
          desc: '',
          sceneImage: '',
          logoImage: '',
          icon: 'diamond',
          tags: [
            { label: '', icon: 'login', logoImage: '' },
            { label: '', icon: 'play_circle', logoImage: '' },
            { label: '', icon: 'desktop_windows', logoImage: '' },
          ],
        },
      ],
    },
    cases: {
      title: '实际案例',
      items: [
        { title: '', desc: '', image: '' },
        { title: '', desc: '', image: '' },
        { title: '', desc: '', image: '' },
      ],
    },
    album: {
      title: '产品相册',
      items: [],
    },
    closing: {
      title: '',
      desc: '',
      primaryLabel: '预约方案演示',
      softLinks: [
        { label: '查看技术资料', action: 'demo' },
        { label: '获取产品文档', action: 'demo' },
      ],
    },
  }
}

function padList(list, count, factory) {
  const next = Array.isArray(list) ? [...list] : []
  while (next.length < count) next.push(factory())
  return next.slice(0, count)
}

function cleanStage(value = {}, fallback = {}) {
  return {
    title: cleanText(value.title, fallback.title || '', 40),
    caption: cleanText(value.caption, fallback.caption || '', 80),
    image: cleanUrl(value.image, fallback.image || ''),
  }
}

function cleanSceneTag(value = {}, fallback = {}) {
  if (typeof value === 'string') {
    return {
      label: cleanText(value, typeof fallback === 'string' ? fallback : fallback.label || '', 20),
      icon: cleanText(typeof fallback === 'object' ? fallback.icon : '', '', 40) || 'circle',
      logoImage: cleanUrl(typeof fallback === 'object' ? fallback.logoImage : undefined, ''),
    }
  }
  const fb = typeof fallback === 'object' && fallback ? fallback : {}
  return {
    label: cleanText(value.label, fb.label || '', 20),
    icon: cleanText(value.icon, fb.icon || 'circle', 40) || 'circle',
    logoImage: cleanUrl(value.logoImage !== undefined ? value.logoImage : undefined, fb.logoImage || ''),
  }
}

function cleanScene(value = {}, fallback = {}) {
  const hasTags = Array.isArray(value.tags)
  const tags = Array.from({ length: 3 }, (_, index) => {
    const raw = hasTags ? value.tags[index] : undefined
    const fb = Array.isArray(fallback.tags) ? fallback.tags[index] : undefined
    return cleanSceneTag(raw === undefined ? {} : raw, fb || {})
  })
  return {
    title: cleanText(value.title, fallback.title || '', 40),
    subtitle: cleanText(value.subtitle, fallback.subtitle || '', 60),
    desc: cleanText(value.desc, fallback.desc || '', 280),
    sceneImage: cleanUrl(value.sceneImage, fallback.sceneImage || ''),
    logoImage: cleanUrl(value.logoImage !== undefined ? value.logoImage : undefined, fallback.logoImage || ''),
    icon: cleanText(value.icon, fallback.icon || 'category', 40) || 'category',
    tags,
  }
}

function cleanCase(value = {}, fallback = {}) {
  return {
    title: cleanText(value.title, fallback.title || '', 80),
    desc: cleanText(value.desc, fallback.desc || '', 400),
    image: cleanUrl(value.image, fallback.image || ''),
  }
}

function cleanAlbumItem(value = {}, fallback = {}) {
  return {
    url: cleanUrl(value.url, fallback.url || ''),
    caption: cleanText(value.caption, fallback.caption || '', 80),
  }
}

function cleanAlbum(value = {}, fallback = {}) {
  const source = Array.isArray(value.items) ? value.items : (Array.isArray(fallback.items) ? fallback.items : [])
  const items = source
    .slice(0, 12)
    .map((item, index) => cleanAlbumItem(item || {}, fallback.items?.[index] || {}))
    .filter((item) => item.url)
  return {
    title: cleanText(value.title, fallback.title || '产品相册', 80),
    items,
  }
}

function cleanDetailImages(value = {}, fallback = {}) {
  const source = Array.isArray(value.items) ? value.items : (Array.isArray(fallback.items) ? fallback.items : [])
  const items = source
    .slice(0, 12)
    .map((item, index) => cleanAlbumItem(item || {}, fallback.items?.[index] || {}))
    .filter((item) => item.url)
  return {
    title: cleanText(value.title, fallback.title || '产品详情信息', 80),
    subtitle: cleanText(value.subtitle, fallback.subtitle || '', 160),
    items,
  }
}

function cleanGalleryItem(item = {}, fallback = {}) {
  const raw = typeof item === 'string' ? { url: item, caption: '' } : item || {}
  const fb = typeof fallback === 'string' ? { url: fallback, caption: '' } : fallback || {}
  return {
    url: cleanUrl(raw.url !== undefined ? raw.url : undefined, fb.url || ''),
    caption: cleanText(raw.caption, fb.caption || '', 80),
  }
}

function cleanShowcase(value = {}, fallback = {}) {
  const modelIn = value.model3d && typeof value.model3d === 'object' ? value.model3d : {}
  const modelFb = fallback.model3d && typeof fallback.model3d === 'object' ? fallback.model3d : {}
  const model3d = {
    src: cleanUrl(modelIn.src !== undefined ? modelIn.src : undefined, modelFb.src || ''),
    title: cleanText(modelIn.title, modelFb.title || '', 80),
    poster: cleanUrl(modelIn.poster !== undefined ? modelIn.poster : undefined, modelFb.poster || ''),
  }
  const gallerySource = Array.isArray(value.gallery)
    ? value.gallery
    : Array.isArray(fallback.gallery)
      ? fallback.gallery
      : []
  const gallery = padList(gallerySource, 5, () => ({ url: '', caption: '' })).map((item, index) =>
    cleanGalleryItem(item || {}, fallback.gallery?.[index] || {})
  )
  const image =
    cleanUrl(value.image !== undefined ? value.image : undefined, fallback.image || '') ||
    gallery.find((item) => item.url)?.url ||
    ''
  const points = padList(value.points, 4, () => ({ title: '', desc: '' })).map((point, index) => ({
    title: cleanText(point?.title, fallback.points?.[index]?.title || '', 40),
    desc: cleanText(point?.desc, fallback.points?.[index]?.desc || '', 160),
  }))
  return {
    title: cleanText(value.title, fallback.title || '产品亮点', 80),
    subtitle: cleanText(value.subtitle, fallback.subtitle || '', 240),
    mediaType: 'image',
    image,
    gallery,
    model3d,
    points,
  }
}

function cleanCapabilities(value = {}, fallback = {}) {
  const icons = ['sensors', 'cloud_upload', 'notifications_active', 'bolt']
  const items = padList(value.items, 4, () => ({ icon: '', title: '', desc: '' })).map((item, index) => ({
    icon: cleanText(item?.icon, fallback.items?.[index]?.icon || icons[index] || 'check_circle', 40) || icons[index] || 'check_circle',
    title: cleanText(item?.title, fallback.items?.[index]?.title || '', 40),
    desc: cleanText(item?.desc, fallback.items?.[index]?.desc || '', 160),
  }))
  return {
    title: cleanText(value.title, fallback.title || '核心能力', 80),
    items,
  }
}

function cleanSpecRows(source = [], fallbackRows = []) {
  return source
    .slice(0, 48)
    .map((row, index) => {
      const kind = row?.kind === 'group' ? 'group' : 'row'
      return {
        kind,
        label: cleanText(row?.label, fallbackRows?.[index]?.label || '', kind === 'group' ? 80 : 48),
        value: cleanText(row?.value, fallbackRows?.[index]?.value || '', 200),
      }
    })
    .filter((row) => row.label || row.value || row.kind === 'group')
}

function cleanSpecs(value = {}, fallback = {}) {
  const groupSource = Array.isArray(value.groups) ? value.groups : []
  const groups = groupSource.slice(0, 8).map((group, groupIndex) => {
    const fb = Array.isArray(fallback.groups) ? fallback.groups[groupIndex] || {} : {}
    const rows = cleanSpecRows(
      Array.isArray(group?.rows) ? group.rows : [],
      Array.isArray(fb.rows) ? fb.rows : [],
    )
    return {
      title: cleanText(group?.title, fb.title || '', 80),
      rows: rows.length ? rows : [{ kind: 'row', label: '', value: '' }],
    }
  }).filter((group) => group.title || group.rows.some((row) => row.label || row.value))

  const source = Array.isArray(value.rows) ? value.rows : (Array.isArray(fallback.rows) ? fallback.rows : [])
  const rows = cleanSpecRows(source, Array.isArray(fallback.rows) ? fallback.rows : [])
  return {
    title: cleanText(value.title, fallback.title || '产品参数', 80),
    groups,
    rows: rows.length || groups.length ? rows : [{ kind: 'row', label: '', value: '' }],
  }
}

function cleanVideos(value = {}, fallback = {}) {
  const source = Array.isArray(value.items) ? value.items : (Array.isArray(fallback.items) ? fallback.items : [])
  const items = source
    .slice(0, 8)
    .map((item, index) => ({
      title: cleanText(item?.title, fallback.items?.[index]?.title || '', 80),
      url: cleanUrl(item?.url !== undefined ? item.url : undefined, fallback.items?.[index]?.url || ''),
      cover: cleanUrl(item?.cover !== undefined ? item.cover : undefined, fallback.items?.[index]?.cover || ''),
      caption: cleanText(item?.caption, fallback.items?.[index]?.caption || '', 160),
    }))
    .filter((item) => item.url || item.cover || item.title)
  return {
    title: cleanText(value.title, fallback.title || '使用视频', 80),
    items,
  }
}

function cleanStory(value = {}, fallback = {}) {
  const heroIn = value.hero || {}
  const heroFb = fallback.hero || {}
  const showcaseIn = value.showcase || {}
  const showcaseFb = fallback.showcase || {}
  const capsIn = value.capabilities || {}
  const capsFb = fallback.capabilities || {}
  const valueIn = value.value || {}
  const valueFb = fallback.value || {}
  const howIn = value.howItWorks || {}
  const howFb = fallback.howItWorks || {}
  const specsIn = value.specs || {}
  const specsFb = fallback.specs || {}
  const videosIn = value.videos || {}
  const videosFb = fallback.videos || {}
  const scenesIn = value.scenarios || {}
  const scenesFb = fallback.scenarios || {}
  const casesIn = value.cases || {}
  const casesFb = fallback.cases || {}
  const albumIn = value.album || {}
  const albumFb = fallback.album || {}
  const detailIn = value.detailImages || {}
  const detailFb = fallback.detailImages || {}
  const closeIn = value.closing || {}
  const closeFb = fallback.closing || {}
  const stages = padList(howIn.stages, 4, () => ({ title: '', caption: '', image: '' }))
    .map((stage, index) => cleanStage(stage, howFb.stages?.[index] || {}))
  const scenes = padList(scenesIn.items, 3, () => ({
    title: '',
    subtitle: '',
    desc: '',
    sceneImage: '',
    logoImage: '',
    icon: 'category',
    tags: [
      { label: '', icon: 'circle', logoImage: '' },
      { label: '', icon: 'circle', logoImage: '' },
      { label: '', icon: 'circle', logoImage: '' },
    ],
  })).map((item, index) => cleanScene(item, scenesFb.items?.[index] || {}))
  const cases = padList(casesIn.items, 3, () => ({ title: '', desc: '', image: '' }))
    .map((item, index) => cleanCase(item, casesFb.items?.[index] || {}))
  const softLinks = padList(closeIn.softLinks, 2, () => ({ label: '', action: 'demo' }))
    .map((link, index) => ({
      label: cleanText(link.label, closeFb.softLinks?.[index]?.label || '', 40),
      action: cleanText(link.action, closeFb.softLinks?.[index]?.action || 'demo', 20) || 'demo',
    }))
  return {
    hero: {
      title: cleanText(heroIn.title, heroFb.title || '', 80),
      headline: cleanText(heroIn.headline, heroFb.headline || '', 160),
      description: cleanText(heroIn.description, heroFb.description || '', 400),
      ctaLabel: cleanText(heroIn.ctaLabel, heroFb.ctaLabel || '查看它如何工作', 40),
      ctaHref: cleanHref(heroIn.ctaHref, heroFb.ctaHref || '#hpi-how'),
      backgroundImage: cleanUrl(heroIn.backgroundImage, heroFb.backgroundImage || ''),
      deviceImage: cleanUrl(heroIn.deviceImage, heroFb.deviceImage || ''),
    },
    showcase: cleanShowcase(showcaseIn, showcaseFb),
    capabilities: cleanCapabilities(capsIn, capsFb),
    value: {
      title: cleanText(valueIn.title, valueFb.title || '原理与链路', 80),
      subtitle: cleanText(valueIn.subtitle, valueFb.subtitle || '', 240),
      // 兼容旧数据：原 deviceImage / 拼装文案区 → 单张功能架构图
      diagramImage: cleanUrl(
        valueIn.diagramImage !== undefined ? valueIn.diagramImage : valueIn.deviceImage,
        valueFb.diagramImage || valueFb.deviceImage || '',
      ),
    },
    howItWorks: {
      title: cleanText(howIn.title, howFb.title || '', 80),
      stages,
    },
    specs: cleanSpecs(specsIn, specsFb),
    videos: cleanVideos(videosIn, videosFb),
    scenarios: {
      title: cleanText(scenesIn.title, scenesFb.title || '', 80),
      items: scenes,
    },
    cases: {
      title: cleanText(casesIn.title, casesFb.title || '实际案例', 80),
      items: cases,
    },
    album: cleanAlbum(albumIn, albumFb),
    detailImages: cleanDetailImages(detailIn, detailFb),
    closing: {
      title: cleanText(closeIn.title, closeFb.title || '', 80),
      desc: cleanText(closeIn.desc, closeFb.desc || '', 240),
      primaryLabel: cleanText(closeIn.primaryLabel, closeFb.primaryLabel || '预约方案演示', 20),
      softLinks,
    },
  }
}

function catalogProduct(id) {
  return HARDWARE_PRODUCTS.find((item) => item.id === id || item.slug === id) || null
}

function seedItem(product) {
  const story = buildProductStory(product)
  const isSpace = product.productLine === 'space'
  return {
    id: product.slug || product.id,
    slug: product.slug || product.id,
    name: product.name,
    tag: product.id === 'control-screen' ? '旗舰产品' : '',
    hardwareLine: product.productLine || 'space',
    category: resolveSeedCategory(product),
    coverImage: product.coverImage || '',
    shortDescription: product.shortDescription || '',
    fullDescription: product.fullDescription || '',
    capabilities: product.capabilities || [],
    scenarios: product.scenarios || [],
    detailCtaLabel: '查看产品详情',
    solutionLabel: isSpace ? '了解 ASpace 总体方案' : '',
    solutionHref: isSpace ? '/solutions/' : '',
    linkedHardwareIds: [product.id],
    published: true,
    releasedAt: '',
    story,
  }
}

function resolveSeedCategory(product) {
  const id = product.id || product.slug
  if (PRODUCT_LIBRARY_CATEGORY_BY_PRODUCT_ID[id]) return PRODUCT_LIBRARY_CATEGORY_BY_PRODUCT_ID[id]
  if (PRODUCT_LIBRARY_CATEGORY_BY_PRODUCT_ID[product.slug]) return PRODUCT_LIBRARY_CATEGORY_BY_PRODUCT_ID[product.slug]
  return LEGACY_CATEGORY_TO_LIBRARY[product.category] || ''
}

function defaultCategories() {
  return PRODUCT_LIBRARY_CATEGORIES.map((item) => ({
    id: item.id,
    name: item.name,
    lineId: item.lineId || '',
  }))
}

export function defaultProductLibraryContent() {
  return {
    categories: defaultCategories(),
    items: HARDWARE_PRODUCTS
      .filter((item) => item.published !== false)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map(seedItem),
  }
}

function normalizeLibraryCategory(value, id, slug, fallback = {}, allowed = new Set()) {
  const raw = cleanCategoryId(value, '')
  if (raw && allowed.has(raw)) return raw
  const mapped = LEGACY_CATEGORY_TO_LIBRARY[raw]
  if (mapped && allowed.has(mapped)) return mapped
  const fb = cleanCategoryId(fallback.category || '', '')
  if (fb && allowed.has(fb)) return fb
  const mappedFb = LEGACY_CATEGORY_TO_LIBRARY[fb]
  if (mappedFb && allowed.has(mappedFb)) return mappedFb
  const seeded = PRODUCT_LIBRARY_CATEGORY_BY_PRODUCT_ID[id] || PRODUCT_LIBRARY_CATEGORY_BY_PRODUCT_ID[slug] || ''
  if (seeded && allowed.has(seeded)) return seeded
  return ''
}

function uniqueCategoryId(preferred, used) {
  let base = cleanCategoryId(preferred, '')
  if (!base) base = `c-${randomUUID().slice(0, 8)}`
  let id = base
  let n = 2
  while (used.has(id)) {
    id = `${base}-${n}`.slice(0, 40)
    n += 1
    if (n > 80) {
      id = `c-${randomUUID().slice(0, 8)}`
      break
    }
  }
  return id
}

function validateCategories(value, fallback) {
  const source = Array.isArray(value)
    ? value
    : Array.isArray(fallback)
      ? fallback
      : defaultCategories()
  const used = new Set()
  const next = []
  for (const raw of source.slice(0, 24)) {
    const name = cleanText(raw?.name, '', 40)
    if (!name) continue
    const lineId = LINE_IDS.has(raw?.lineId) ? raw.lineId : ''
    const id = uniqueCategoryId(raw?.id, used)
    used.add(id)
    next.push({ id, name, lineId })
  }
  return next
}

function validateItem(value = {}, fallback = {}, allowedCategories = new Set()) {
  const catalog = catalogProduct(value.id || value.slug || fallback.id)
  const base = catalog ? seedItem(catalog) : fallback
  const name = cleanText(value.name, fallback.name || base.name || '未命名产品', 80)
  const id = cleanText(value.id, fallback.id || `p-${randomUUID().slice(0, 8)}`, 40)
    || `p-${randomUUID().slice(0, 8)}`
  const slug = cleanSlug(value.slug, fallback.slug || base.slug || id)
  const hardwareLine = LINE_IDS.has(value.hardwareLine) ? value.hardwareLine : (fallback.hardwareLine || base.hardwareLine || 'space')
  let storyFallback = fallback.story || base.story || emptyStory({ name, coverImage: value.coverImage || base.coverImage, shortDescription: value.shortDescription, fullDescription: value.fullDescription })
  // 用叙事默认补齐商品轮播图，避免 CMS 旧数据缺少 gallery
  try {
    const built = buildProductStory({
      id,
      slug,
      name,
      productLine: hardwareLine,
      coverImage: value.coverImage || base.coverImage || '',
      shortDescription: value.shortDescription || base.shortDescription || '',
      fullDescription: value.fullDescription || base.fullDescription || '',
      capabilities: value.capabilities || base.capabilities || [],
      scenarios: value.scenarios || base.scenarios || [],
      gallery: value.gallery || base.gallery || [],
    })
    const hasGallery = Array.isArray(storyFallback.showcase?.gallery) && storyFallback.showcase.gallery.some((g) => g?.url)
    if (!hasGallery && built?.showcase?.gallery?.some((g) => g?.url)) {
      storyFallback = {
        ...storyFallback,
        showcase: {
          ...(storyFallback.showcase || {}),
          ...(built.showcase || {}),
          mediaType: 'image',
          gallery: built.showcase.gallery,
          image: storyFallback.showcase?.image || built.showcase.image || '',
          points: Array.isArray(storyFallback.showcase?.points) && storyFallback.showcase.points.some((p) => p?.title)
            ? storyFallback.showcase.points
            : built.showcase.points,
        },
      }
    }
  } catch {
    // ignore story enrich errors
  }
  return {
    id,
    slug,
    name,
    tag: cleanText(value.tag, fallback.tag || base.tag || '', 20),
    hardwareLine,
    category: normalizeLibraryCategory(value.category, id, slug, fallback.category ? fallback : base, allowedCategories),
    coverImage: cleanUrl(value.coverImage, fallback.coverImage || base.coverImage || ''),
    shortDescription: cleanText(value.shortDescription, fallback.shortDescription || base.shortDescription || '', 240),
    fullDescription: cleanText(value.fullDescription, fallback.fullDescription || base.fullDescription || '', 600),
    capabilities: cleanLines(value.capabilities ?? fallback.capabilities ?? base.capabilities, 8, 40),
    scenarios: cleanLines(value.scenarios ?? fallback.scenarios ?? base.scenarios, 8, 40),
    detailCtaLabel: cleanText(value.detailCtaLabel, fallback.detailCtaLabel || base.detailCtaLabel || '查看产品详情', 20),
    solutionLabel: cleanText(value.solutionLabel, fallback.solutionLabel ?? base.solutionLabel ?? '', 40),
    solutionHref: cleanHref(value.solutionHref, fallback.solutionHref || base.solutionHref || ''),
    linkedHardwareIds: [...new Set(cleanLines(value.linkedHardwareIds ?? fallback.linkedHardwareIds ?? base.linkedHardwareIds, 24, 40))],
    published: value.published === undefined ? fallback.published !== false : Boolean(value.published),
    releasedAt: cleanText(value.releasedAt, fallback.releasedAt || base.releasedAt || '', 40),
    story: cleanStory(value.story || {}, storyFallback),
  }
}

export function validateProductLibraryContent(value = {}) {
  const fallback = defaultProductLibraryContent()
  const categories = validateCategories(value.categories, fallback.categories)
  const allowedCategories = new Set(categories.map((item) => item.id))
  const source = Array.isArray(value.items) ? value.items : fallback.items
  const usedSlugs = new Set()
  const items = source.slice(0, 80).map((item, index) => {
    const next = validateItem(item, {}, allowedCategories)
    let slug = next.slug
    if (usedSlugs.has(slug)) slug = `${slug}-${index + 1}`.slice(0, 60)
    usedSlugs.add(slug)
    return { ...next, slug }
  })
  // 仅补齐「投屏盒子 / 信息发布盒子」两个新建详情入口，绝不整目录灌库
  const ENSURE_NEW_PRODUCT_IDS = new Set(['cast-box', 'info-publish-box'])
  const known = new Set(items.flatMap((item) => [item.id, item.slug].filter(Boolean)))
  for (const product of HARDWARE_PRODUCTS.filter((row) => ENSURE_NEW_PRODUCT_IDS.has(row.id))) {
    const key = product.slug || product.id
    if (!key || known.has(key) || known.has(product.id)) continue
    if (items.length >= 80) break
    const seeded = validateItem(seedItem(product), {}, allowedCategories)
    let slug = seeded.slug
    if (usedSlugs.has(slug)) slug = `${slug}-new`.slice(0, 60)
    usedSlugs.add(slug)
    known.add(seeded.id)
    known.add(slug)
    items.push({ ...seeded, slug })
  }
  return { categories, items }
}

export function presentProductLibrary(page) {
  if (!page) return page
  return {
    ...page,
    draftContent: validateProductLibraryContent(page.draftContent || {}),
    publishedContent: validateProductLibraryContent(page.publishedContent || page.draftContent || {}),
  }
}

export function getProductLibraryConfig() {
  let page = db().pageConfigs.find((item) => item.pageKey === PRODUCT_LIBRARY_PAGE_KEY && item.locale === 'zh-CN')
  if (!page) {
    const now = new Date().toISOString()
    const content = validateProductLibraryContent(defaultProductLibraryContent())
    page = {
      id: randomUUID(),
      pageKey: PRODUCT_LIBRARY_PAGE_KEY,
      locale: 'zh-CN',
      status: 'published',
      draftContent: content,
      publishedContent: structuredClone(content),
      updatedAt: now,
      publishedAt: now,
    }
    db().pageConfigs.push(page)
  }
  return page
}

export function publicProductLibraryContent(page) {
  const content = validateProductLibraryContent(page?.publishedContent || {})
  return {
    categories: content.categories,
    items: content.items.filter((item) => item.published !== false),
  }
}
