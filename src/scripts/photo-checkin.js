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
  toast._timer = window.setTimeout(() => el.classList.remove('is-on'), 2400)
}

function isWeChat() {
  return /micromessenger/i.test(navigator.userAgent || '')
}

function isIOS() {
  return /iPad|iPhone|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function downloadProxyUrl(id) {
  return `/api/public/pages/photo-checkin/download?id=${encodeURIComponent(id)}`
}

async function downloadViaBlob(url, filename) {
  const response = await fetch(url, { credentials: 'same-origin' })
  if (!response.ok) throw new Error(`http_${response.status}`)
  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = objectUrl
  a.download = filename || 'photo.jpg'
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2000)
}

async function downloadImage(item) {
  const proxy = downloadProxyUrl(item.id)
  const filename = `${String(item.title || 'photo').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 40) || 'photo'}.jpg`

  try {
    // 同源代理：绕过 OSS CORS，多数浏览器可直接落盘
    await downloadViaBlob(proxy, filename)
    toast('已开始下载')
    return
  } catch {
    /* continue */
  }

  // 退路：用隐藏 iframe / a 触发同源附件响应
  try {
    const a = document.createElement('a')
    a.href = proxy
    a.download = filename
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
    toast(isWeChat() || isIOS() ? '若未弹出下载，请长按图片保存' : '已开始下载')
    return
  } catch {
    /* continue */
  }

  if (isWeChat() || isIOS()) {
    toast('请长按上方照片保存到相册')
    return
  }
  window.open(proxy, '_blank', 'noopener')
  toast('已打开下载链接')
}

async function sharePage({ title, url }) {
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
    toast(isWeChat() ? '链接已复制，去粘贴分享' : '链接已复制')
  } catch {
    window.prompt('复制下面的链接分享', url)
  }
}

function renderEmpty(root, message) {
  root.innerHTML = `
    <div class="pc-share__shell">
      <div class="pc-share__empty">
        <p>${escapeHtml(message)}</p>
      </div>
    </div>`
}

function renderItem(root, item) {
  const title = item.title || '打卡照片'
  const imageUrl = item.imageUrl
  const pageUrl = `https://www.atuofuture.com/photo-checkin/?id=${encodeURIComponent(item.id)}`
  root.innerHTML = `
    <div class="pc-share__shell">
      <header class="pc-share__head">
        <img class="pc-share__brand" src="/assets/artink-logo.png" alt="Artink 安墨客" width="120" height="28" />
        <div class="pc-share__head-text">
          <p class="pc-share__eyebrow">AI 拍照打卡</p>
          <h1 class="pc-share__title">${escapeHtml(title)}</h1>
        </div>
      </header>

      <div class="pc-share__stage">
        <figure class="pc-share__figure">
          <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(title)}" decoding="async" data-pc-photo />
        </figure>
      </div>

      <div class="pc-share__dock">
        <button type="button" class="pc-share__btn pc-share__btn--primary" data-pc-download>
          <span class="material-symbols-outlined" aria-hidden="true">download</span>
          下载照片
        </button>
        <button type="button" class="pc-share__btn pc-share__btn--ghost" data-pc-share>
          <span class="material-symbols-outlined" aria-hidden="true">ios_share</span>
          分享
        </button>
      </div>
    </div>
  `

  root.querySelector('[data-pc-download]')?.addEventListener('click', () => {
    void downloadImage(item)
  })
  root.querySelector('[data-pc-share]')?.addEventListener('click', () => {
    void sharePage({ title, url: pageUrl })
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
