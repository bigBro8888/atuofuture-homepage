/**
 * 为车道引导变色指示灯追加两张应用场景图。
 * 用法：node scripts/patch-abcl-24-extra-images.mjs [/tmp/abcl-24-extra] [store.json]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../server/src/config.js'
import { isOssConfigured, uploadPublicObject } from '../server/src/lib/oss.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const imageRoot = path.resolve(process.argv[2] || '/tmp/abcl-24-extra')
const storePath = path.resolve(process.argv[3] || config.dataFile)
const PRODUCT_ID = 'guide-color-light'

async function uploadJpg(filePath, filename) {
  const buffer = fs.readFileSync(filePath)
  if (isOssConfigured()) {
    const uploaded = await uploadPublicObject({
      buffer,
      contentType: 'image/jpeg',
      folder: 'hardware/abcl-24',
      filename,
    })
    return uploaded.url
  }
  const dir = path.join(config.uploadDir, 'images')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, filename), buffer)
  return `/api/public/uploads/images/${filename}`
}

function upsertAlbum(items = [], next) {
  const list = Array.isArray(items) ? [...items] : []
  const exists = list.some((item) => item?.url === next.url)
  if (!exists) list.unshift(next)
  return list.slice(0, 12)
}

function upsertGallery(items = [], next) {
  const list = Array.isArray(items) ? [...items] : []
  const exists = list.some((item) => item?.url === next.url)
  if (!exists) {
    // 保留主图在首位，新场景图插在后面
    if (list.length) list.splice(1, 0, next)
    else list.push(next)
  }
  return list.slice(0, 5)
}

function patchItem(item, urls) {
  const story = { ...(item.story || {}) }
  const showcase = { ...(story.showcase || {}) }
  const album = { ...(story.album || {}) }
  const detailImages = { ...(story.detailImages || {}) }
  const cases = { ...(story.cases || {}) }
  const scenarios = { ...(story.scenarios || {}) }

  const tunnel = { url: urls.tunnel, caption: '隧道坡道引导' }
  const garage = { url: urls.garage, caption: '车库车道引导' }

  showcase.gallery = upsertGallery(showcase.gallery, tunnel)
  showcase.gallery = upsertGallery(showcase.gallery, garage)
  album.items = upsertAlbum(album.items, garage)
  album.items = upsertAlbum(album.items, tunnel)
  detailImages.items = upsertAlbum(detailImages.items || [], garage)
  detailImages.items = upsertAlbum(detailImages.items || [], tunnel)

  const caseItems = Array.isArray(cases.items) ? [...cases.items] : []
  if (!caseItems.some((c) => c?.image === urls.tunnel)) {
    caseItems.unshift({
      title: '坡道隧道引导',
      desc: '沿隧道坡道布置变色指示灯，按平台指令显示引导灯色。',
      image: urls.tunnel,
    })
  }
  if (!caseItems.some((c) => c?.image === urls.garage)) {
    caseItems.splice(1, 0, {
      title: '车库弯道引导',
      desc: '弯道上方点亮引导灯色，帮助驾驶员沿路径驶入指定区域。',
      image: urls.garage,
    })
  }
  cases.items = caseItems.slice(0, 3)

  const sceneItems = Array.isArray(scenarios.items) ? [...scenarios.items] : []
  if (sceneItems[0] && !String(sceneItems[0].sceneImage || '').includes('scene-garage')) {
    sceneItems[0] = { ...sceneItems[0], sceneImage: urls.garage }
  }
  if (sceneItems[1]) {
    sceneItems[1] = { ...sceneItems[1], sceneImage: urls.tunnel }
  }
  scenarios.items = sceneItems

  // 列表封面与案例图优先用新场景图之一
  const coverImage = item.coverImage || urls.garage

  story.showcase = showcase
  story.album = album
  story.detailImages = detailImages
  story.cases = cases
  story.scenarios = scenarios

  return {
    ...item,
    coverImage,
    story,
  }
}

async function main() {
  const tunnelPath = path.join(imageRoot, 'abcl-24-scene-tunnel-blue.jpg')
  const garagePath = path.join(imageRoot, 'abcl-24-scene-garage-green.jpg')
  if (!fs.existsSync(tunnelPath) || !fs.existsSync(garagePath)) {
    console.error('missing images in', imageRoot)
    process.exit(1)
  }

  process.stdout.write('upload tunnel ... ')
  const tunnel = await uploadJpg(tunnelPath, 'abcl-24-scene-tunnel-blue.jpg')
  console.log(tunnel)
  process.stdout.write('upload garage ... ')
  const garage = await uploadJpg(garagePath, 'abcl-24-scene-garage-green.jpg')
  console.log(garage)

  const store = JSON.parse(fs.readFileSync(storePath, 'utf8'))
  const page = (store.pageConfigs || []).find(
    (item) => item.pageKey === 'product-library' && item.locale === 'zh-CN',
  )
  if (!page) {
    console.error('product-library missing')
    process.exit(1)
  }

  const urls = { tunnel, garage }
  let changed = 0
  for (const key of ['publishedContent', 'draftContent']) {
    const content = page[key]
    if (!content?.items) continue
    content.items = content.items.map((item) => {
      if (item?.id !== PRODUCT_ID && item?.slug !== PRODUCT_ID) return item
      changed += 1
      return patchItem(item, urls)
    })
  }
  page.updatedAt = new Date().toISOString()
  fs.writeFileSync(storePath, `${JSON.stringify(store, null, 2)}\n`, 'utf8')
  console.log('patched', { changed, tunnel, garage })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
