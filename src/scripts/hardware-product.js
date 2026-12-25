import { applyHardwareSimpleCms, applyProductLibraryCms, getLine, getProductBySlug, getProductLibraryItem } from '../data/hardware-catalog.js'
import { buildProductStory } from '../data/hardware-product-details.js'
import { bindProductStoryTabs, renderProductStory } from '../lib/product-story-render.js'
import { loadProductLibraryContent, loadSimplePageContent } from '../services/site-settings-api.js'

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function resolveSlug() {
  const params = new URLSearchParams(window.location.search)
  const fromQuery = params.get('id') || params.get('slug')
  if (fromQuery) return fromQuery
  const parts = window.location.pathname.split('/').filter(Boolean)
  if (parts[0] === 'hardware' && parts.length >= 3 && parts[1] !== 'product') {
    return parts[parts.length - 1]
  }
  return null
}

function renderNotFound(raw) {
  return `
    <section class="hpi">
      <div class="hwc-shell hpi-pad">
        <p class="hpi-crumb"><a href="/hardware/">智能硬件</a> / 未找到</p>
        <h1>未找到该产品</h1>
        <p>参数「${esc(raw || '')}」无效或未发布。</p>
        <p><a class="hwc-btn hwc-btn--cyan" href="/hardware/">返回产品中心</a></p>
      </div>
    </section>`
}

function productFromLibrary(item) {
  if (!item) return null
  const catalog = getProductBySlug(item.slug) || getProductBySlug(item.id)
  return {
    id: item.id,
    slug: item.slug,
    name: item.name || catalog?.name || '未命名产品',
    productLine: item.hardwareLine || catalog?.productLine || 'space',
    coverImage: item.coverImage || catalog?.coverImage || '',
    shortDescription: item.shortDescription || catalog?.shortDescription || '',
    gallery: catalog?.gallery || [],
    capabilities: catalog?.capabilities || [],
    interfaces: catalog?.interfaces || [],
    scenarios: catalog?.scenarios || [],
  }
}

export async function initHardwareProductPage() {
  const root = document.getElementById('hardware-product-root')
  if (!root) return
  const slug = resolveSlug()
  const [simple, library] = await Promise.all([loadSimplePageContent('hardware'), loadProductLibraryContent()])
  applyHardwareSimpleCms(simple)
  applyProductLibraryCms(library)

  const libItem = getProductLibraryItem(slug)
  const product = libItem ? productFromLibrary(libItem) : getProductBySlug(slug)
  if (!product) {
    document.title = '产品未找到 | 安托未来'
    root.innerHTML = renderNotFound(slug)
    return
  }
  document.title = `${product.name} | 智能硬件产品介绍 | 安托未来`
  const fallback = buildProductStory(product)
  const libStory = libItem?.story || {}
  const story = {
    ...fallback,
    ...libStory,
    showcase: (() => {
      const lib = libStory.showcase || {}
      const base = fallback.showcase || {}
      const libGallery = Array.isArray(lib.gallery)
        ? lib.gallery
            .map((item) =>
              typeof item === 'string'
                ? { url: item.trim(), caption: '' }
                : { url: String(item?.url || '').trim(), caption: String(item?.caption || '').trim() }
            )
            .filter((item) => item.url)
        : []
      const hasLib =
        lib.image ||
        libGallery.length ||
        lib.points?.some((p) => p?.title) ||
        lib.title ||
        lib.subtitle
      if (!hasLib) return base
      const baseGallery = Array.isArray(base.gallery)
        ? base.gallery
            .map((item) =>
              typeof item === 'string'
                ? { url: item.trim(), caption: '' }
                : { url: String(item?.url || '').trim(), caption: String(item?.caption || '').trim() }
            )
            .filter((item) => item.url)
        : []
      // CMS 若只配了 1 张，用默认图补齐，保证前台可左右切换
      const gallery = []
      const seen = new Set()
      for (const item of [...libGallery, ...baseGallery]) {
        if (!item.url || seen.has(item.url)) continue
        seen.add(item.url)
        gallery.push(item)
        if (gallery.length >= 5) break
      }
      return {
        ...base,
        ...lib,
        mediaType: 'image',
        gallery,
        points: lib.points?.some((p) => p?.title) ? lib.points : base.points,
        image: lib.image || gallery[0]?.url || base.image || '',
      }
    })(),
    capabilities:
      libStory.capabilities?.items?.some((item) => item?.title)
        ? { ...fallback.capabilities, ...libStory.capabilities }
        : fallback.capabilities,
    scenarios: libStory.scenarios?.items?.length ? libStory.scenarios : fallback.scenarios,
    value: {
      ...fallback.value,
      ...(libStory.value || {}),
      title: libStory.value?.title || fallback.value?.title,
      subtitle: libStory.value?.subtitle || fallback.value?.subtitle,
      diagramImage: libStory.value?.diagramImage || libStory.value?.deviceImage || fallback.value?.diagramImage,
    },
    specs:
      libStory.specs?.groups?.length || libStory.specs?.rows?.length
        ? libStory.specs
        : fallback.specs,
    album: libStory.album?.items?.length ? libStory.album : fallback.album,
    videos: libStory.videos || fallback.videos,
    detailImages: libStory.detailImages || fallback.detailImages,
  }
  const line = getLine(product.productLine)
  root.innerHTML = renderProductStory(product, story, line, { editable: false, activeTab: 'photos' })
  bindProductStoryTabs(root)
}
