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
  toast._timer = window.setTimeout(() => el.classList.remove('is-on'), 2600)
}

function isWeChat() {
  return /micromessenger/i.test(navigator.userAgent || '')
}

function isIOS() {
  return /iPad|iPhone|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function isAndroid() {
  return /Android/i.test(navigator.userAgent || '')
}

function isMobileLike() {
  return isIOS() || isAndroid() || isWeChat() || (navigator.maxTouchPoints > 1 && window.matchMedia?.('(pointer: coarse)')?.matches)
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

function extFromMime(mime) {
  const type = String(mime || '').toLowerCase()
  if (type.includes('png')) return 'png'
  if (type.includes('webp')) return 'webp'
  if (type.includes('gif')) return 'gif'
  if (type.includes('jpeg') || type.includes('jpg')) return 'jpg'
  return 'jpg'
}

function buildFilename(title, mime) {
  const base = String(title || 'photo')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40) || 'photo'
  return `${base}.${extFromMime(mime)}`
}

function mimeFromExt(ext) {
  const value = String(ext || '').toLowerCase()
  if (value === 'png') return 'image/png'
  if (value === 'webp') return 'image/webp'
  if (value === 'gif') return 'image/gif'
  return 'image/jpeg'
}

function imageMimeFromResponse(response, blob) {
  const type = String(blob?.type || '').toLowerCase()
  if (type.startsWith('image/')) return type

  const disposition = response.headers.get('Content-Disposition') || ''
  const star = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  const plain = disposition.match(/filename="([^"]+)"/i)?.[1]
  const name = star ? decodeURIComponent(star) : plain || ''
  const ext = name.match(/\.([a-z0-9]+)$/i)?.[1]
  if (ext) return mimeFromExt(ext)
  return 'image/jpeg'
}

function triggerAnchorDownload(blob, filename) {
  const objectUrl = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = objectUrl
  a.download = filename || 'photo.jpg'
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2500)
}

function closeSaveGuide() {
  document.querySelector('[data-pc-save-guide]')?.remove()
  document.querySelector('[data-pc-photo]')?.classList.remove('is-save-hint')
}

function showSaveGuide({ wechat }) {
  closeSaveGuide()
  document.querySelector('[data-pc-photo]')?.classList.add('is-save-hint')

  const tip = wechat
    ? '微信内无法直接下载到本地。请<strong>长按上方照片</strong>，选择「保存到手机」或「存储图像」。'
    : '当前浏览器限制了自动下载。请<strong>长按上方照片</strong>，选择「存储到相册」或「存储图像」。'

  const layer = document.createElement('div')
  layer.className = 'pc-share__guide'
  layer.dataset.pcSaveGuide = '1'
  layer.innerHTML = `
    <button type="button" class="pc-share__guide-backdrop" data-pc-guide-close aria-label="关闭"></button>
    <div class="pc-share__guide-sheet" role="dialog" aria-modal="true" aria-labelledby="pc-save-guide-title">
      <p class="pc-share__guide-eyebrow">保存到手机</p>
      <h2 id="pc-save-guide-title" class="pc-share__guide-title">长按照片即可保存</h2>
      <p class="pc-share__guide-text">${tip}</p>
      <ol class="pc-share__guide-steps">
        <li>用手指按住上方照片不放</li>
        <li>在弹出菜单里点「保存 / 存储图像」</li>
      </ol>
      <button type="button" class="pc-share__btn pc-share__btn--primary pc-share__guide-ok" data-pc-guide-close>我知道了</button>
    </div>
  `
  document.body.appendChild(layer)
  layer.querySelectorAll('[data-pc-guide-close]').forEach((el) => {
    el.addEventListener('click', () => closeSaveGuide())
  })
}

async function shareAsFile(file, title) {
  if (!navigator.canShare || !navigator.share) return 'unsupported'
  try {
    if (!navigator.canShare({ files: [file] })) return 'unsupported'
  } catch {
    return 'unsupported'
  }
  try {
    await navigator.share({
      files: [file],
      title: title || '打卡照片',
      text: '我的 AI 拍照打卡',
    })
    return 'shared'
  } catch (error) {
    if (error?.name === 'AbortError') return 'aborted'
    return 'failed'
  }
}

async function downloadImage(item) {
  const proxy = downloadProxyUrl(item.id)
  const title = item.title || '打卡照片'

  let blob
  let response
  try {
    response = await fetch(proxy, { credentials: 'same-origin' })
    if (!response.ok) throw new Error(`http_${response.status}`)
    blob = await response.blob()
  } catch {
    if (isWeChat() || isIOS()) {
      showSaveGuide({ wechat: isWeChat() })
      return
    }
    toast('下载失败，请稍后重试')
    return
  }

  const mime = imageMimeFromResponse(response, blob)
  const filename = buildFilename(title, mime)
  const file = new File([blob], filename, { type: mime })

  // 手机端优先系统分享：可选「存储到相册 / 存储图像」，比 a.download 可靠
  if (isMobileLike()) {
    const shareResult = await shareAsFile(file, title)
    if (shareResult === 'shared') {
      toast(isIOS() ? '在菜单中点「存储图像」' : '在菜单中选择保存到相册')
      return
    }
    if (shareResult === 'aborted') return
    // 微信 / iOS 上 a.download 只会全屏打开图片，改为引导长按
    if (isWeChat() || isIOS()) {
      showSaveGuide({ wechat: isWeChat() })
      return
    }
  }

  try {
    triggerAnchorDownload(blob, filename)
    toast('已开始下载')
  } catch {
    if (isMobileLike()) {
      showSaveGuide({ wechat: isWeChat() })
      return
    }
    toast('下载失败，请稍后重试')
  }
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
