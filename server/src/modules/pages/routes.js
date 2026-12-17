import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Router } from 'express'
import multer from 'multer'
import QRCode from 'qrcode'
import { config } from '../../config.js'
import { encodeImageAsWebp } from '../../lib/image-webp.js'
import { isOssConfigured, uploadPublicObject } from '../../lib/oss.js'
import { addAudit, db, save } from '../../lib/store.js'
import {
  createMediaAsset,
  deleteMediaAsset,
  listMediaAssets,
  renameMediaAsset,
} from './media-assets-service.js'
import { requireAuth } from '../admin/auth.js'
import { getHomePageConfig, validateHomeContent } from './home-service.js'
import { getAboutPageConfig, validateAboutContent } from './about-service.js'
import { getSiteSettingsPage, validateSiteSettings } from './site-settings-service.js'
import { SIMPLE_PAGE_KEYS, getSimplePageConfig, presentSimplePage, validateSimplePage } from './simple-page-service.js'
import { getNewsFeedConfig, validateNewsFeedContent } from './news-feed-service.js'
import { getProductLibraryConfig, presentProductLibrary, publicProductLibraryContent, validateProductLibraryContent } from './product-library-service.js'
import { getSolutionsLibraryConfig, presentSolutionsLibrary, publicSolutionsLibraryContent, validateSolutionsLibraryContent } from './solutions-library-service.js'
import { getAgentsLibraryConfig, presentAgentsLibrary, publicAgentsLibraryContent, validateAgentsLibraryContent } from './agents-library-service.js'
import {
  findPublicPhotoCheckinItem,
  getPhotoCheckinConfig,
  presentPhotoCheckin,
  publicPhotoCheckinContent,
  validatePhotoCheckinContent,
} from './photo-checkin-service.js'
import { assertExpectedUpdatedAt, conflictResponse } from './version-guard.js'
import { importArticleFromHtml, importArticleFromUrl } from './article-import-service.js'

export const publicPagesRouter = Router()
export const adminPagesRouter = Router()

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
})
const videoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 200 * 1024 * 1024, files: 1 },
})
const imageExtensions = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
])

const ALLOWED_IMAGE_FOLDERS = new Set([
  'news',
  'agents',
  'hardware',
  'solutions',
  'home',
  'about',
  'aspace',
  'products',
  'media',
  'photo-checkin',
])

function resolveImageFolder(value, fallback = 'media') {
  const folder = String(value || fallback)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
  return ALLOWED_IMAGE_FOLDERS.has(folder) ? folder : fallback
}

function sniffImageMime(buffer, mimeType) {
  const type = String(mimeType || '').split(';')[0].trim().toLowerCase()
  if (imageExtensions.has(type)) return type
  if (!buffer?.length) return ''
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'image/jpeg'
  if (buffer[0] === 0x89 && buffer[1] === 0x50) return 'image/png'
  if (buffer[0] === 0x47 && buffer[1] === 0x49) return 'image/gif'
  if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[8] === 0x57) return 'image/webp'
  return ''
}

async function saveImageBuffer(buffer, mimeType, admin, extra = {}) {
  const type = sniffImageMime(buffer, mimeType)
  const extension = imageExtensions.get(type)
  if (!buffer?.length || !extension) {
    const error = new Error('仅支持 JPG、PNG、WebP 或 GIF 图片')
    error.status = 400
    throw error
  }
  const encoded = await encodeImageAsWebp(buffer)
  const filename = `home-${Date.now()}-${randomUUID()}${encoded.extension}`
  let url = ''
  let storage = 'local'
  if (isOssConfigured()) {
    const folder = resolveImageFolder(extra.folder, 'media')
    const uploaded = await uploadPublicObject({
      buffer: encoded.buffer,
      contentType: encoded.mimeType,
      folder,
      filename,
    })
    url = uploaded.url
    storage = 'oss'
    extra = { ...extra, objectKey: uploaded.objectKey }
  } else {
    const imageDirectory = path.join(config.uploadDir, 'images')
    await mkdir(imageDirectory, { recursive: true })
    await writeFile(path.join(imageDirectory, filename), encoded.buffer)
    url = `/api/public/uploads/images/${filename}`
  }
  await addAudit(admin, 'home.media.upload', 'home', {
    filename,
    size: encoded.bytesOut,
    bytesIn: encoded.bytesIn,
    mimeType: encoded.mimeType,
    sourceMimeType: type,
    storage,
    ...extra,
  })
  return url
}

function sniffVideoMime(buffer, mimeType) {
  const type = String(mimeType || '').split(';')[0].trim().toLowerCase()
  if (['video/mp4', 'video/webm', 'video/quicktime'].includes(type)) return type
  if (!buffer?.length || buffer.length < 12) return ''
  const head = buffer.subarray(0, 12)
  if (head.subarray(4, 8).toString('ascii') === 'ftyp') return 'video/mp4'
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'video/webm'
  return ''
}

async function saveVideoBuffer(buffer, mimeType, admin) {
  const type = sniffVideoMime(buffer, mimeType)
  const extension = type === 'video/webm' ? '.webm' : type === 'video/quicktime' ? '.mov' : type === 'video/mp4' ? '.mp4' : ''
  if (!buffer?.length || !extension) {
    const error = new Error('仅支持 MP4、WebM 或 MOV 视频')
    error.status = 400
    throw error
  }
  const videoDirectory = path.join(config.uploadDir, 'videos')
  const filename = `news-${Date.now()}-${randomUUID()}${extension}`
  await mkdir(videoDirectory, { recursive: true })
  await writeFile(path.join(videoDirectory, filename), buffer)
  const url = `/api/public/uploads/videos/${filename}`
  await addAudit(admin, 'news.media.video', 'news-feed', {
    filename,
    size: buffer.length,
    mimeType: type,
  })
  return url
}

function sniffAudioMime(buffer, mimeType, originalName = '') {
  const type = String(mimeType || '').split(';')[0].trim().toLowerCase()
  if (['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/webm'].includes(type)) {
    return type === 'audio/mp3' ? 'audio/mpeg' : type
  }
  const name = String(originalName || '').toLowerCase()
  if (name.endsWith('.mp3')) return 'audio/mpeg'
  if (name.endsWith('.wav')) return 'audio/wav'
  if (name.endsWith('.m4a') || name.endsWith('.aac')) return 'audio/mp4'
  if (name.endsWith('.ogg')) return 'audio/ogg'
  if (name.endsWith('.webm')) return 'audio/webm'
  if (!buffer?.length || buffer.length < 12) return ''
  if (buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33) return 'audio/mpeg'
  if (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) return 'audio/mpeg'
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WAVE') return 'audio/wav'
  if (buffer.subarray(0, 4).toString('ascii') === 'OggS') return 'audio/ogg'
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') return 'audio/mp4'
  return ''
}

function audioExtension(type) {
  if (type === 'audio/mpeg') return '.mp3'
  if (type === 'audio/wav' || type === 'audio/x-wav') return '.wav'
  if (type === 'audio/mp4' || type === 'audio/aac') return '.m4a'
  if (type === 'audio/ogg') return '.ogg'
  if (type === 'audio/webm') return '.webm'
  return ''
}

async function saveAssetMediaBuffer(buffer, mimeType, originalName, admin) {
  const imageType = sniffImageMime(buffer, mimeType)
  const videoType = sniffVideoMime(buffer, mimeType)
  const audioType = sniffAudioMime(buffer, mimeType, originalName)
  let kind = ''
  let type = ''
  let extension = ''
  let uploadBuffer = buffer
  let uploadSize = buffer?.length || 0
  if (imageType && imageExtensions.has(imageType)) {
    kind = 'image'
    const encoded = await encodeImageAsWebp(buffer)
    type = encoded.mimeType
    extension = encoded.extension
    uploadBuffer = encoded.buffer
    uploadSize = encoded.bytesOut
  } else if (videoType) {
    kind = 'video'
    type = videoType
    extension = videoType === 'video/webm' ? '.webm' : videoType === 'video/quicktime' ? '.mov' : '.mp4'
  } else if (audioType) {
    kind = 'audio'
    type = audioType
    extension = audioExtension(audioType)
  }
  if (!buffer?.length || !kind || !extension) {
    const error = new Error('仅支持图片（JPG / PNG / WebP / GIF）、视频（MP4 / WebM / MOV）或音频（MP3 / WAV / M4A / OGG）')
    error.status = 400
    throw error
  }
  const filename = `asset-${Date.now()}-${randomUUID()}${extension}`
  let url = ''
  let storage = 'local'
  let objectKey = ''
  if (isOssConfigured()) {
    const uploaded = await uploadPublicObject({
      buffer: uploadBuffer,
      contentType: type,
      folder: 'assets',
      filename,
    })
    url = uploaded.url
    objectKey = uploaded.objectKey
    storage = 'oss'
  } else {
    const folder = kind === 'image' ? 'images' : kind === 'audio' ? 'audios' : 'videos'
    const directory = path.join(config.uploadDir, folder)
    await mkdir(directory, { recursive: true })
    await writeFile(path.join(directory, filename), uploadBuffer)
    url = `/api/public/uploads/${folder}/${filename}`
  }
  await addAudit(admin, 'media.asset.upload', 'media-assets', {
    filename,
    size: uploadSize,
    mimeType: type,
    kind,
    storage,
    objectKey: objectKey || undefined,
  })
  return { url, kind, mimeType: type, size: uploadSize, storage, objectKey }
}

const assetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 300 * 1024 * 1024, files: 1 },
})

const fileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
})
const fileExtensions = new Map([
  ['application/pdf', '.pdf'],
  ['application/msword', '.doc'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'],
])

function sniffDocument(buffer, mimeType, originalName = '') {
  const type = String(mimeType || '').split(';')[0].trim().toLowerCase()
  if (fileExtensions.has(type)) return type
  const name = String(originalName || '').toLowerCase()
  if (name.endsWith('.pdf') || (buffer?.[0] === 0x25 && buffer?.[1] === 0x50 && buffer?.[2] === 0x44 && buffer?.[3] === 0x46)) {
    return 'application/pdf'
  }
  if (name.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  if (name.endsWith('.doc')) return 'application/msword'
  return ''
}

async function saveDocumentBuffer(buffer, mimeType, originalName, admin) {
  const type = sniffDocument(buffer, mimeType, originalName)
  const extension = fileExtensions.get(type)
  if (!buffer?.length || !extension) {
    const error = new Error('仅支持 PDF 或 Word 文件')
    error.status = 400
    throw error
  }
  const fileDirectory = path.join(config.uploadDir, 'files')
  const filename = `join-${Date.now()}-${randomUUID()}${extension}`
  await mkdir(fileDirectory, { recursive: true })
  await writeFile(path.join(fileDirectory, filename), buffer)
  const url = `/api/public/uploads/files/${filename}`
  await addAudit(admin, 'about.media.file', 'about', {
    filename,
    size: buffer.length,
    mimeType: type,
  })
  return url
}

function assertPublicImageUrl(raw) {
  let text = String(raw || '').trim().replace(/&amp;/g, '&')
  if (text.startsWith('//')) text = `https:${text}`
  const parsed = new URL(text)
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('只支持 http(s) 图片地址')
  const host = parsed.hostname.toLowerCase()
  if (host === 'localhost' || host.endsWith('.localhost') || host === '0.0.0.0' || host === '::1') {
    throw new Error('不允许抓取内网图片')
  }
  if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host)) {
    throw new Error('不允许抓取内网图片')
  }
  return parsed.toString()
}

async function fetchRemoteImage(remoteUrl, referer) {
  const origin = new URL(remoteUrl).origin
  const remote = await fetch(remoteUrl, {
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
    headers: {
      Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Referer: referer || `${origin}/`,
    },
  })
  if (!remote.ok) throw new Error(`远程图片无法下载（${remote.status}）`)
  const mimeType = remote.headers.get('content-type') || ''
  const buffer = Buffer.from(await remote.arrayBuffer())
  if (buffer.length > 20 * 1024 * 1024) throw new Error('图片超过 20MB')
  if (buffer.length < 32) throw new Error('远程文件不是有效图片')
  if (!sniffImageMime(buffer, mimeType) && buffer.subarray(0, 15).toString('utf8').includes('<')) {
    throw new Error('远程地址返回的不是图片，可能被防盗链拦截')
  }
  return { buffer, mimeType }
}

publicPagesRouter.get('/home', (request, response) => {
  const page = getHomePageConfig()
  if (page.status !== 'published' || !page.publishedContent) {
    return response.status(404).json({ error: 'page_not_published' })
  }
  response.set('Cache-Control', 'no-cache')
  response.json({
    pageKey: page.pageKey,
    locale: page.locale,
    content: page.publishedContent,
    publishedAt: page.publishedAt,
  })
})

adminPagesRouter.get('/home', requireAuth(), (request, response) => {
  const page = getHomePageConfig()
  response.json({ page })
})

adminPagesRouter.put('/home/draft', requireAuth('config:write'), async (request, response) => {
  try {
    const page = getHomePageConfig()
    assertExpectedUpdatedAt(page, request.body?.expectedUpdatedAt)
    page.draftContent = validateHomeContent(request.body?.content)
    page.updatedAt = new Date().toISOString()
    await save()
    await addAudit(request.admin, 'home.content.update', 'home', { sections: Object.keys(page.draftContent) })
    response.json({ page })
  } catch (error) {
    if (error?.status === 409) return conflictResponse(response, error)
    const validation = /http\(s\)|链接|URL|Invalid URL/i.test(String(error?.message || ''))
    console.error('home.draft failed:', error)
    response.status(validation ? 400 : 500).json({
      error: validation ? 'invalid_home_content' : 'service_error',
      message: error.message || '保存失败，请稍后重试',
    })
  }
})

adminPagesRouter.post('/home/publish', requireAuth('config:write'), async (request, response) => {
  try {
    const page = getHomePageConfig()
    assertExpectedUpdatedAt(page, request.body?.expectedUpdatedAt)
    page.publishedContent = structuredClone(page.draftContent)
    page.status = 'published'
    page.publishedAt = new Date().toISOString()
    page.updatedAt = page.publishedAt
    await save()
    await addAudit(request.admin, 'home.content.publish', 'home', { publishedAt: page.publishedAt })
    response.json({ page })
  } catch (error) {
    if (error?.status === 409) return conflictResponse(response, error)
    console.error('home.publish failed:', error)
    response.status(500).json({ error: 'service_error', message: error.message || '发布失败，请稍后重试' })
  }
})

publicPagesRouter.get('/about', (request, response) => {
  const page = getAboutPageConfig()
  if (page.status !== 'published' || !page.publishedContent) {
    return response.status(404).json({ error: 'page_not_published' })
  }
  response.set('Cache-Control', 'no-cache')
  response.json({
    pageKey: page.pageKey,
    locale: page.locale,
    content: page.publishedContent,
    publishedAt: page.publishedAt,
  })
})

adminPagesRouter.get('/about', requireAuth(), (request, response) => {
  const page = getAboutPageConfig()
  response.json({ page })
})

adminPagesRouter.put('/about/draft', requireAuth('config:write'), async (request, response) => {
  try {
    const page = getAboutPageConfig()
    assertExpectedUpdatedAt(page, request.body?.expectedUpdatedAt)
    page.draftContent = validateAboutContent(request.body?.content)
    page.updatedAt = new Date().toISOString()
    await save()
    await addAudit(request.admin, 'about.content.update', 'about', { sections: Object.keys(page.draftContent) })
    response.json({ page })
  } catch (error) {
    if (error?.status === 409) return conflictResponse(response, error)
    response.status(400).json({ error: 'invalid_about_content', message: error.message })
  }
})

adminPagesRouter.post('/about/publish', requireAuth('config:write'), async (request, response) => {
  try {
    const page = getAboutPageConfig()
    assertExpectedUpdatedAt(page, request.body?.expectedUpdatedAt)
    page.publishedContent = structuredClone(page.draftContent)
    page.status = 'published'
    page.publishedAt = new Date().toISOString()
    page.updatedAt = page.publishedAt
    await save()
    await addAudit(request.admin, 'about.content.publish', 'about', { publishedAt: page.publishedAt })
    response.json({ page })
  } catch (error) {
    if (error?.status === 409) return conflictResponse(response, error)
    response.status(500).json({ error: 'service_error', message: error.message || '发布失败' })
  }
})

publicPagesRouter.get('/site', (request, response) => {
  const page = getSiteSettingsPage()
  response.set('Cache-Control', 'no-cache')
  response.json({
    pageKey: 'site',
    content: page.status === 'published' ? page.publishedContent : page.draftContent,
    publishedAt: page.publishedAt,
  })
})

adminPagesRouter.get('/site', requireAuth(), (request, response) => {
  response.json({ page: getSiteSettingsPage() })
})

adminPagesRouter.put('/site/draft', requireAuth('config:write'), async (request, response) => {
  try {
    const page = getSiteSettingsPage()
    assertExpectedUpdatedAt(page, request.body?.expectedUpdatedAt)
    page.draftContent = validateSiteSettings(request.body?.content)
    page.updatedAt = new Date().toISOString()
    await save()
    await addAudit(request.admin, 'site.settings.update', 'site', {})
    response.json({ page })
  } catch (error) {
    if (error?.status === 409) return conflictResponse(response, error)
    response.status(400).json({ error: 'invalid_site_settings', message: error.message })
  }
})

adminPagesRouter.post('/site/publish', requireAuth('config:write'), async (request, response) => {
  try {
    const page = getSiteSettingsPage()
    assertExpectedUpdatedAt(page, request.body?.expectedUpdatedAt)
    page.publishedContent = structuredClone(page.draftContent)
    page.status = 'published'
    page.publishedAt = new Date().toISOString()
    page.updatedAt = page.publishedAt
    await save()
    await addAudit(request.admin, 'site.settings.publish', 'site', { publishedAt: page.publishedAt })
    response.json({ page })
  } catch (error) {
    if (error?.status === 409) return conflictResponse(response, error)
    response.status(500).json({ error: 'service_error', message: error.message || '发布失败' })
  }
})

publicPagesRouter.get('/news-feed', (request, response) => {
  const page = getNewsFeedConfig()
  if (page.status !== 'published' || !page.publishedContent) {
    return response.status(404).json({ error: 'page_not_published' })
  }
  response.set('Cache-Control', 'no-cache')
  response.json({
    pageKey: page.pageKey,
    content: validateNewsFeedContent(page.publishedContent),
    publishedAt: page.publishedAt,
  })
})

adminPagesRouter.get('/news-feed', requireAuth(), (request, response) => {
  response.json({ page: getNewsFeedConfig() })
})

adminPagesRouter.put('/news-feed/draft', requireAuth('config:write'), async (request, response) => {
  try {
    const page = getNewsFeedConfig()
    page.draftContent = validateNewsFeedContent(request.body?.content)
    page.updatedAt = new Date().toISOString()
    await save()
    await addAudit(request.admin, 'news.feed.update', 'news-feed', { count: page.draftContent.items.length })
    response.json({ page })
  } catch (error) {
    response.status(400).json({ error: 'invalid_news_feed', message: error.message })
  }
})

adminPagesRouter.post('/news-feed/publish', requireAuth('config:write'), async (request, response) => {
  const page = getNewsFeedConfig()
  page.publishedContent = structuredClone(page.draftContent)
  page.status = 'published'
  page.publishedAt = new Date().toISOString()
  page.updatedAt = page.publishedAt
  await save()
  await addAudit(request.admin, 'news.feed.publish', 'news-feed', { publishedAt: page.publishedAt })
  response.json({ page })
})

publicPagesRouter.get('/product-library', (request, response) => {
  const page = getProductLibraryConfig()
  if (page.status !== 'published' || !page.publishedContent) {
    return response.status(404).json({ error: 'page_not_published' })
  }
  response.set('Cache-Control', 'no-cache')
  response.json({
    pageKey: page.pageKey,
    content: publicProductLibraryContent(page),
    publishedAt: page.publishedAt,
  })
})

adminPagesRouter.get('/product-library', requireAuth(), (request, response) => {
  response.json({ page: presentProductLibrary(getProductLibraryConfig()) })
})

adminPagesRouter.put('/product-library/draft', requireAuth('config:write'), async (request, response) => {
  try {
    const page = getProductLibraryConfig()
    page.draftContent = validateProductLibraryContent(request.body?.content)
    page.updatedAt = new Date().toISOString()
    await save()
    await addAudit(request.admin, 'product.library.update', 'product-library', { count: page.draftContent.items.length })
    response.json({ page: presentProductLibrary(page) })
  } catch (error) {
    response.status(400).json({ error: 'invalid_product_library', message: error.message })
  }
})

adminPagesRouter.post('/product-library/publish', requireAuth('config:write'), async (request, response) => {
  const page = getProductLibraryConfig()
  page.publishedContent = structuredClone(page.draftContent)
  page.status = 'published'
  page.publishedAt = new Date().toISOString()
  page.updatedAt = page.publishedAt
  await save()
  await addAudit(request.admin, 'product.library.publish', 'product-library', { publishedAt: page.publishedAt })
  response.json({ page: presentProductLibrary(page) })
})

function mountLibraryRoutes({
  publicPath,
  adminPath,
  getConfig,
  present,
  publicContent,
  validate,
  auditKey,
}) {
  publicPagesRouter.get(publicPath, (request, response) => {
    const page = getConfig()
    if (page.status !== 'published' || !page.publishedContent) {
      return response.status(404).json({ error: 'page_not_published' })
    }
    response.set('Cache-Control', 'no-cache')
    response.json({
      pageKey: page.pageKey,
      content: publicContent(page),
      publishedAt: page.publishedAt,
    })
  })
  adminPagesRouter.get(adminPath, requireAuth(), (request, response) => {
    response.json({ page: present(getConfig()) })
  })
  adminPagesRouter.put(`${adminPath}/draft`, requireAuth('config:write'), async (request, response) => {
    try {
      const page = getConfig()
      page.draftContent = validate(request.body?.content)
      page.updatedAt = new Date().toISOString()
      await save()
      await addAudit(request.admin, `${auditKey}.update`, auditKey, { count: page.draftContent.items.length })
      response.json({ page: present(page) })
    } catch (error) {
      response.status(400).json({ error: `invalid_${auditKey}`, message: error.message })
    }
  })
  adminPagesRouter.post(`${adminPath}/publish`, requireAuth('config:write'), async (request, response) => {
    const page = getConfig()
    page.publishedContent = structuredClone(page.draftContent)
    page.status = 'published'
    page.publishedAt = new Date().toISOString()
    page.updatedAt = page.publishedAt
    await save()
    await addAudit(request.admin, `${auditKey}.publish`, auditKey, { publishedAt: page.publishedAt })
    response.json({ page: present(page) })
  })
}

mountLibraryRoutes({
  publicPath: '/solutions-library',
  adminPath: '/solutions-library',
  getConfig: getSolutionsLibraryConfig,
  present: presentSolutionsLibrary,
  publicContent: publicSolutionsLibraryContent,
  validate: validateSolutionsLibraryContent,
  auditKey: 'solutions.library',
})

mountLibraryRoutes({
  publicPath: '/agents-library',
  adminPath: '/agents-library',
  getConfig: getAgentsLibraryConfig,
  present: presentAgentsLibrary,
  publicContent: publicAgentsLibraryContent,
  validate: validateAgentsLibraryContent,
  auditKey: 'agents.library',
})

mountLibraryRoutes({
  publicPath: '/photo-checkin',
  adminPath: '/photo-checkin',
  getConfig: getPhotoCheckinConfig,
  present: presentPhotoCheckin,
  publicContent: publicPhotoCheckinContent,
  validate: validatePhotoCheckinContent,
  auditKey: 'photo.checkin',
})

publicPagesRouter.get('/photo-checkin/item', (request, response) => {
  const item = findPublicPhotoCheckinItem(request.query.id)
  if (!item) return response.status(404).json({ error: 'photo_not_found' })
  response.set('Cache-Control', 'no-cache')
  response.json({ item })
})

publicPagesRouter.get('/photo-checkin/qr', async (request, response, next) => {
  try {
    const item = findPublicPhotoCheckinItem(request.query.id)
    if (!item) return response.status(404).end()
    const target = `${config.publicBaseUrl}/photo-checkin/?id=${encodeURIComponent(item.id)}`
    const svg = await QRCode.toString(target, {
      type: 'svg',
      margin: 1,
      color: { dark: '#102247', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
    response.type('image/svg+xml').set('Cache-Control', 'public, max-age=300').send(svg)
  } catch (error) {
    next(error)
  }
})

/** 同源代理下载，规避 OSS CORS，让「下载」按钮可直接落盘 */
publicPagesRouter.get('/photo-checkin/download', async (request, response, next) => {
  try {
    const item = findPublicPhotoCheckinItem(request.query.id)
    if (!item?.imageUrl) return response.status(404).json({ error: 'photo_not_found' })

    let remote
    try {
      remote = new URL(item.imageUrl)
    } catch {
      return response.status(400).json({ error: 'invalid_image_url' })
    }
    if (!['http:', 'https:'].includes(remote.protocol)) {
      return response.status(400).json({ error: 'invalid_image_url' })
    }

    const upstream = await fetch(remote.toString(), {
      headers: { Accept: 'image/*,*/*' },
      redirect: 'follow',
    })
    if (!upstream.ok) {
      return response.status(502).json({ error: 'image_fetch_failed', status: upstream.status })
    }

    const contentType = String(upstream.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim()
    const pathName = remote.pathname || ''
    const extFromPath = pathName.match(/\.(jpe?g|png|webp|gif|bmp)$/i)?.[1]?.toLowerCase()
    const extFromType = contentType.includes('jpeg') || contentType.includes('jpg')
      ? 'jpg'
      : contentType.includes('png')
        ? 'png'
        : contentType.includes('webp')
          ? 'webp'
          : contentType.includes('gif')
            ? 'gif'
            : extFromPath || 'jpg'
    const rawName = String(item.title || item.id || 'photo')
      .replace(/[\\/:*?"<>|]+/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40) || 'photo'
    const asciiName = `${rawName.replace(/[^\x20-\x7E]/g, '_') || 'photo'}.${extFromType}`
    const utfName = encodeURIComponent(`${rawName}.${extFromType}`)

    const buffer = Buffer.from(await upstream.arrayBuffer())
    // octet-stream 降低手机浏览器把附件当「图片预览」全屏打开的概率；前端下载仍按图片 MIME 构造 File
    response.set({
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(buffer.length),
      'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${utfName}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=120',
    })
    response.send(buffer)
  } catch (error) {
    next(error)
  }
})

publicPagesRouter.get('/simple/:key', (request, response) => {
  const page = getSimplePageConfig(request.params.key)
  if (!page || page.status !== 'published' || !page.publishedContent) {
    return response.status(404).json({ error: 'page_not_published' })
  }
  response.set('Cache-Control', 'no-cache')
  response.json({
    pageKey: page.pageKey,
    content: presentSimplePage(request.params.key, page).publishedContent,
    publishedAt: page.publishedAt,
  })
})

adminPagesRouter.get('/simple/:key', requireAuth(), (request, response) => {
  if (!SIMPLE_PAGE_KEYS.includes(request.params.key)) return response.status(404).json({ error: 'unknown_page' })
  response.json({ page: presentSimplePage(request.params.key, getSimplePageConfig(request.params.key)) })
})

adminPagesRouter.put('/simple/:key/draft', requireAuth('config:write'), async (request, response) => {
  try {
    const page = getSimplePageConfig(request.params.key)
    if (!page) return response.status(404).json({ error: 'unknown_page' })
    assertExpectedUpdatedAt(page, request.body?.expectedUpdatedAt)
    page.draftContent = validateSimplePage(request.params.key, request.body?.content)
    page.updatedAt = new Date().toISOString()
    await save()
    await addAudit(request.admin, 'simple.page.update', request.params.key, {})
    response.json({ page })
  } catch (error) {
    if (error?.status === 409) return conflictResponse(response, error)
    response.status(400).json({ error: 'invalid_page_content', message: error.message })
  }
})

adminPagesRouter.post('/simple/:key/publish', requireAuth('config:write'), async (request, response) => {
  try {
    const page = getSimplePageConfig(request.params.key)
    if (!page) return response.status(404).json({ error: 'unknown_page' })
    assertExpectedUpdatedAt(page, request.body?.expectedUpdatedAt)
    page.publishedContent = structuredClone(page.draftContent)
    page.status = 'published'
    page.publishedAt = new Date().toISOString()
    page.updatedAt = page.publishedAt
    await save()
    await addAudit(request.admin, 'simple.page.publish', request.params.key, { publishedAt: page.publishedAt })
    response.json({ page })
  } catch (error) {
    if (error?.status === 409) return conflictResponse(response, error)
    response.status(500).json({ error: 'service_error', message: error.message || '发布失败' })
  }
})

adminPagesRouter.post(
  '/media/image',
  requireAuth('config:write'),
  imageUpload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'file', maxCount: 1 },
  ]),
  async (request, response) => {
    try {
      // 兼容历史客户端把文件字段写成 file
      const file = request.files?.image?.[0] || request.files?.file?.[0] || request.file
      const folder = resolveImageFolder(request.body?.folder || request.query?.folder, 'media')
      const url = await saveImageBuffer(file?.buffer, file?.mimetype, request.admin, { folder })
      response.status(201).json({ url, folder, storage: isOssConfigured() ? 'oss' : 'local' })
    } catch (error) {
      response.status(error.status || 400).json({ error: 'invalid_image', message: error.message })
    }
  },
)

adminPagesRouter.post('/media/video', requireAuth('config:write'), videoUpload.single('video'), async (request, response) => {
  try {
    const url = await saveVideoBuffer(request.file?.buffer, request.file?.mimetype, request.admin)
    response.status(201).json({ url })
  } catch (error) {
    response.status(error.status || 400).json({ error: 'invalid_video', message: error.message })
  }
})

adminPagesRouter.get('/media-assets', requireAuth('config:write'), (_request, response) => {
  response.json({ items: listMediaAssets(db()) })
})

adminPagesRouter.post('/media-assets', requireAuth('config:write'), assetUpload.single('file'), async (request, response) => {
  try {
    const file = request.file
    if (!file?.buffer?.length) {
      return response.status(400).json({ error: 'invalid_file', message: '请选择要上传的文件' })
    }
    const uploaded = await saveAssetMediaBuffer(file.buffer, file.mimetype, file.originalname, request.admin)
    const baseName = String(file.originalname || '')
      .replace(/\.[^.]+$/, '')
      .trim()
      .slice(0, 120)
    const fallbackName = uploaded.kind === 'image' ? '图片素材' : uploaded.kind === 'audio' ? '音频素材' : '视频素材'
    const item = createMediaAsset(db(), {
      ...uploaded,
      name: String(request.body?.name || baseName || fallbackName).slice(0, 160),
      createdBy: request.admin?.name || request.admin?.email || '',
    })
    await save()
    response.status(201).json({ item })
  } catch (error) {
    response.status(error.status || 400).json({ error: 'invalid_asset', message: error.message || '上传失败' })
  }
})

adminPagesRouter.patch('/media-assets/:id', requireAuth('config:write'), async (request, response) => {
  try {
    const item = renameMediaAsset(db(), request.params.id, request.body?.name)
    await save()
    await addAudit(request.admin, 'media.asset.rename', item.id, { name: item.name })
    response.json({ item })
  } catch (error) {
    response.status(error.status || 400).json({ error: 'invalid_asset', message: error.message || '重命名失败' })
  }
})

adminPagesRouter.delete('/media-assets/:id', requireAuth('config:write'), async (request, response) => {
  try {
    const item = deleteMediaAsset(db(), request.params.id)
    await save()
    await addAudit(request.admin, 'media.asset.delete', item.id, { name: item.name, url: item.url })
    response.json({ ok: true, item })
  } catch (error) {
    response.status(error.status || 400).json({ error: 'invalid_asset', message: error.message || '删除失败' })
  }
})

adminPagesRouter.post('/media/file', requireAuth('config:write'), fileUpload.single('file'), async (request, response) => {
  try {
    const url = await saveDocumentBuffer(request.file?.buffer, request.file?.mimetype, request.file?.originalname, request.admin)
    response.status(201).json({ url })
  } catch (error) {
    response.status(error.status || 400).json({ error: 'invalid_file', message: error.message })
  }
})

adminPagesRouter.post('/media/image-from-url', requireAuth('config:write'), async (request, response) => {
  try {
    const remoteUrl = assertPublicImageUrl(request.body?.url)
    const { buffer, mimeType } = await fetchRemoteImage(remoteUrl, request.body?.referer)
    const folder = resolveImageFolder(request.body?.folder, 'media')
    const url = await saveImageBuffer(buffer, mimeType, request.admin, { source: remoteUrl, folder })
    response.status(201).json({ url, folder, storage: isOssConfigured() ? 'oss' : 'local' })
  } catch (error) {
    response.status(400).json({ error: 'invalid_remote_image', message: error.message || '远程图片导入失败' })
  }
})

adminPagesRouter.post('/news/import-url', requireAuth('config:write'), async (request, response) => {
  try {
    const result = await importArticleFromUrl(request.body?.url, {
      fetchRemoteImage,
      saveImageBuffer: (buffer, mimeType, extra = {}) =>
        saveImageBuffer(buffer, mimeType, request.admin, { folder: 'news', ...extra }),
    })
    await addAudit(request.admin, 'news.import.url', 'news-feed', {
      sourceUrl: result.sourceUrl,
      imageCount: result.imageCount,
      title: result.title?.slice(0, 80),
    })
    response.json(result)
  } catch (error) {
    console.error('news.import-url failed:', error)
    response.status(error.status || 400).json({
      error: error.code || 'import_failed',
      message: error.message || '链接解析失败',
    })
  }
})

adminPagesRouter.post('/news/import-html', requireAuth('config:write'), async (request, response) => {
  try {
    const result = await importArticleFromHtml(request.body?.html, request.body?.sourceUrl || '', {
      fetchRemoteImage,
      saveImageBuffer: (buffer, mimeType, extra = {}) =>
        saveImageBuffer(buffer, mimeType, request.admin, { folder: 'news', ...extra }),
    })
    await addAudit(request.admin, 'news.import.html', 'news-feed', {
      sourceUrl: result.sourceUrl,
      imageCount: result.imageCount,
      title: result.title?.slice(0, 80),
    })
    response.json(result)
  } catch (error) {
    console.error('news.import-html failed:', error)
    response.status(error.status || 400).json({
      error: error.code || 'import_failed',
      message: error.message || '剪贴板内容解析失败',
    })
  }
})
