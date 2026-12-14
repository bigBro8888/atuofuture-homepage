const V4_SRC = '/meeting-room/smart-meeting-v4.html'

const LOADER_HTML = `
  <div class="ag-story__loader" data-ag-scene-loader role="status" aria-live="polite">
    <div class="ag-story__loader-mark" aria-hidden="true">
      <div class="ag-story__loader-glyph"><span></span></div>
    </div>
    <p class="ag-story__loader-text">虚拟会议室加载中<span class="ag-story__loader-dots"></span></p>
  </div>`

function setV4StageMode(host, on) {
  const stage = host?.closest('[data-ag-story-stage]')
  const scene = host?.closest('[data-ag-scene]')
  const aside = stage?.querySelector('[data-ag-aside]')
  const pins = scene?.querySelector('[data-ag-pins]')
  const dialog = scene?.querySelector('[data-ag-person-dialog]')
  const actor = scene?.querySelector('[data-ag-actor]')
  stage?.classList.toggle('is-v4-demo', on)
  if (aside) aside.hidden = on
  if (pins) pins.hidden = on
  if (dialog) dialog.hidden = true
  if (actor) actor.hidden = true
}

/**
 * Mount the v4 packaged meeting-room HTML demo (iframe) into the story host.
 * @param {HTMLElement} host
 */
export function mountMeetingRoom3D(host) {
  if (!host) return null

  host.innerHTML = ''
  setV4StageMode(host, true)

  const loader = document.createElement('div')
  loader.innerHTML = LOADER_HTML.trim()
  const loaderEl = loader.firstElementChild
  host.appendChild(loaderEl)

  const frame = document.createElement('iframe')
  frame.className = 'ag-story__v4-frame'
  frame.title = '智慧会议室三维演示'
  frame.loading = 'eager'
  frame.allow = 'fullscreen'
  frame.setAttribute('allowfullscreen', '')
  frame.src = V4_SRC
  host.appendChild(frame)

  let settled = false
  let resolveReady = () => {}
  const ready = new Promise((resolve) => {
    resolveReady = resolve
  })

  const finish = () => {
    if (settled) return
    settled = true
    frame.classList.add('is-ready')
    loaderEl?.classList.add('is-done')
    window.setTimeout(() => loaderEl?.remove(), 480)
    resolveReady()
  }

  frame.addEventListener('load', finish, { once: true })
  window.setTimeout(finish, 12000)

  const api = {
    ready,
    setActive() {},
    dispose() {
      setV4StageMode(host, false)
      frame.remove()
      host.innerHTML = ''
    },
    onStats() {},
    onPersonDialog() {},
    playEnter() {},
    resetPerson() {},
    toggleLights() {
      return false
    },
    toggleScreen() {
      return false
    },
    toggleAc() {
      return false
    },
    toggleEnv() {
      return false
    },
    isLightsOn() {
      return false
    },
    isScreenOn() {
      return false
    },
    isAcOn() {
      return false
    },
    isEnvOn() {
      return false
    },
    getTwinStats() {
      return null
    },
    whenCharacterReady() {
      return ready
    },
  }

  return api
}

export function syncStoryPinsTo3D(root, roomApi) {
  if (!roomApi || !root) return
  root.querySelectorAll('[data-ag-pin-step]').forEach((pin) => {
    pin.style.left = ''
    pin.style.top = ''
  })
}
