let ctx = {
  api: null,
  toast: () => {},
  escapeHtml: (value) => String(value ?? ''),
  dateTime: () => '--',
}

let items = []
let uploading = false

function esc(value) {
  return ctx.escapeHtml(value)
}

/** 分享短链固定用正式域名，避免后台走 IP 入口时复制/展示成数字链接 */
const SITE_ORIGIN = 'https://www.atuofuture.com'

function absoluteUrl(url) {
  const text = String(url || '').trim()
  if (!text) return ''
  if (/^https?:\/\//i.test(text)) return text
  if (text.startsWith('//')) return `${window.location.protocol}${text}`
  return `${SITE_ORIGIN}${text.startsWith('/') ? text : `/${text}`}`
}

function sharePath(id) {
  return `/photo-checkin/?id=${encodeURIComponent(id)}`
}

function shareUrl(id) {
  return `${SITE_ORIGIN}${sharePath(id)}`
}

function qrUrl(id) {
  return `/api/public/pages/photo-checkin/qr?id=${encodeURIComponent(id)}`
}

function renderList() {
  const host = document.querySelector('[data-photo-checkin-list]')
  const empty = document.querySelector('[data-photo-checkin-empty]')
  if (!host) return
  if (!items.length) {
    host.innerHTML = ''
    if (empty) empty.hidden = false
    return
  }
  if (empty) empty.hidden = true
  host.innerHTML = items
    .map((item) => {
      const link = shareUrl(item.id)
      const thumb = absoluteUrl(item.imageUrl)
      return `<div class="admin-item-row admin-asset-row admin-photo-checkin-row" data-photo-id="${esc(item.id)}">
      <div class="admin-photo-checkin-row__thumb" aria-hidden="true">
        ${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy" />` : '<span>无图</span>'}
      </div>
      <div class="admin-asset-row__main">
        <strong>${esc(item.title || '打卡照片')}</strong>
        <small>ID ${esc(item.id)} · ${item.published === false ? '未发布' : '已发布'}</small>
        <code class="admin-asset-row__url" title="${esc(link)}">${esc(link)}</code>
      </div>
      <div class="admin-item-row__actions">
        <button type="button" data-photo-copy="${esc(item.id)}">复制链接</button>
        <button type="button" data-photo-qr="${esc(item.id)}">二维码</button>
        <button type="button" data-photo-edit="${esc(item.id)}">编辑</button>
        <button type="button" data-photo-delete="${esc(item.id)}">删除</button>
      </div>
    </div>`
    })
    .join('')
}

async function persist(nextItems, message = '已保存并发布') {
  const content = { items: nextItems }
  await ctx.api('/pages/photo-checkin/draft', {
    method: 'PUT',
    body: JSON.stringify({ content }),
  })
  const published = await ctx.api('/pages/photo-checkin/publish', { method: 'POST', body: '{}' })
  items = Array.isArray(published?.page?.publishedContent?.items)
    ? published.page.publishedContent.items
    : Array.isArray(published?.page?.draftContent?.items)
      ? published.page.draftContent.items
      : nextItems
  renderList()
  const status = document.querySelector('[data-photo-checkin-status]')
  if (status) status.textContent = `共 ${items.length} 条`
  ctx.toast(message)
}

export async function loadPhotoCheckin() {
  const status = document.querySelector('[data-photo-checkin-status]')
  if (status) status.textContent = '加载中…'
  try {
    const payload = await ctx.api('/pages/photo-checkin')
    items = Array.isArray(payload?.page?.draftContent?.items) ? payload.page.draftContent.items : []
    renderList()
    if (status) status.textContent = `共 ${items.length} 条`
  } catch (error) {
    if (status) status.textContent = '加载失败'
    ctx.toast(error.message || '列表加载失败', true)
  }
}

async function copyShareLink(id) {
  const link = shareUrl(id)
  try {
    await navigator.clipboard.writeText(link)
    ctx.toast('分享链接已复制')
  } catch {
    window.prompt('复制下面的链接', link)
  }
}

function showQr(id) {
  const modal = document.querySelector('[data-photo-checkin-qr-modal]')
  const img = document.querySelector('[data-photo-checkin-qr-img]')
  const linkEl = document.querySelector('[data-photo-checkin-qr-link]')
  if (!modal || !img) return
  const link = shareUrl(id)
  img.src = qrUrl(id)
  img.alt = `二维码 ${id}`
  if (linkEl) {
    linkEl.textContent = link
    linkEl.href = link
  }
  modal.hidden = false
}

function closeQr() {
  const modal = document.querySelector('[data-photo-checkin-qr-modal]')
  if (modal) modal.hidden = true
}

function syncPreview(url = '') {
  const img = document.querySelector('[data-photo-checkin-preview-img]')
  const empty = document.querySelector('[data-photo-checkin-preview-empty]')
  const src = absoluteUrl(url)
  if (img) {
    if (src) {
      img.src = src
      img.hidden = false
    } else {
      img.removeAttribute('src')
      img.hidden = true
    }
  }
  if (empty) empty.hidden = Boolean(src)
}

function fillForm(item = null) {
  const form = document.querySelector('[data-photo-checkin-form]')
  if (!form) return
  const titleEl = form.querySelector('[data-photo-checkin-form-title]')
  if (titleEl) titleEl.textContent = item?.id ? '编辑打卡图' : '新建打卡图'
  form.querySelector('[data-photo-field="id"]').value = item?.id || ''
  form.querySelector('[data-photo-field="title"]').value = item?.title || ''
  form.querySelector('[data-photo-field="imageUrl"]').value = item?.imageUrl || ''
  syncPreview(item?.imageUrl || '')
  form.hidden = false
  document.body.style.overflow = 'hidden'
  window.setTimeout(() => form.querySelector('[data-photo-field="title"]')?.focus(), 30)
}

function hideForm() {
  const form = document.querySelector('[data-photo-checkin-form]')
  if (!form) return
  form.hidden = true
  document.body.style.overflow = ''
  form.querySelector('[data-photo-field="id"]').value = ''
  form.querySelector('[data-photo-field="title"]').value = ''
  form.querySelector('[data-photo-field="imageUrl"]').value = ''
  syncPreview('')
}

async function saveForm() {
  const form = document.querySelector('[data-photo-checkin-form]')
  if (!form) return
  const id = String(form.querySelector('[data-photo-field="id"]').value || '').trim()
  const title = String(form.querySelector('[data-photo-field="title"]').value || '').trim() || '打卡照片'
  const imageUrl = String(form.querySelector('[data-photo-field="imageUrl"]').value || '').trim()
  if (!imageUrl) {
    ctx.toast('请填写图片链接', true)
    return
  }
  const next = [...items]
  const index = id ? next.findIndex((row) => row.id === id) : -1
  if (index >= 0) {
    next[index] = { ...next[index], title, imageUrl, published: true }
  } else {
    next.unshift({
      id: `p-${Date.now().toString(36)}`,
      title,
      imageUrl,
      published: true,
    })
  }
  try {
    await persist(next, index >= 0 ? '已更新并发布' : '已新建并发布')
    hideForm()
  } catch (error) {
    ctx.toast(error.message || '保存失败', true)
  }
}

async function removeItem(id) {
  const item = items.find((row) => row.id === id)
  if (!item) return
  if (!window.confirm(`确定删除「${item.title || id}」？扫码页将失效。`)) return
  try {
    await persist(
      items.filter((row) => row.id !== id),
      '已删除并发布',
    )
  } catch (error) {
    ctx.toast(error.message || '删除失败', true)
  }
}

async function uploadImage(file, { openForm = true, progressSel = '[data-photo-checkin-progress]' } = {}) {
  if (!file || uploading) return
  uploading = true
  const progress = document.querySelector(progressSel)
  if (progress) {
    progress.hidden = false
    progress.textContent = `正在上传：${file.name}`
  }
  const body = new FormData()
  body.append('file', file)
  body.append('folder', 'photo-checkin')
  try {
    const payload = await ctx.api('/pages/media/image?folder=photo-checkin', { method: 'POST', body })
    const url = payload?.url || payload?.imageUrl || ''
    if (!url) throw new Error('上传成功但未返回链接')
    const input = document.querySelector('[data-photo-field="imageUrl"]')
    if (input) input.value = url
    syncPreview(url)
    const form = document.querySelector('[data-photo-checkin-form]')
    if (openForm && form) form.hidden = false
    ctx.toast('图片已上传，可继续保存')
  } catch (error) {
    ctx.toast(error.message || '上传失败', true)
  } finally {
    uploading = false
    if (progress) {
      progress.textContent = ''
      progress.hidden = true
    }
  }
}

export function bindPhotoCheckinAdmin(helpers) {
  ctx = { ...ctx, ...helpers }
  const pane = document.querySelector('[data-content-pane="photo-checkin"]')
  if (!pane || pane.dataset.bound === '1') return
  pane.dataset.bound = '1'

  pane.querySelector('[data-photo-checkin-add]')?.addEventListener('click', () => fillForm(null))
  pane.querySelector('[data-photo-checkin-refresh]')?.addEventListener('click', () => {
    loadPhotoCheckin().catch(() => {})
  })
  pane.querySelectorAll('[data-photo-checkin-cancel]').forEach((btn) => {
    btn.addEventListener('click', () => hideForm())
  })
  pane.querySelector('[data-photo-checkin-save]')?.addEventListener('click', () => {
    saveForm().catch(() => {})
  })
  pane.querySelector('[data-photo-checkin-upload]')?.addEventListener('change', async (event) => {
    const input = event.target
    const file = input.files?.[0]
    await uploadImage(file, { openForm: true, progressSel: '[data-photo-checkin-progress]' })
    input.value = ''
  })
  pane.querySelector('[data-photo-checkin-form-upload]')?.addEventListener('change', async (event) => {
    const input = event.target
    const file = input.files?.[0]
    await uploadImage(file, { openForm: false, progressSel: '[data-photo-checkin-form-progress]' })
    input.value = ''
  })
  pane.querySelector('[data-photo-field="imageUrl"]')?.addEventListener('input', (event) => {
    syncPreview(event.target.value)
  })
  pane.querySelector('[data-photo-checkin-form]')?.addEventListener('click', (event) => {
    if (event.target === event.currentTarget) hideForm()
  })
  pane.querySelector('[data-photo-checkin-qr-close]')?.addEventListener('click', () => closeQr())
  pane.querySelector('[data-photo-checkin-qr-modal]')?.addEventListener('click', (event) => {
    if (event.target === event.currentTarget) closeQr()
  })
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    const form = document.querySelector('[data-photo-checkin-form]')
    if (form && !form.hidden) hideForm()
  })

  pane.addEventListener('click', (event) => {
    const copy = event.target.closest('[data-photo-copy]')
    if (copy) {
      event.preventDefault()
      copyShareLink(copy.getAttribute('data-photo-copy'))
      return
    }
    const qr = event.target.closest('[data-photo-qr]')
    if (qr) {
      event.preventDefault()
      showQr(qr.getAttribute('data-photo-qr'))
      return
    }
    const edit = event.target.closest('[data-photo-edit]')
    if (edit) {
      event.preventDefault()
      const item = items.find((row) => row.id === edit.getAttribute('data-photo-edit'))
      if (item) fillForm(item)
      return
    }
    const remove = event.target.closest('[data-photo-delete]')
    if (remove) {
      event.preventDefault()
      removeItem(remove.getAttribute('data-photo-delete')).catch(() => {})
    }
  })
}
