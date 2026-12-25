import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { config } from '../../config.js'
import { addAudit, db, defaultAspaceCatalog, defaultAspaceHelp, defaultAspaceHome, defaultAspaceQuickActions, save } from '../../lib/store.js'
import { requireAuth } from '../admin/auth.js'
import { isDingtalkUser } from '../admin/dingtalk-directory.js'

export const publicAspaceRouter = Router()
export const adminAspaceRouter = Router()

const defaultsById = new Map(defaultAspaceQuickActions.map((item) => [item.id, item]))
const validAppIds = new Set([
  'resource',
  'screen',
  'poster',
  'energy',
  'album',
  'aspace',
  'info-publish',
  'deskplate',
  'digital-twin',
])
const visitorCookie = 'aso_portal_visitor'
const CUSTOM_APP_ID = /^custom-[a-z0-9-]{1,40}$/
const MAX_CUSTOM_APPS = 60

function visitorId(request, response) {
  const current = String(request.cookies?.[visitorCookie] || '')
  if (/^[0-9a-f-]{36}$/i.test(current)) return current
  const id = randomUUID()
  response.cookie(visitorCookie, id, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    maxAge: 365 * 24 * 60 * 60 * 1000,
    path: '/',
  })
  return id
}

function cleanActivity(value = {}) {
  const appId = String(value.appId || '').trim()
  if (!validAppIds.has(appId)) throw new Error('系统标识无效')
  const feature = String(value.feature || '').trim().slice(0, 100)
  if (!feature) throw new Error('功能点不能为空')
  const deepLink = String(value.deepLink || '').trim().slice(0, 500)
  if (deepLink && !deepLink.startsWith('/') && !/^https?:\/\//i.test(deepLink)) {
    throw new Error('继续访问链接格式无效')
  }
  return {
    appId,
    appName: String(value.appName || '').trim().slice(0, 80),
    project: String(value.project || '').trim().slice(0, 100),
    feature,
    deepLink,
  }
}

function cleanUrl(value) {
  const url = String(value || '').trim().slice(0, 500)
  if (!url) return ''
  if (url.startsWith('app:')) {
    const appId = url.slice(4)
    if (!['energy', 'poster', 'album', 'screen', 'resource'].includes(appId)) {
      throw new Error('应用链接格式无效')
    }
    return `app:${appId}`
  }
  if (url.startsWith('/') && !url.startsWith('//')) return url
  const parsed = new URL(url)
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('链接仅支持 HTTP、HTTPS 或站内路径')
  return parsed.toString()
}

function normalizeQuickActions(value) {
  if (!Array.isArray(value)) throw new Error('快捷入口配置格式无效')
  const source = new Map(value.map((item) => [String(item?.id || ''), item]))
  return defaultAspaceQuickActions.map((fallback) => {
    const item = source.get(fallback.id) || {}
    const label = String(item.label ?? fallback.label).trim().slice(0, 40)
    if (!label) throw new Error('快捷入口文案不能为空')
    return {
      id: fallback.id,
      icon: defaultsById.get(fallback.id).icon,
      label,
      url: cleanUrl(item.url),
    }
  })
}

function currentQuickActions() {
  try {
    return normalizeQuickActions(db().aspaceQuickActions)
  } catch {
    return structuredClone(defaultAspaceQuickActions)
  }
}

function normalizeCatalog(value = {}) {
  const defaultCategories = new Map(defaultAspaceCatalog.categories.map((item) => [item.id, item]))
  // 未传 categories 时用默认种子；传了则以提交列表为准（允许删除空闲默认分类，不再强制补回）
  const categorySource = Array.isArray(value.categories)
    ? value.categories
    : defaultAspaceCatalog.categories
  const sourceById = new Map(categorySource.map((item) => [String(item?.id || ''), item]))
  const seenIds = new Set()
  const orderedIds = categorySource
    .map((item) => String(item?.id || ''))
    .filter((id) => {
      if (!defaultCategories.has(id) || seenIds.has(id)) return false
      seenIds.add(id)
      return true
    })
  if (!orderedIds.length) throw new Error('至少保留一个业务分类')
  const categories = orderedIds.map((id) => {
    const fallback = defaultCategories.get(id)
    const item = sourceById.get(id) || {}
    const label = String(item.label ?? fallback.label).trim().slice(0, 40)
    if (!label) throw new Error('栏目标题不能为空')
    const icon = String(item.icon ?? fallback.icon).trim().slice(0, 40)
    if (!/^[a-z0-9_]+$/.test(icon)) throw new Error(`栏目“${label}”图标格式无效`)
    const iconUrl = String(item.iconUrl || '').trim().slice(0, 500)
    if (iconUrl && !/^(?:https?:\/\/|\/(?:api\/public\/uploads\/images|images)\/)/i.test(iconUrl)) {
      throw new Error(`栏目“${label}”自定义图标地址无效`)
    }
    return {
      id,
      icon,
      iconUrl,
      label,
      description: String(item.description ?? fallback.description).trim().slice(0, 160),
    }
  })
  const categoryIds = new Set(categories.map((item) => item.id))
  const fallbackCategoryId = categories[0].id
  const resolveCategory = (preferred, fallbackCategory) => {
    if (categoryIds.has(preferred)) return preferred
    if (categoryIds.has(fallbackCategory)) return fallbackCategory
    return fallbackCategoryId
  }
  const appItems = Array.isArray(value.apps) ? value.apps : []
  const appSource = new Map(appItems.map((item) => [String(item?.id || ''), item]))
  const normalizeApp = (item, fallback) => {
    const category = String(item.category || fallback.category)
    const name = String(item.name ?? fallback.name).trim().slice(0, 40) || fallback.name
    if (!name) throw new Error('应用标题不能为空')
    const description = String(item.description ?? fallback.description ?? '').trim().slice(0, 160)
    const image = String(item.image ?? fallback.image ?? '').trim().slice(0, 500)
    if (image && !/^(?:https?:\/\/|\/(?:api\/public\/uploads\/images|images)\/)/i.test(image)) {
      throw new Error(`应用“${name}”封面图地址无效`)
    }
    const url = String(item.url ?? fallback.url ?? '').trim().slice(0, 500)
    if (url && !/^(?:https?:\/\/|\/(?!\/))/i.test(url)) {
      throw new Error(`应用“${name}”跳转链接无效，请填写 http(s) 地址或以 / 开头的站内路径`)
    }
    return {
      id: fallback.id,
      name,
      category: resolveCategory(category, fallback.category),
      image,
      description,
      url,
    }
  }
  const apps = defaultAspaceCatalog.apps.map((fallback) => normalizeApp(appSource.get(fallback.id) || {}, fallback))
  const builtInIds = new Set(apps.map((app) => app.id))
  const customIds = new Set()
  appItems.forEach((item) => {
    const id = String(item?.id || '')
    if (builtInIds.has(id) || customIds.has(id)) return
    if (!CUSTOM_APP_ID.test(id)) throw new Error('新增应用编号格式无效')
    if (customIds.size >= MAX_CUSTOM_APPS) throw new Error(`最多新增 ${MAX_CUSTOM_APPS} 个应用`)
    customIds.add(id)
    apps.push(normalizeApp(item, { id, name: '', category: categories[0]?.id || '', image: '', description: '', url: '' }))
  })
  return { categories, apps }
}

function currentCatalog() {
  try {
    return normalizeCatalog(db().aspaceCatalog)
  } catch {
    return structuredClone(defaultAspaceCatalog)
  }
}

function cleanMediaUrl(value, label) {
  const url = String(value || '').trim().slice(0, 500)
  if (!url) return ''
  if (!/^(?:https?:\/\/|\/(?:api\/public\/uploads\/images|images)\/)/i.test(url)) {
    throw new Error(`${label}地址无效`)
  }
  return url
}

function cleanLinkUrl(value, label) {
  const url = String(value || '').trim().slice(0, 500)
  if (!url) return ''
  if (!/^(?:https?:\/\/|\/|app:)/i.test(url)) {
    throw new Error(`${label}跳转链接无效，请填写 http(s) 地址、站内路径或以 app: 开头的应用 ID`)
  }
  return url
}

function normalizeHome(value = {}) {
  const fallback = defaultAspaceHome
  const heroSource = value.hero || {}
  const panoramaSource = value.panorama || {}
  const scenesSource = value.scenes || {}
  const infraSource = value.infra || {}
  const panoramaItemsSource = new Map((Array.isArray(panoramaSource.items) ? panoramaSource.items : []).map((item) => [String(item?.id || ''), item]))
  const sceneItemsSource = new Map((Array.isArray(scenesSource.items) ? scenesSource.items : []).map((item) => [String(item?.id || ''), item]))
  const statsSource = Array.isArray(infraSource.stats) ? infraSource.stats : []

  const hero = {
    background: cleanMediaUrl(heroSource.background ?? fallback.hero.background, '首页背景图') || fallback.hero.background,
    title: String(heroSource.title ?? fallback.hero.title).trim().slice(0, 120) || fallback.hero.title,
    primaryCta: String(heroSource.primaryCta ?? fallback.hero.primaryCta).trim().slice(0, 40) || fallback.hero.primaryCta,
    secondaryCta: String(heroSource.secondaryCta ?? fallback.hero.secondaryCta).trim().slice(0, 40) || fallback.hero.secondaryCta,
  }

  const panorama = {
    title: String(panoramaSource.title ?? fallback.panorama.title).trim().slice(0, 60) || fallback.panorama.title,
    lead: String(panoramaSource.lead ?? fallback.panorama.lead).trim().slice(0, 160) || fallback.panorama.lead,
    moreLabel: String(panoramaSource.moreLabel ?? fallback.panorama.moreLabel).trim().slice(0, 40) || fallback.panorama.moreLabel,
    items: fallback.panorama.items.map((itemFallback) => {
      const item = panoramaItemsSource.get(itemFallback.id) || {}
      const linkSource = Array.isArray(item.items) ? item.items : []
      return {
        id: itemFallback.id,
        step: String(item.step ?? itemFallback.step).trim().slice(0, 8) || itemFallback.step,
        stage: String(item.stage ?? itemFallback.stage).trim().slice(0, 20) || itemFallback.stage,
        image: cleanMediaUrl(item.image ?? itemFallback.image, `业务全景「${itemFallback.title}」封面`) || itemFallback.image,
        href: cleanLinkUrl(item.href ?? itemFallback.href ?? '', `业务全景「${itemFallback.title}」`),
        title: String(item.title ?? itemFallback.title).trim().slice(0, 40) || itemFallback.title,
        desc: String(item.desc ?? itemFallback.desc).trim().slice(0, 80) || itemFallback.desc,
        items: itemFallback.items.map((linkFallback, index) => {
          const link = linkSource[index] || {}
          return {
            category: linkFallback.category,
            label: String(link.label ?? linkFallback.label).trim().slice(0, 30) || linkFallback.label,
            appId: String(link.appId ?? linkFallback.appId ?? '').trim().slice(0, 64) || linkFallback.appId || '',
          }
        }),
      }
    }),
  }

  const scenes = {
    title: String(scenesSource.title ?? fallback.scenes.title).trim().slice(0, 60) || fallback.scenes.title,
    lead: String(scenesSource.lead ?? fallback.scenes.lead).trim().slice(0, 160) || fallback.scenes.lead,
    items: fallback.scenes.items.map((itemFallback) => {
      const item = sceneItemsSource.get(itemFallback.id) || {}
      const appsSource = Array.isArray(item.apps) ? item.apps : []
      return {
        id: itemFallback.id,
        label: String(item.label ?? itemFallback.label).trim().slice(0, 30) || itemFallback.label,
        title: String(item.title ?? itemFallback.title).trim().slice(0, 60) || itemFallback.title,
        lead: String(item.lead ?? itemFallback.lead).trim().slice(0, 160) || itemFallback.lead,
        image: cleanMediaUrl(item.image ?? itemFallback.image, `业务场景「${itemFallback.label}」封面`) || itemFallback.image,
        apps: itemFallback.apps.map((appFallback, index) => {
          const app = appsSource[index] || {}
          return {
            id: appFallback.id,
            label: String(app.label ?? appFallback.label).trim().slice(0, 30) || appFallback.label,
            icon: appFallback.icon,
          }
        }),
      }
    }),
  }

  const infra = {
    title: String(infraSource.title ?? fallback.infra.title).trim().slice(0, 80) || fallback.infra.title,
    cta: String(infraSource.cta ?? fallback.infra.cta).trim().slice(0, 40) || fallback.infra.cta,
    stats: fallback.infra.stats.map((statFallback, index) => {
      const stat = statsSource[index] || {}
      return {
        value: String(stat.value ?? statFallback.value).trim().slice(0, 16) || statFallback.value,
        unit: String(stat.unit ?? statFallback.unit).trim().slice(0, 8),
        label: String(stat.label ?? statFallback.label).trim().slice(0, 40) || statFallback.label,
      }
    }),
  }

  return { hero, panorama, scenes, infra }
}

function currentHome() {
  try {
    return normalizeHome(db().aspaceHome)
  } catch {
    return structuredClone(defaultAspaceHome)
  }
}

const helpTones = new Set(['blue', 'teal', 'amber', 'violet'])
const helpArts = new Set(['lines', 'chart', 'grid', 'book'])

const HELP_CATEGORY_ALIASES = {
  AI画报: '信息发布',
  电子相册: '信息发布',
  会议室预约系统: '会议管理',
  会议与空间: '智能底座',
  项目服务: '智能底座',
}

function helpCategoriesFromCatalog(catalog, help = {}) {
  const source = Array.isArray(catalog?.categories) ? catalog.categories : defaultAspaceCatalog.categories
  const mapped = source
    .map((item) => ({
      icon: String(item?.icon || 'folder').trim().slice(0, 40) || 'folder',
      name: String(item?.label || item?.name || '').trim().slice(0, 40),
    }))
    .filter((item) => item.name && item.name !== '全部文档')
  const extras = Array.isArray(help?.extraCategories) ? help.extraCategories : []
  const merged = [...mapped]
  const seen = new Set(mapped.map((item) => item.name))
  for (const item of extras) {
    const name = String(item?.name || item?.label || '').trim().slice(0, 40)
    if (!name || name === '全部文档' || seen.has(name)) continue
    seen.add(name)
    merged.push({
      icon: String(item?.icon || 'menu_book').trim().slice(0, 40) || 'menu_book',
      name,
    })
  }
  return [{ icon: 'description', name: '全部文档' }, ...merged]
}

function remapHelpDocCategory(category, categories) {
  const raw = String(category || '').trim() || '全部文档'
  const aliased = HELP_CATEGORY_ALIASES[raw] || raw
  const valid = new Set((categories || []).map((item) => item.name))
  if (valid.has(aliased)) return aliased
  if (valid.has(raw)) return raw
  return '全部文档'
}

function updatesFromHelpDocs(docs = [], limit = 5) {
  const max = Math.max(1, Math.min(20, Number(limit) || 5))
  return [...(Array.isArray(docs) ? docs : [])]
    .filter((item) => item?.title && item?.date)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .slice(0, max)
    .map((item) => ({
      date: String(item.date || '').trim().slice(0, 20),
      title: String(item.title || '').trim().slice(0, 80),
      desc: String(item.keywords || '').trim().slice(0, 200)
        || (item.featured ? '精选文档已更新' : `${item.category || '文档'} · 已发布`),
    }))
}

function alignHelpWithCatalog(help, catalog) {
  const categories = helpCategoriesFromCatalog(catalog, help)
  const docs = (Array.isArray(help.docs) ? help.docs : []).map((item) => ({
    ...item,
    category: remapHelpDocCategory(item.category, categories),
    group: String(item?.group || '').trim().slice(0, 40),
  }))
  const featuredDocs = docs
    .filter((item) => item.featured)
    .slice(0, 4)
    .map((item) => ({
      title: item.title,
      date: item.date,
      badge: item.badge || '推荐',
      tone: item.tone || 'blue',
      art: item.art || 'lines',
      fileUrl: item.fileUrl || '',
      id: item.id,
    }))
  return {
    ...help,
    categories,
    docs,
    featuredDocs: featuredDocs.length
      ? featuredDocs
      : structuredClone(defaultAspaceHelp.featuredDocs).map((item) => ({ ...item, fileUrl: '', id: '' })),
    updates: updatesFromHelpDocs(docs, 5),
  }
}

function normalizeHelp(raw = {}) {
  const fallback = defaultAspaceHelp
  const text = (input, def, max) => String(input ?? def ?? '').trim().slice(0, max) || def
  const source = raw && typeof raw === 'object' ? raw : {}

  const hotSource = Array.isArray(source.hotSearches) ? source.hotSearches : fallback.hotSearches
  const hotSearches = hotSource
    .map((item) => String(item ?? '').trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 12)
  if (!hotSearches.length) hotSearches.push(...fallback.hotSearches)

  const catSource = Array.isArray(source.categories) ? source.categories : fallback.categories
  let categories = catSource.slice(0, 20).map((item, index) => {
    const fb = fallback.categories[Math.min(index, fallback.categories.length - 1)]
    return {
      icon: text(item?.icon, fb.icon, 40),
      name: text(item?.name, fb.name, 40),
    }
  }).filter((item) => item.name)
  if (!categories.length) categories = structuredClone(fallback.categories)
  if (categories[0].name !== '全部文档') {
    categories = [{ icon: 'description', name: '全部文档' }, ...categories.filter((item) => item.name !== '全部文档')]
  }

  const cleanFileUrl = (url) => {
    const value = String(url || '').trim().slice(0, 500)
    if (!value) return ''
    if (/^(?:https?:\/\/|\/api\/public\/uploads\/files\/)/i.test(value)) return value
    return ''
  }

  const docsSource = Array.isArray(source.docs) ? source.docs : fallback.docs
  let docs = docsSource.slice(0, 120).map((item, index) => {
    const fb = fallback.docs[Math.min(index, fallback.docs.length - 1)] || fallback.docs[0]
    const featured = Boolean(item?.featured)
    return {
      id: text(item?.id, fb.id || `doc-${index + 1}`, 64),
      title: text(item?.title, fb.title, 80),
      category: text(item?.category, fb.category, 40),
      group: text(item?.group, '', 40),
      date: text(item?.date, fb.date, 20),
      featured,
      keywords: text(item?.keywords, fb.keywords || '', 120),
      badge: text(item?.badge, featured ? (fb.badge || '推荐') : (fb.badge || '推荐'), 20),
      tone: helpTones.has(item?.tone) ? item.tone : (fb.tone || 'blue'),
      art: helpArts.has(item?.art) ? item.art : (fb.art || 'lines'),
      fileUrl: cleanFileUrl(item?.fileUrl ?? fb.fileUrl ?? ''),
    }
  }).filter((item) => item.title)
  if (!docs.length) docs = structuredClone(fallback.docs)

  const extraSource = Array.isArray(source.extraCategories) ? source.extraCategories : []
  const extraCategories = extraSource.slice(0, 20).map((item) => ({
    icon: text(item?.icon, 'menu_book', 40),
    name: text(item?.name, '', 40),
  })).filter((item) => item.name && item.name !== '全部文档')

  const groupSource = Array.isArray(source.manualGroups) ? source.manualGroups : []
  const manualGroups = groupSource.slice(0, 20).map((item) => ({
    icon: text(item?.icon, 'folder', 40),
    name: text(item?.name, '', 40),
  })).filter((item) => item.name)

  const featuredDocs = docs
    .filter((item) => item.featured)
    .slice(0, 4)
    .map((item) => ({
      title: item.title,
      date: item.date,
      badge: item.badge || '推荐',
      tone: item.tone || 'blue',
      art: item.art || 'lines',
      fileUrl: item.fileUrl || '',
      id: item.id,
    }))
  if (!featuredDocs.length) {
    featuredDocs.push(...structuredClone(fallback.featuredDocs).map((item) => ({ ...item, fileUrl: '', id: '' })))
  }

  const updatesSource = Array.isArray(source.updates) ? source.updates : fallback.updates
  let updates = updatesSource.slice(0, 20).map((item, index) => {
    const fb = fallback.updates[Math.min(index, fallback.updates.length - 1)] || fallback.updates[0]
    return {
      date: text(item?.date, fb.date, 20),
      title: text(item?.title, fb.title, 80),
      desc: text(item?.desc, fb.desc, 200),
    }
  }).filter((item) => item.title)
  if (!updates.length) updates = structuredClone(fallback.updates)

  const supportSource = source.support && typeof source.support === 'object' ? source.support : {}
  const listSource = source.docsList && typeof source.docsList === 'object' ? source.docsList : {}
  const listFallback = fallback.docsList || {}
  const listMode = listSource.mode === 'manual' ? 'manual' : 'auto'
  const listSort = ['catalog', 'date-desc', 'date-asc'].includes(listSource.sort)
    ? listSource.sort
    : (listFallback.sort || 'catalog')
  const rawLimit = Number(listSource.limit ?? listFallback.limit ?? 0)
  const listLimit = Number.isFinite(rawLimit) ? Math.max(0, Math.min(80, Math.floor(rawLimit))) : 0
  const listHideFeatured = listSource.hideFeatured === undefined
    ? (listFallback.hideFeatured !== false)
    : Boolean(listSource.hideFeatured)
  const listManualIds = Array.isArray(listSource.manualIds)
    ? [...new Set(listSource.manualIds.map((id) => String(id || '').trim()).filter(Boolean))].slice(0, 40)
    : []

  return {
    title: text(source.title, fallback.title, 40),
    lead: text(source.lead, fallback.lead, 120),
    searchPlaceholder: text(source.searchPlaceholder, fallback.searchPlaceholder, 120),
    docsLead: text(source.docsLead, fallback.docsLead, 120),
    docsList: {
      mode: listMode,
      sort: listSort,
      limit: listLimit,
      hideFeatured: listHideFeatured,
      manualIds: listManualIds,
    },
    hotSearches,
    categories,
    extraCategories,
    manualGroups,
    featuredDocs,
    docs,
    updates,
    support: {
      title: text(supportSource.title, fallback.support.title, 80),
      subtitle: text(supportSource.subtitle, fallback.support.subtitle, 120),
    },
  }
}

function currentHelp() {
  try {
    return alignHelpWithCatalog(normalizeHelp(db().aspaceHelp), currentCatalog())
  } catch {
    return alignHelpWithCatalog(structuredClone(defaultAspaceHelp), defaultAspaceCatalog)
  }
}

publicAspaceRouter.get('/quick-actions', (_request, response) => {
  response.json({ actions: currentQuickActions() })
})

/** 安墨客智能体选人：读取后台已同步的钉钉组织成员（仅姓名/部门） */
publicAspaceRouter.get('/colleagues', (request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  const q = String(request.query.q || '').trim().toLowerCase()
  const people = (db().adminUsers || [])
    .filter((user) => user?.enabled && isDingtalkUser(user) && user.disabledReason !== 'left')
    .map((user) => ({
      id: String(user.dingtalkUserId || user.dingtalkUnionId || user.id || ''),
      name: String(user.name || '').trim(),
      department: Array.isArray(user.departments) ? (user.departments[0] || '') : '',
      email: String(user.email || '').trim().toLowerCase(),
    }))
    .filter((item) => item.id && item.name)
    .filter((item) => {
      if (!q) return true
      return item.name.toLowerCase().includes(q) || String(item.department).toLowerCase().includes(q)
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    .slice(0, 40)
  const syncedAt = db().dingtalkSync?.syncedAt || null
  response.json({ people, syncedAt, source: syncedAt ? 'dingtalk_sync' : 'empty' })
})

publicAspaceRouter.get('/catalog', (_request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  response.json({ catalog: currentCatalog() })
})

publicAspaceRouter.get('/home', (_request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  response.json({ home: currentHome() })
})

publicAspaceRouter.get('/help', (_request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  response.json({ help: currentHelp() })
})

publicAspaceRouter.get('/activities', (request, response) => {
  const id = visitorId(request, response)
  const activities = [...db().aspaceActivities]
    .reverse()
    .filter((item) => item.visitorId === id)
    .map(({ visitorId: _visitorId, ...activity }) => activity)
  response.setHeader('Cache-Control', 'no-store')
  response.json({ activities })
})

publicAspaceRouter.get('/activity/latest', (request, response) => {
  const id = visitorId(request, response)
  const activity = [...db().aspaceActivities]
    .reverse()
    .find((item) => item.visitorId === id) || null
  response.setHeader('Cache-Control', 'no-store')
  if (!activity) return response.json({ activity: null })
  const { visitorId: _visitorId, ...publicActivity } = activity
  response.json({ activity: publicActivity })
})

publicAspaceRouter.post('/activity', async (request, response) => {
  try {
    const id = visitorId(request, response)
    const activity = {
      id: randomUUID(),
      visitorId: id,
      ...cleanActivity(request.body),
      createdAt: new Date().toISOString(),
    }
    db().aspaceActivities.push(activity)
    if (db().aspaceActivities.length > 5000) db().aspaceActivities.splice(0, db().aspaceActivities.length - 5000)
    await save()
    const { visitorId: _visitorId, ...publicActivity } = activity
    response.status(201).json({ activity: publicActivity })
  } catch (error) {
    response.status(400).json({
      error: 'invalid_activity',
      message: error instanceof Error ? error.message : '操作记录无效',
    })
  }
})

adminAspaceRouter.put('/quick-actions', requireAuth('config:write'), async (request, response) => {
  try {
    const actions = normalizeQuickActions(request.body?.actions)
    db().aspaceQuickActions = actions
    await save()
    await addAudit(request.admin, 'aspace.quick_actions.update', 'aspace-one', {
      actions: actions.map(({ id, label, url }) => ({ id, label, url })),
    })
    response.json({ actions })
  } catch (error) {
    response.status(400).json({
      error: 'invalid_quick_actions',
      message: error instanceof Error ? error.message : '快捷入口配置无效',
    })
  }
})

adminAspaceRouter.get('/catalog', requireAuth(), (_request, response) => {
  response.json({ catalog: currentCatalog() })
})

adminAspaceRouter.put('/catalog', requireAuth('config:write'), async (request, response) => {
  try {
    const catalog = normalizeCatalog(request.body?.catalog)
    db().aspaceCatalog = catalog
    await save()
    await addAudit(request.admin, 'aspace.catalog.update', 'aspace-one', {
      categories: catalog.categories.map(({ id, label }) => ({ id, label })),
      apps: catalog.apps.map(({ id, category, name }) => ({ id, category, name })),
    })
    response.json({ catalog })
  } catch (error) {
    response.status(400).json({
      error: 'invalid_aspace_catalog',
      message: error instanceof Error ? error.message : '栏目配置无效',
    })
  }
})

adminAspaceRouter.get('/home', requireAuth(), (_request, response) => {
  response.json({ home: currentHome() })
})

adminAspaceRouter.put('/home', requireAuth('config:write'), async (request, response) => {
  try {
    const home = normalizeHome(request.body?.home)
    db().aspaceHome = home
    await save()
    await addAudit(request.admin, 'aspace.home.update', 'aspace-one', {
      heroTitle: home.hero.title,
      panoramaTitle: home.panorama.title,
      scenesTitle: home.scenes.title,
    })
    response.json({ home })
  } catch (error) {
    response.status(400).json({
      error: 'invalid_aspace_home',
      message: error instanceof Error ? error.message : '首页配置无效',
    })
  }
})

adminAspaceRouter.get('/help', requireAuth(), (_request, response) => {
  response.json({ help: currentHelp() })
})

adminAspaceRouter.put('/help', requireAuth('config:write'), async (request, response) => {
  try {
    const help = alignHelpWithCatalog(normalizeHelp(request.body?.help), currentCatalog())
    db().aspaceHelp = help
    await save()
    await addAudit(request.admin, 'aspace.help.update', 'aspace-one', {
      title: help.title,
      docs: help.docs.length,
      updates: help.updates.length,
    })
    response.json({ help })
  } catch (error) {
    response.status(400).json({
      error: 'invalid_aspace_help',
      message: error instanceof Error ? error.message : '知识库配置无效',
    })
  }
})
