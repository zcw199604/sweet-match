import { placeRegions } from '../fit-view.js'
import { framePoint, frameRect, toClient } from '../screen-frame.js'
import { createFx } from './fx.js'
import { legacySave } from './legacy.js'

export const inRect = (p, r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h

export function roundRect(ctx, x, y, w, h, radius) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(radius, w / 2, h / 2)))
}

export function text(ctx, label, x, y, {
  size = 14, color = '#fff5db', weight = 700, align = 'center', font = 'Manrope, system-ui, sans-serif',
} = {}) {
  ctx.font = `${weight} ${size}px ${font}`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(String(label), x, y)
}

export function store(game) {
  const key = `pao-arcade-${game}`
  return {
    get(parse) {
      try {
        const raw = localStorage.getItem(key)
        return raw === null ? legacySave(game, parse) : parse(JSON.parse(raw))
      } catch { return null }
    },
    set(value) {
      try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* 禁用存储仍能玩。 */ }
    },
  }
}

function node(tag, className, label) {
  const el = document.createElement(tag)
  if (className) el.className = className
  if (label) el.textContent = label
  return el
}

const MAX_SIDE = 4096
const deviceScale = () => Math.min(2, window.devicePixelRatio || 1)

export function canvasPixels(width, height, dpr) {
  const scale = Math.min(2, dpr, MAX_SIDE / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export const cacheRatio = (ratio) => Math.max(1, Math.ceil(ratio * 2 - 1e-6) / 2)
export const snapLine = (coordinate, ratio) => (Math.floor(coordinate * ratio) + .5) / ratio

export function canvasGame(wrap, { width, height, label, responsive, layers = false, portraitLayers = false, allowAmbient, onLayout }) {
  const canvas = node('canvas', 'solo-canvas')
  const overlay = node('div', 'solo-overlay')
  const context = canvas.getContext('2d')
  const base = layers ? node('canvas', 'solo-layer solo-static') : null
  const air = layers ? node('canvas', 'solo-layer solo-ambient') : null
  const baseContext = base?.getContext('2d')
  const airContext = air?.getContext('2d')
  for (const layer of [base, air]) if (layer) {
    layer.hidden = true
    layer.setAttribute('aria-hidden', 'true')
  }
  let staticPaints = 0, ambientPaints = 0, foregroundPaints = 0
  const stage = wrap.closest('.stage') ?? wrap
  let view = { width, height, layout: 'portrait', pixelRatio: 1, cssScale: 1, cacheRatio: 1, cacheWidth: width }
  let pendingRatio, pendingWidth, pendingAt = 0, densityTimer
  let geometryDirty = true
  let transform = { x: 0, y: 0, sx: 1, sy: 1 }
  let layerVersion = 0
  let foreground = true
  const full = () => document.body.classList.contains('game-full')
  const setAspect = () => {
    wrap.dataset.layout = view.layout
    wrap.style.setProperty('--ar', String(view.width / view.height))
    wrap.style.aspectRatio = `${view.width} / ${view.height}`
  }
  canvas.setAttribute('aria-label', label)
  overlay.hidden = true
  wrap.dataset.fit = ''
  setAspect()
  wrap.replaceChildren(canvas, ...[base, air].filter(Boolean), overlay)

  const useLayers = () => layers && (portraitLayers || view.layout === 'landscape')

  function geometry(now) {
    const isFull = full()
    const dpr = deviceScale()
    let box = frameRect(canvas)
    const container = frameRect(stage)
    const selected = responsive?.({ full: isFull, width: container.width, height: container.height, canvas: box }) ??
      { width, height, layout: 'portrait' }
    if (selected.width !== view.width || selected.height !== view.height || selected.layout !== view.layout) {
      const cacheWidth = selected.layout !== view.layout ? selected.width : view.cacheWidth
      view = { ...view, ...selected, cacheWidth }
      setAspect()
    }
    onLayout?.(view, isFull)
    box = frameRect(canvas)
    const cssW = box.width || view.width, cssH = box.height || view.height
    const pixels = canvasPixels(cssW, cssH, dpr)
    const p = placement({ width: cssW, height: cssH })
    const dx = pixels.width / cssW, dy = pixels.height / cssH
    transform = { x: p.x * dx, y: p.y * dy, sx: p.sx * dx, sy: p.sy * dy }
    canvas.classList.toggle('fit-active', isFull)
    wrap.classList.toggle('fit-active', isFull)
    const layered = useLayers()
    canvas.classList.toggle('solo-foreground', layered)
    if (canvas.width !== pixels.width) canvas.width = pixels.width
    if (canvas.height !== pixels.height) canvas.height = pixels.height
    for (const layer of [base, air]) if (layer) {
      layer.hidden = !layered
      // 光晕本来就是柔边，环境层无需占满高分屏像素预算。
      const scale = layer === air ? Math.min(1, 1.25 / dpr) : 1
      const w = layered ? Math.round(pixels.width * scale) : 0
      const h = layered ? Math.round(pixels.height * scale) : 0
      if (layer.width !== w) layer.width = w
      if (layer.height !== h) layer.height = h
    }
    layerVersion++
    view.cssScale = p.sx
    view.pixelRatio = Math.max(transform.sx, transform.sy)
    const next = cacheRatio(view.pixelRatio)
    const bucketWidth = responsive ? Math.round(view.width / 48) * 48 : view.width
    if (next !== pendingRatio || bucketWidth !== pendingWidth) {
      pendingRatio = next
      pendingWidth = bucketWidth
      pendingAt = now
      window.clearTimeout(densityTimer)
      if (next !== view.cacheRatio || bucketWidth !== view.cacheWidth) densityTimer = window.setTimeout(invalidate, 115)
    }
    if (now - pendingAt >= 110) {
      view.cacheRatio = pendingRatio
      view.cacheWidth = pendingWidth
    }
  }

  function placement(box) {
    if (!full()) return { x: 0, y: 0, sx: box.width / view.width, sy: box.height / view.height }
    const [p] = placeRegions([{ role: 'main', w: view.width, h: view.height }], box.width, box.height)
    return { x: p.x, y: p.y, sx: p.s, sy: p.s }
  }

  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const reduced = () => Boolean(media?.matches)
  const fx = createFx(reduced)
  const offs = []
  let alive = true
  let visible = true
  let raf = 0
  let ambient
  let ambientQueued = true
  let cardAmbient = false
  let idle
  let activeAt = performance.now()
  let toast, toastTimer
  const showing = () => alive && visible && !document.hidden
  const ambientAllowed = () => showing() && (allowAmbient?.() ?? true) && !reduced() && !fx.stats().degraded &&
    (overlay.hidden || cardAmbient) && !wrap.closest('[hidden], [aria-hidden="true"]') && performance.now() - activeAt < 30000

  function syncAmbient() {
    if (ambientAllowed()) {
      if (ambient === undefined) {
        ambientQueued = true
        ambient = window.setInterval(wakeAmbient, 50)
      }
    } else if (ambient !== undefined) {
      window.clearInterval(ambient)
      ambient = undefined
      clearAir()
      if (allowAmbient) wake()
    }
  }
  function wakeAmbient() {
    if (!baseContext || !useLayers()) return wake()
    ambientQueued = true
    if (!raf && showing()) raf = requestAnimationFrame(frame)
  }
  function wake() {
    foreground = true
    if (!raf && showing()) raf = requestAnimationFrame(frame)
  }
  function invalidate() {
    geometryDirty = true
    wake()
  }
  function frame(now) {
    raf = 0
    if (!showing()) return
    const start = performance.now()
    const relayout = geometryDirty
    if (relayout) {
      geometryDirty = false
      geometry(now)
    }
    const { width, height } = view
    const layered = baseContext && useLayers()
    if (layered && ambient !== undefined && (ambientQueued || relayout)) {
      ambientQueued = false
      setTransform(airContext, air.width / canvas.width, air.height / canvas.height)
      const needsForeground = shell.renderAmbient(airContext, now, view, layerVersion)
      foreground = foreground || needsForeground
      ambientPaints++
    }
    if (layered && !foreground) {
      fx.sample(performance.now() - start)
      syncAmbient()
      return
    }
    foreground = false
    foregroundPaints++
    const ctx = context
    if (layered && !relayout && shell.clearForeground) {
      setTransform(ctx)
      shell.clearForeground(ctx, view)
    } else {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      setTransform(ctx)
    }
    const more = shell.render(ctx, now, ambient !== undefined, view)
    if (toast && now < toast.until && !(view.layout === 'landscape' && toast.side)) {
      const w = Math.min(width - 24, toast.text.length * 14 + 24)
      roundRect(ctx, (width - w) / 2, height - 52, w, 28, 14)
      ctx.fillStyle = '#081f1bee'
      ctx.fill()
      text(ctx, toast.text, width / 2, height - 37, { size: 13, color: '#ffedb5' })
    }
    fx.sample(performance.now() - start)
    syncAmbient()
    if (more) wake()
  }
  function setTransform(ctx, dx = 1, dy = 1) {
    const { x, y, sx, sy } = transform
    ctx.setTransform(sx * dx, 0, 0, sy * dy, x * dx, y * dy)
  }
  function clearAir() {
    if (!airContext || !air.width) return
    airContext.setTransform(1, 0, 0, 1, 0, 0)
    airContext.clearRect(0, 0, air.width, air.height)
  }
  const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    syncAmbient()
    invalidate()
  }) : null
  observer?.observe(wrap)

  const shell = {
    canvas, fx, reduced,
    render: (_ctx, _now, _ambient, _view) => false,
    renderAmbient: (_ctx, _now, _view, _version) => false,
    clearForeground: undefined,
    get layerVersion() { return layerVersion },
    paintStatic(paint) {
      if (!baseContext || !useLayers()) return
      baseContext.setTransform(1, 0, 0, 1, 0, 0)
      baseContext.clearRect(0, 0, base.width, base.height)
      setTransform(baseContext)
      paint(baseContext)
      staticPaints++
    },
    get view() { return view },
    get cardOpen() { return !overlay.hidden },
    stats() { return { ...fx.stats(), staticPaints, ambientPaints, foregroundPaints, environmentRunning: ambient !== undefined } },
    wake,
    activity() {
      activeAt = performance.now()
      window.clearTimeout(idle)
      if (!reduced()) idle = window.setTimeout(() => { syncAmbient(); wake() }, 30000)
      syncAmbient()
      wake()
    },
    toast(message, duration = 1350, side) {
      toast = { text: message, until: performance.now() + duration, side }
      window.clearTimeout(toastTimer)
      toastTimer = window.setTimeout(() => { toast = null; wake() }, duration)
      wake()
    },
    sideNotice(now) { return toast && now < toast.until ? toast.side : null },
    clearToast() { toast = null; window.clearTimeout(toastTimer) },
    point(event) {
      const box = frameRect(canvas), p = placement(box)
      const { x, y } = framePoint(event.clientX, event.clientY)
      return { x: (x - box.left - p.x) / p.sx, y: (y - box.top - p.y) / p.sy }
    },
    page(x, y) {
      const box = frameRect(canvas), p = placement(box)
      return toClient(box.left + p.x + x * p.sx, box.top + p.y + y * p.sy)
    },
    on(type, handler, target = canvas) {
      target.addEventListener(type, handler)
      offs.push(() => target.removeEventListener(type, handler))
    },
    card({ title, result, best, detail, note, buttons, ornament, stamp, tone, keepAmbient = false }) {
      const box = node('div', 'solo-result')
      if (tone) box.dataset.tone = tone
      if (ornament) {
        const mark = node('span', 'solo-result-ornament', ornament)
        mark.setAttribute('aria-hidden', 'true')
        box.append(mark)
      }
      if (stamp) box.append(node('span', 'solo-result-stamp', stamp))
      box.setAttribute('role', 'group')
      box.setAttribute('aria-label', title)
      box.append(node('strong', 'solo-result-title', title), node('p', 'solo-result-score', result))
      if (detail) box.append(node('p', '', detail))
      box.append(node('p', '', best))
      const status = node('p', 'solo-result-note', note)
      status.setAttribute('role', 'status')
      box.append(status)
      const actions = node('div', 'solo-result-actions')
      for (const button of buttons) {
        const el = node('button', button.primary ? 'solo-primary' : '', button.label)
        el.type = 'button'
        el.addEventListener('click', () => { if (alive) button.action() })
        actions.append(el)
      }
      box.append(actions)
      overlay.replaceChildren(box)
      overlay.hidden = false
      cardAmbient = keepAmbient
      syncAmbient()
      return status
    },
    closeCard() { cardAmbient = false; overlay.hidden = true; overlay.replaceChildren() },
    destroy() {
      if (!alive) return
      alive = false
      observer?.disconnect()
      sizes?.disconnect()
      bodyWatch?.disconnect()
      resolutionQuery?.removeEventListener?.('change', resolutionChange)
      window.clearTimeout(densityTimer)
      window.clearTimeout(toastTimer)
      cancelAnimationFrame(raf)
      window.clearTimeout(idle)
      syncAmbient()
      fx.clear()
      offs.forEach((off) => off())
      for (const layer of [base, air]) if (layer) layer.width = layer.height = 0
      wrap.replaceChildren()
      delete wrap.dataset.fit
      delete wrap.dataset.layout
      wrap.classList.remove('fit-active')
      wrap.style.removeProperty('aspect-ratio')
      wrap.style.removeProperty('--ar')
    },
  }
  const visibility = () => { syncAmbient(); wake() }
  shell.on('visibilitychange', visibility, document)
  if (media?.addEventListener) shell.on('change', visibility, media)
  function resize() {
    geometryDirty = foreground = true
    if (!showing()) return
    if (raf) cancelAnimationFrame(raf)
    frame(performance.now())
  }
  const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
  sizes?.observe(stage)
  if (stage !== wrap) sizes?.observe(wrap)
  const bodyWatch = typeof MutationObserver === 'function' ? new MutationObserver(invalidate) : null
  bodyWatch?.observe(document.body, { attributes: true, attributeFilter: ['class'] })
  let resolutionQuery
  function resolutionChange() {
    resolutionQuery?.removeEventListener?.('change', resolutionChange)
    resolutionQuery = window.matchMedia?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
    resolutionQuery?.addEventListener?.('change', resolutionChange, { once: true })
    invalidate()
  }
  shell.on('resize', invalidate, window)
  shell.on('fullscreenchange', invalidate, document)
  resolutionChange()
  return shell
}
