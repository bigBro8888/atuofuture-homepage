function toast(message) {
  let el = document.querySelector('[data-pc-toast]')
  if (!el) {
    el = document.createElement('div')
    el.className = 'pc-share__toast'
    el.dataset.pcToast = '1'
    document.body.appendChild(el)
  }
  el.textContent = message
  el.classList.add('is-on')
  window.clearTimeout(toast._timer)
  toast._timer = window.setTimeout(() => el.classList.remove('is-on'), 2200)
}

function isWeChat() {
  return /micromessenger/i.test(navigator.userAgent || '')
}

function fileNameFromUrl(url, title = 'photo') {
  try {
    const path = new URL(url, window.location.origin).pathname
    const base = path.split('/').pop() || ''
    if (/\.(jpe?g|png|webp|gif)$/i.test(base)) return base
  } catch {
    /* ignore */
  }
  const safe = String(title || 'photo').replace(/[^\w\u4e00-\u9fff-]+/g, '_').slice(0, 40) || 'photo'
  return `${safe}.jpg`
}

async function downloadImage(imageUrl, title) {
  try {
    const response = await fetch(imageUrl, { mode: 'cors', credentials: 'omit' })
    if (!response.ok) throw new Error(`http_${response.status}`)
    const blob = await response.blob()
    const objectUrl = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = objectUrl
    a.download = fileNameFromUrl(imageUrl, title)
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
    toast('已开始下载')
  } catch {
    if (isWeChat()) {
      toast('微信内请长按图片保存')
      return
    }
    window.open(imageUrl, '_blank', 'noopener')
    toast('已打开原图，可另存为')
  }
}

async function sharePage({ title, url, imageUrl }) {
  if (navigator.share) {
    try {
      await navigator.share({
        title: title || '打卡照片',
        text: '我的 AI 拍照打卡',
        url,
      })
      return
    } catch (error) {
      if (error?.name === 'AbortError') return
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    toast(isWeChat() ? '链接已复制，可粘贴分享' : '链接已复制')
  } catch {
    window.prompt('复制下面的链接分享', url)
  }
}

function renderEmpty(root, message) {
  root.innerHTML = `<div class="pc-share__empty">${message}</div>`
}

function renderItem(root, item) {
  const title = item.title || '打卡照片'
  const imageUrl = item.imageUrl
  const pageUrl = `${window.location.origin}/photo-checkin/?id=${encodeURIComponent(item.id)}`
  root.innerHTML = `
    <header class="pc-share__head">
      <img class="pc-share__brand" src="/assets/artink-logo-light.png" alt="Artink 安墨客" width="120" height="28" />
      <h1 class="pc-share__title">AI 拍照打卡</h1>
    </header>
    <div class="pc-share__stage">
      <figure class="pc-share__figure">
        <img src="${imageUrl.replace(/"/g, '&quot;')}" alt="${title.replace(/"/g, '&quot;')}" decoding="async" />
        <figcaption class="pc-share__caption">${title.replace(/</g, '&lt;')}</figcaption>
      </figure>
    </div>
    <div class="pc-share__bar">
      <button type="button" class="pc-share__action" data-pc-download aria-label="下载">
        <span class="material-symbols-outlined" aria-hidden="true">download</span>
      </button>
      <button type="button" class="pc-share__action" data-pc-share aria-label="分享">
        <span class="material-symbols-outlined" aria-hidden="true">share</span>
      </button>
    </div>
  `

  root.querySelector('[data-pc-download]')?.addEventListener('click', () => {
    void downloadImage(imageUrl, title)
  })
  root.querySelector('[data-pc-share]')?.addEventListener('click', () => {
    void sharePage({ title, url: pageUrl, imageUrl })
  })

  document.title = `${title} | Artink 安墨客`
  const meta = document.querySelector('meta[name="description"]')
  if (meta) meta.setAttribute('content', `${title} · 扫码保存与分享`)
}

export async function initPhotoCheckinPage() {
  const root = document.getElementById('photo-checkin-root')
  if (!root) return

  const id = new URLSearchParams(window.location.search).get('id')?.trim()
  if (!id) {
    renderEmpty(root, '缺少照片编号，请重新扫码打开')
    return
  }

  try {
    const response = await fetch(`/api/public/pages/photo-checkin/item?id=${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/json' },
    })
    if (response.status === 404) {
      renderEmpty(root, '照片不存在或已下线')
      return
    }
    if (!response.ok) throw new Error(`http_${response.status}`)
    const payload = await response.json()
    const item = payload?.item
    if (!item?.imageUrl) {
      renderEmpty(root, '照片不存在或已下线')
      return
    }
    renderItem(root, item)
  } catch {
    renderEmpty(root, '加载失败，请检查网络后重试')
  }
}
