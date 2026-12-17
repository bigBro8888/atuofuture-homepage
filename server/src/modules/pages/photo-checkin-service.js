import { randomUUID } from 'node:crypto'
import { db } from '../../lib/store.js'

export const PHOTO_CHECKIN_PAGE_KEY = 'photo-checkin'

function cleanText(value, fallback = '', max = 200) {
  return String(value ?? fallback ?? '').trim().slice(0, max)
}

function cleanUrl(value, fallback = '') {
  const url = String(value ?? fallback ?? '').trim()
  if (!url) return fallback || ''
  if (url.startsWith('/') && !url.startsWith('//')) return url.slice(0, 1000)
  try {
    const parsed = new URL(url)
    if (!['http:', 'https:'].includes(parsed.protocol)) return fallback || ''
    return parsed.toString().slice(0, 2000)
  } catch {
    return fallback || ''
  }
}

function cleanId(value, fallback = '') {
  const raw = String(value || fallback || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return (raw || fallback || `p-${randomUUID().slice(0, 8)}`).slice(0, 40)
}

function defaultPhotoCheckinContent() {
  return { items: [] }
}

function validateItem(value = {}, fallback = {}) {
  const id = cleanId(value.id, fallback.id || `p-${randomUUID().slice(0, 8)}`)
  return {
    id,
    title: cleanText(value.title, fallback.title || '打卡照片', 80),
    imageUrl: cleanUrl(value.imageUrl || value.image || value.url, fallback.imageUrl || ''),
    published: value.published === undefined ? fallback.published !== false : Boolean(value.published),
  }
}

export function validatePhotoCheckinContent(value = {}) {
  const fallback = defaultPhotoCheckinContent()
  const source = Array.isArray(value.items) ? value.items : fallback.items
  const used = new Set()
  const items = source.slice(0, 200).map((item, index) => {
    const next = validateItem(item, {})
    let id = next.id
    if (used.has(id)) id = `${id}-${index + 1}`.slice(0, 40)
    used.add(id)
    return next.id === id ? next : { ...next, id }
  })
  return { items }
}

export function presentPhotoCheckin(page) {
  if (!page) return page
  return {
    ...page,
    draftContent: validatePhotoCheckinContent(page.draftContent || {}),
    publishedContent: validatePhotoCheckinContent(page.publishedContent || page.draftContent || {}),
  }
}

export function getPhotoCheckinConfig() {
  let page = db().pageConfigs.find((item) => item.pageKey === PHOTO_CHECKIN_PAGE_KEY && item.locale === 'zh-CN')
  if (!page) {
    const now = new Date().toISOString()
    const content = validatePhotoCheckinContent(defaultPhotoCheckinContent())
    page = {
      id: randomUUID(),
      pageKey: PHOTO_CHECKIN_PAGE_KEY,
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

export function publicPhotoCheckinContent(page) {
  const content = validatePhotoCheckinContent(page?.publishedContent || {})
  return {
    items: content.items.filter((item) => item.published !== false && item.imageUrl),
  }
}

export function findPublicPhotoCheckinItem(id) {
  const page = getPhotoCheckinConfig()
  if (page.status !== 'published' || !page.publishedContent) return null
  const key = cleanId(id, '')
  if (!key) return null
  return publicPhotoCheckinContent(page).items.find((item) => item.id === key) || null
}
