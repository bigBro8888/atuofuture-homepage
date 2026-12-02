import { SITE_NAV_ITEMS, syncAgentNavChildren } from '../data/site-nav.js'
import { APP_DOWNLOAD_PATH, LEGACY_SITE_URL, OFFICIAL_SITE_URL, SHOW_APP_DOWNLOAD } from '../data/site-links.js'
import { bindSiteAccount, renderSiteAccount } from '../lib/site-account.js'
import { applyHardwareSimpleCms, applyProductLibraryCms, resolveHardwareMegaGroups } from '../data/hardware-catalog.js'
import { loadProductLibraryContent, loadSimplePageContent } from '../services/site-settings-api.js'
import { SOLUTIONS } from '../data/solutions.js'
import { AGENTS_OVERVIEW, reorderAgentsOverview } from '../data/agents-overview.js'

function getRootPrefix() {
  const depth = Number(document.body.dataset.navDepth || 0)
  if (depth <= 0) return './'
  return '../'.repeat(depth)
}

function buildHref(item, root) {
  if (item.external) return item.href
  // 站内绝对路径（如 /aspace-one/）避免深层页面相对路径算错
  if (item.href && String(item.href).startsWith('/') && !String(item.href).startsWith('//')) {
    return item.href
  }
  if (item.anchor) return `${root}${item.segment}`
  if (!item.segment) return root
  return `${root}${item.segment}`
}

/** 显式 newTab，或跨域外链；同站默认同页跳转 */
function openInNewTab(item, href = '') {
  if (item?.newTab) return true
  if (!item?.external) return false
  try {
    const url = new URL(href || item.href || '', typeof window !== 'undefined' ? window.location.origin : 'https://example.com')
    if (typeof window !== 'undefined' && url.origin === window.location.origin) return false
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return Boolean(item.external)
  }
}

function newTabAttrs(item, href) {
  return openInNewTab(item, href) ? ' target="_blank" rel="noopener noreferrer"' : ''
}

function isActiveNav(item, activeId) {
  if (item.id === activeId) return true
  if (activeId === 'agent-detail' && item.id === 'agents') return true
  if (activeId === 'ammoke-agent' && item.id === 'agents') return true
  if (activeId === 'hardware-product' && item.id === 'hardware') return true
  if (activeId === 'news-detail' && item.id === 'news') return true
  if (activeId?.startsWith('sol-') && item.id === 'solutions') return true
  return false
}

/** 空间智能 mega 右侧固定入口（不进 CMS 八大智能体矩阵） */
const AMMOKE_NAV = {
  id: 'ammoke',
  label: '安墨客智能体',
  desc: '引导式发起会议、邀访客、看会议室',
  href: '/ammoke-agent/',
}

function renderAmmokeMegaFeature(stagger = 8) {
  return `
          <a class="site-mega-featured" href="${AMMOKE_NAV.href}" data-stagger style="--stagger:${stagger}">
            <span class="site-mega-featured__kicker">产品入口</span>
            <strong>${AMMOKE_NAV.label}</strong>
            <small>${AMMOKE_NAV.desc}</small>
          </a>`
}

function renderAmmokeMobileLink() {
  return `
            <a class="site-mobile-nav-link site-mobile-nav-link--child site-mobile-nav-link--ammoke" href="${AMMOKE_NAV.href}">
              <span>
                <strong>${AMMOKE_NAV.label}</strong>
                <small>${AMMOKE_NAV.desc}</small>
              </span>
            </a>`
}

function resolveVisualItems(item) {
  return (item.children || []).map((child) => {
    if (item.id === 'solutions') {
      const sol = SOLUTIONS.find((s) => s.id === child.id.replace(/^sol-/, ''))
      return { ...child, image: sol?.image || '', icon: sol?.icon || 'domain' }
    }
    if (item.id === 'agents') {
      const agent = AGENTS_OVERVIEW.find((a) => a.id === child.id)
      return { ...child, image: agent?.sceneImage || '', icon: agent?.icon || 'smart_toy' }
    }
    return {
      ...child,
      image: child.image || '',
      icon: child.icon || 'image',
    }
  })
}

function renderVisualMega(item, root) {
  const isAgents = item.id === 'agents'
  const glanceClass = isAgents ? 'site-mega__glance site-mega__glance--cols-4' : 'site-mega__glance'
  const rows = (item.children || [])
    .map(
      (child, index) => `
          <a class="site-mega-row" href="${buildHref(child, root)}" data-stagger style="--stagger:${index}">
            <strong>${child.label}</strong>
            ${child.desc ? `<small>${child.desc}</small>` : ''}
          </a>`
    )
    .join('')
  if (!isAgents) {
    return `
    <div class="site-mega site-mega--visual" role="region" data-mega-panel>
      <div class="${glanceClass}">
        ${rows}
      </div>
    </div>
  `
  }
  return `
    <div class="site-mega site-mega--visual site-mega--agents" role="region" data-mega-panel>
      <div class="site-mega__agents-layout">
        <div class="${glanceClass}">
          ${rows}
        </div>
        ${renderAmmokeMegaFeature((item.children || []).length)}
      </div>
    </div>
  `
}

function renderHardwareMega(root) {
  const groups = resolveHardwareMegaGroups()
  let step = 0
  const cols = groups
    .map(
      (group) => `
          <section class="site-mega-col">
            <a class="site-mega-col__head" href="${root}hardware/?line=${group.id}#hwc-browser" data-stagger style="--stagger:${step++}">
              <strong>${group.title}</strong>
            </a>
            <div class="site-mega-col__grid${group.id === 'space' && group.products.length >= 10 ? ' site-mega-col__grid--quad' : group.id === 'space' && group.products.length >= 6 ? ' site-mega-col__grid--triple' : group.products.length >= 4 ? ' site-mega-col__grid--dense' : ''}">
              ${group.products
                .map(
                  (p) => `
                <a class="site-mega-prod" href="${p.href || `${root}hardware/product/?id=${encodeURIComponent(p.slug)}`}" data-stagger style="--stagger:${step++}">${p.name}</a>`
                )
                .join('')}
            </div>
          </section>`
    )
    .join('')
  const appCol = `
          <section class="site-mega-col site-mega-col--app">
            <a class="site-mega-app" href="${root}${APP_DOWNLOAD_PATH}" data-stagger style="--stagger:${step++}">
              <span class="site-mega-app__kicker">软件下载</span>
              <span class="site-mega-app__icon" aria-hidden="true">
                <span class="material-symbols-outlined">install_mobile</span>
              </span>
              <strong>电子相框 App</strong>
              <small>管理相框内容，随时发布与更新</small>
              <span class="site-mega-app__cta">立即下载</span>
            </a>
          </section>`
  return `
    <div class="site-mega site-mega--hardware" data-hardware-mega role="region" data-mega-panel>
      <div class="site-mega__hardware">${cols}${appCol}</div>
      <div class="site-mega__hardware-foot">
        <a class="site-mega__all-btn" href="${root}hardware/products/" data-stagger="slow" style="--stagger:${step}">浏览全部产品</a>
      </div>
    </div>
  `
}

function renderHardwareMobile(root) {
  return `${resolveHardwareMegaGroups()
    .map(
      (group) => `
            <p class="site-mobile-nav-group">${group.title}</p>
            ${group.products
              .map(
                (p) => `
            <a class="site-mobile-nav-link site-mobile-nav-link--child" href="${p.href || `${root}hardware/product/?id=${encodeURIComponent(p.slug)}`}">
              <strong>${p.name}</strong>
            </a>`
              )
              .join('')}`
    )
    .join('')}
            <a class="site-mobile-nav-link site-mobile-nav-link--app" href="${root}${APP_DOWNLOAD_PATH}">
              <span class="material-symbols-outlined" aria-hidden="true">install_mobile</span>
              <span>
                <strong>电子相框 App</strong>
                <small>软件下载 · 立即前往</small>
              </span>
            </a>
            <a class="site-mobile-nav-link site-mobile-nav-link--cta" href="${root}hardware/products/">
              <strong>浏览全部产品</strong>
            </a>`
}

function renderMegaChildren(item, root) {
  if (item.mega === 'hardware') return renderHardwareMega(root)
  if (item.mega === 'visual') return renderVisualMega(item, root)
  const children = item.children
  if (!children?.length) return ''
  return `
    <div class="site-mega" role="region" data-mega-panel>
      <div class="site-mega__inner">
        ${children
          .map(
            (child, index) => `
          <a class="site-mega__card" href="${buildHref(child, root)}"${newTabAttrs(child, buildHref(child, root))} data-stagger style="--stagger:${index}">
            <strong>${child.label}</strong>
            ${child.desc ? `<span>${child.desc}</span>` : ''}
          </a>`
          )
          .join('')}
      </div>
    </div>
  `
}

function renderDesktopNav(activeId, root) {
  return SITE_NAV_ITEMS.map((item) => {
    const href = buildHref(item, root)
    const active = isActiveNav(item, activeId)
    const hasChildren = Array.isArray(item.children) && item.children.length > 0
    if (!hasChildren) {
      return `<a class="site-nav-link${active ? ' is-active' : ''}" href="${href}"${newTabAttrs(item, href)}>${item.label}</a>`
    }
    return `
      <div class="site-nav-item${active ? ' is-active' : ''}" data-nav-item data-nav-id="${item.id}">
        <a class="site-nav-link site-nav-link--parent${active ? ' is-active' : ''}" href="${href}" aria-haspopup="true" aria-expanded="false" data-nav-trigger>
          ${item.label}
          <span class="material-symbols-outlined site-nav-chevron" aria-hidden="true">expand_more</span>
        </a>
        ${renderMegaChildren(item, root)}
      </div>
    `
  }).join('')
}

function renderMobileNav(activeId, root) {
  return SITE_NAV_ITEMS.map((item) => {
    const href = buildHref(item, root)
    const active = isActiveNav(item, activeId)
    const hasChildren = Array.isArray(item.children) && item.children.length > 0
    if (!hasChildren) {
      return `<a class="site-mobile-nav-link${active ? ' is-active' : ''}" href="${href}"${newTabAttrs(item, href)}>${item.label}</a>`
    }
    return `
      <div class="site-mobile-acc${active ? ' is-open' : ''}" data-mobile-acc>
        <button type="button" class="site-mobile-acc__btn${active ? ' is-active' : ''}" data-mobile-acc-toggle aria-expanded="${active ? 'true' : 'false'}">
          <span>${item.label}</span>
          <span class="material-symbols-outlined" aria-hidden="true">expand_more</span>
        </button>
        <div class="site-mobile-acc__panel">
          <a class="site-mobile-nav-link site-mobile-nav-link--all" href="${href}">查看全部</a>
          ${
            item.mega === 'hardware'
              ? `<div data-hardware-mobile>${renderHardwareMobile(root)}</div>`
              : `${resolveVisualItems(item)
                  .map(
                    (child) => `
            <a class="site-mobile-nav-link site-mobile-nav-link--child${child.image ? ' site-mobile-nav-link--visual' : ''}" href="${buildHref(child, root)}">
              ${
                child.image
                  ? `<span class="site-mobile-nav-thumb" style="background-image:url('${child.image}')" aria-hidden="true"></span>`
                  : ''
              }
              <span>
                <strong>${child.label}</strong>
                ${child.desc ? `<small>${child.desc}</small>` : ''}
              </span>
            </a>`
                  )
                  .join('')}${item.id === 'agents' ? renderAmmokeMobileLink() : ''}`
          }
        </div>
      </div>
    `
  }).join('')
}

function renderAppDownloadHeader(root) {
  return `
    <header class="site-header site-header--download-only w-full fixed top-0 left-0 right-0 z-50" id="site-header">
      <div class="site-header__inner max-w-max-width mx-auto px-margin-desktop">
        <a href="${OFFICIAL_SITE_URL}" class="site-header__logo" aria-label="安托未来官网">
          <img src="${root}assets/artink-logo-light.png" alt="安托未来" class="site-header__logo-img" />
        </a>
        <p class="site-header__page-title">APP下载页</p>
      </div>
    </header>
  `
}

function renderAppDownloadLink(root, { mobile = false } = {}) {
  if (!SHOW_APP_DOWNLOAD) return ''
  const cls = mobile
    ? 'site-header__btn site-header__download site-header__download--mobile'
    : 'site-header__btn site-header__download'
  return `<a class="${cls}" href="${root}${APP_DOWNLOAD_PATH}" aria-label="下载 App" title="下载 App">
            <span class="material-symbols-outlined" aria-hidden="true">download</span>
            ${mobile ? '<span>下载 App</span>' : ''}
          </a>`
}

function renderLegacySiteLink() {
  return `<a class="site-header__btn site-header__legacy" href="${LEGACY_SITE_URL}" target="_blank" rel="noopener">
            <span class="material-symbols-outlined" aria-hidden="true">history</span>访问旧版
          </a>`
}

export function renderSiteNav(activeId) {
  const root = getRootPrefix()
  if (activeId === 'app-download') return renderAppDownloadHeader(root)
  return `
    <header class="site-header w-full fixed top-0 left-0 right-0 z-50" id="site-header">
      <div class="site-header__inner max-w-max-width mx-auto px-margin-desktop">
        <a href="${root}" class="site-header__logo" aria-label="安托未来首页">
          <img src="${root}assets/artink-logo-light.png" alt="安托未来" class="site-header__logo-img" />
        </a>
        <nav class="site-header__nav hidden lg:flex items-center" aria-label="主导航">
          ${renderDesktopNav(activeId, root)}
        </nav>
        <div class="site-header__actions hidden md:flex items-center">
          ${renderAppDownloadLink(root)}
          ${renderLegacySiteLink()}
          ${renderSiteAccount(window.ASPACE_CURRENT_USER)}
        </div>
        <button type="button" class="site-header__menu lg:hidden" id="menu-toggle" aria-label="打开菜单">
          <span class="material-symbols-outlined">menu</span>
        </button>
      </div>
      <div class="site-nav-overlay" data-nav-overlay aria-hidden="true"></div>
      <div class="site-mega-shell" data-mega-shell aria-hidden="true">
        <div class="site-mega-shell__track" data-mega-track></div>
      </div>
      <div class="site-mobile-drawer translate-x-full" id="mobile-drawer" aria-hidden="true">
        <div class="site-mobile-drawer__panel">
          <div class="site-mobile-drawer__head">
            <a href="${root}" class="site-mobile-drawer__logo" aria-label="安托未来首页">
              <img src="${root}assets/artink-logo-light.png" alt="安托未来" class="site-header__logo-img" />
            </a>
            <button type="button" id="menu-close" aria-label="关闭菜单">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>
          <nav class="site-mobile-drawer__nav">
            ${renderMobileNav(activeId, root)}
          </nav>
          <div class="site-mobile-drawer__actions">
            ${renderAppDownloadLink(root, { mobile: true })}
            ${renderLegacySiteLink()}
            ${renderSiteAccount(window.ASPACE_CURRENT_USER)}
          </div>
        </div>
      </div>
    </header>
  `
}

function initMegaMenu(header) {
  const items = [...header.querySelectorAll('[data-nav-item]')]
  const shell = header.querySelector('[data-mega-shell]')
  const track = header.querySelector('[data-mega-track]')
  const overlay = header.querySelector('[data-nav-overlay]')
  if (!shell || !track || !overlay || !items.length) return
  if (header.dataset.megaBound === '1') return
  header.dataset.megaBound = '1'

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  items.forEach((item) => {
    const id = item.dataset.navId
    const mega = item.querySelector('[data-mega-panel]')
    if (!id || !mega) return
    mega.dataset.megaFor = id
    mega.setAttribute('aria-hidden', 'true')
    track.append(mega)
  })

  let activeId = ''
  let closeTimer = 0
  let heightTimer = 0

  const panelFor = (id) => (id ? track.querySelector(`[data-mega-for="${id}"]`) : null)

  const setShellHeight = (height, animate = true) => {
    if (!animate || reduceMotion) {
      shell.style.transition = 'none'
      shell.style.height = `${height}px`
      void shell.offsetHeight
      shell.style.transition = ''
      return
    }
    shell.style.height = `${height}px`
  }

  const measureActive = () => panelFor(activeId)?.scrollHeight || 0

  const showPanel = (id) => {
    track.querySelectorAll('[data-mega-panel]').forEach((panel) => {
      const on = panel.dataset.megaFor === id
      panel.classList.toggle('is-active', on)
      panel.setAttribute('aria-hidden', on ? 'false' : 'true')
    })
  }

  const open = (item) => {
    const id = item.dataset.navId
    if (!id || !panelFor(id)) return
    window.clearTimeout(closeTimer)
    if (activeId === id && header.classList.contains('is-mega-open')) return
    window.clearTimeout(heightTimer)

    const switching = Boolean(activeId) && activeId !== id
    items.forEach((other) => {
      const on = other === item
      other.classList.toggle('is-open', on)
      other.querySelector('[data-nav-trigger]')?.setAttribute('aria-expanded', on ? 'true' : 'false')
    })

    if (!activeId) {
      activeId = id
      showPanel(id)
      header.classList.add('is-mega-open')
      overlay.setAttribute('aria-hidden', 'false')
      shell.setAttribute('aria-hidden', 'false')
      setShellHeight(0, false)
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setShellHeight(measureActive()))
      })
      return
    }

    activeId = id
    showPanel(id)
    header.classList.add('is-mega-open')
    overlay.setAttribute('aria-hidden', 'false')
    shell.setAttribute('aria-hidden', 'false')
    heightTimer = window.setTimeout(() => setShellHeight(measureActive()), switching ? 16 : 0)
  }

  const forceClose = () => {
    window.clearTimeout(closeTimer)
    window.clearTimeout(heightTimer)
    items.forEach((item) => {
      item.classList.remove('is-open')
      item.querySelector('[data-nav-trigger]')?.setAttribute('aria-expanded', 'false')
    })
    setShellHeight(0)
    overlay.setAttribute('aria-hidden', 'true')
    shell.setAttribute('aria-hidden', 'true')
    header.classList.remove('is-mega-open')
    activeId = ''
    showPanel('')
  }

  const close = () => {
    window.clearTimeout(closeTimer)
    closeTimer = window.setTimeout(forceClose, 140)
  }

  const cancelClose = () => window.clearTimeout(closeTimer)

  items.forEach((item) => {
    item.addEventListener('mouseenter', () => open(item))
    item.addEventListener('mouseleave', close)
    item.addEventListener('focusin', () => open(item))
    item.addEventListener('focusout', (e) => {
      if (!item.contains(e.relatedTarget) && !shell.contains(e.relatedTarget)) close()
    })
  })

  shell.addEventListener('mouseenter', cancelClose)
  shell.addEventListener('mouseleave', close)
  overlay.addEventListener('click', forceClose)

  window.addEventListener('resize', () => {
    if (!activeId) return
    setShellHeight(measureActive(), false)
  }, { passive: true })
}

function initMobileAccordion(header) {
  header.querySelectorAll('[data-mobile-acc-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wrap = btn.closest('[data-mobile-acc]')
      if (!wrap) return
      const open = !wrap.classList.contains('is-open')
      header.querySelectorAll('[data-mobile-acc]').forEach((el) => {
        el.classList.remove('is-open')
        el.querySelector('[data-mobile-acc-toggle]')?.setAttribute('aria-expanded', 'false')
      })
      if (open) {
        wrap.classList.add('is-open')
        btn.setAttribute('aria-expanded', 'true')
      }
    })
  })
}

export function initSiteNav() {
  const mount = document.getElementById('site-header')
  if (!mount) return

  const paint = () => {
    const activeId = document.body.dataset.page || 'home'
    const html = renderSiteNav(activeId)
    const current = document.getElementById('site-header')
    if (!current) return
    current.outerHTML = html
    const header = document.getElementById('site-header')
    if (!header || activeId === 'app-download') return
    initMegaMenu(header)
    initMobileAccordion(header)
    bindSiteAccount(header)
  }

  paint()
  if ((document.body.dataset.page || '') === 'app-download') return
  void Promise.all([
    loadSimplePageContent('hardware'),
    loadProductLibraryContent(),
    loadSimplePageContent('agents'),
  ])
    .then(([content, library, agentsContent]) => {
      applyHardwareSimpleCms(content)
      applyProductLibraryCms(library)
      if (Array.isArray(agentsContent?.items) && agentsContent.items.length) {
        reorderAgentsOverview(agentsContent.items.map((item) => item.id).filter(Boolean))
        for (const agent of AGENTS_OVERVIEW) {
          const hit = agentsContent.items.find((item) => item.id === agent.id)
          if (!hit) continue
          // href 与 id 不一致时说明 CMS 条目曾错位，勿用错误标题覆盖顶栏
          const hrefId = String(hit.href || '').match(/[?&]id=([^&/#]+)/i)?.[1]
          if (hrefId && hrefId !== agent.id) continue
          if (hit.title) agent.name = hit.title
          if (hit.summary) agent.blurb = hit.summary
        }
        syncAgentNavChildren()
      }
      const header = document.getElementById('site-header')
      if (!header) return
      const root = getRootPrefix()
      const mega = header.querySelector('[data-hardware-mega]')
      if (mega) {
        const wrap = document.createElement('div')
        wrap.innerHTML = renderHardwareMega(root).trim()
        const next = wrap.firstElementChild
        if (next) {
          next.dataset.megaFor = mega.dataset.megaFor || 'hardware'
          next.setAttribute('aria-hidden', mega.getAttribute('aria-hidden') || 'true')
          if (mega.classList.contains('is-active')) next.classList.add('is-active')
          mega.replaceWith(next)
        }
      }
      const mobile = header.querySelector('[data-hardware-mobile]')
      if (mobile) mobile.innerHTML = renderHardwareMobile(root)
      const agentsItem = SITE_NAV_ITEMS.find((item) => item.id === 'agents')
      if (agentsItem?.children?.length) {
        const agentsMega = header.querySelector('[data-mega-panel][data-mega-for="agents"]')
        if (agentsMega) {
          const wrap = document.createElement('div')
          wrap.innerHTML = renderVisualMega(agentsItem, root).trim()
          const next = wrap.firstElementChild
          if (next) {
            next.dataset.megaFor = 'agents'
            next.setAttribute('aria-hidden', agentsMega.getAttribute('aria-hidden') || 'true')
            if (agentsMega.classList.contains('is-active')) next.classList.add('is-active')
            agentsMega.replaceWith(next)
          }
        }
      }
    })
    .catch(() => {})
}
