/** Material Symbols 连字图标：字体未就绪前隐藏，避免网慢时露出 expand_more →「ex」等残字 */

const FAMILY = 'Material Symbols Outlined'
const READY_CLASS = 'icons-ready'

export function revealIconFont() {
  const root = document.documentElement
  if (root.classList.contains(READY_CLASS)) return

  const markReady = () => {
    root.classList.add(READY_CLASS)
  }

  if (!document.fonts?.load) {
    markReady()
    return
  }

  // 已缓存则立刻放行
  try {
    if (document.fonts.check(`24px "${FAMILY}"`)) {
      markReady()
      return
    }
  } catch {
    /* ignore */
  }

  Promise.race([
    document.fonts.load(`24px "${FAMILY}"`),
    new Promise((resolve) => window.setTimeout(resolve, 5000)),
  ])
    .then(markReady)
    .catch(markReady)
}
