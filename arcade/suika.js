import { advance, canDrop, clampX, createState, drop, isMoving, LEVELS, restoreState, SUIKA, TOP_LEVEL, WORLD } from '../suika-core.js'
import * as MANIFEST from './art/manifest.js'
import { loadImage } from './assets.js'
import { easeOut, mix, spring, unit, vibrate } from './fx.js'
import { canvasGame, store } from './kit.js'
import { beach, bubble, FRUITS, fruitPainter, glassBack, glassFront, PAL, suikaHud } from './suikaArt.js'

import { packSave, readSave } from './suikaSave.js'
import { scorePops, suikaTitle, watermelonShow } from './suikaEffects.js'

const H = 624
const W = 360
const WIDE = 998
const MID = (WORLD.left + WORLD.right) / 2
const END_TITLE_MS = 800
const END_MS = 1600
const CELEBRATE_MS = 1400
const BURST_MS = 1200
const SAVE = store('suika')
const PENDING = '正在提交成绩……'
const OFFLINE = '榜单暂时连不上，成绩没有提交'
const artUrl = (path) => new URL(`./art/${path}.webp`, import.meta.url).href
const manifestOf = (name) => MANIFEST[name.replace(/-(\w)/g, (_, c) => c.toUpperCase())]
const integer = (value) => Number.isSafeInteger(value) && value >= 0

function geometry(view) {
  const wide = view.layout === 'landscape'
  const scale = wide ? 1.22 : 1
  const x = (view.width - W * scale) / 2
  const panel = Math.min(166, Math.max(126, x - 12))
  const left = (x - panel) / 2
  return { wide, scale, x, y: wide ? -39 : 21 + (view.height - H) / 2, left, right: view.width - left - panel, panel, height: view.height }
}

/**
 * @param {HTMLElement} wrap
 * @param {{ onHud?: (text: string) => void, onNotice?: (text: string) => void,
 * onAnnounce?: (text: string) => void, onResult?: (board: string, score: number) => Promise<string> }} [options]
 */
export function mountSuika(wrap, { onHud = (_text) => {}, onNotice = (_text) => {}, onAnnounce = (_text) => {}, onResult } = {}) {
  const frame = wrap.closest('#game')
  const normalMaxWidth = wrap.style.maxWidth
  function fitCompact(view, full) {
    let max = normalMaxWidth
    if (!full && view.layout === 'portrait' && window.innerWidth <= 340 && window.innerHeight <= 600) {
      const top = wrap.getBoundingClientRect().top + window.scrollY
      // 只压缩小屏游戏区，给缸底和底座留在首屏的空间。
      max = `${Math.floor(Math.max(310, window.innerHeight - top - 6) * W / H)}px`
    }
    if (wrap.style.maxWidth !== max) wrap.style.maxWidth = max
  }
  const shell = canvasGame(wrap, {
    width: W, height: H, label: '合成西瓜游戏画布', layers: true, portraitLayers: true,
    allowAmbient: () => !paused && !terminal,
    onLayout(view, full) {
      fitCompact(view, full)
      if (!frame || full || view.layout !== 'landscape') return
      const top = `${Math.round(wrap.getBoundingClientRect().top + window.scrollY)}px`
      if (frame.style.getPropertyValue('--suika-board-top') !== top) frame.style.setProperty('--suika-board-top', top)
    },
    responsive: ({ full, width, canvas }) => {
      if (full) {
        const aspect = canvas.width / canvas.height
        if (!Number.isFinite(aspect) || aspect <= 0) return null
        if (aspect >= 1.31) return { width: H * aspect, height: H, layout: 'landscape' }
        const height = Math.max(H, W / aspect)
        return { width: height * aspect, height, layout: 'portrait' }
      }
      const room = frame?.parentElement?.getBoundingClientRect().width || width
      return room >= 595 && room >= (window.innerHeight - 190) * 1.05
        ? { width: window.innerHeight < 590 ? 1270 : WIDE, height: H, layout: 'landscape' } : null
    },
  })
  shell.canvas.tabIndex = 0
  const sprites = FRUITS.map(() => ({}))
  const offs = []
  const requestedLarge = new Set()
  let artRevision = 0
  function loadFruit(name, level, cell) {
    const base = `fruit-${name}${cell === 768 ? '-lg' : ''}`
    const manifest = manifestOf(base)
    if (!manifest) return   // 小水果没有大屏高清档
    const src = artUrl(`sprites/${base}`)
    const b = manifest?.body
    if (manifest.cell !== cell || manifest.cols !== 1 || manifest.names?.[0] !== name ||
      !b || ![b.x, b.y, b.r].every(Number.isFinite) || b.r <= 0 || b.x < b.r ||
      b.x + b.r > cell + .01 || b.y < 0 || b.y + b.r > cell + .01) return
    offs.push(loadImage(src, (image) => {
      if (image.naturalWidth !== cell || image.naturalHeight !== cell) return
      sprites[level][cell] = { image, body: b, cell }
      artRevision++
      shell.wake()
    }))
  }
  for (const [level, name] of FRUITS.entries()) loadFruit(name, level, 384)
  const fruit = fruitPainter(sprites, (level) => {
    if (requestedLarge.has(level)) return
    requestedLarge.add(level)
    loadFruit(FRUITS[level], level, 768)
  })
  function configureFruit(view, g) {
    // 按实际物理像素选图，小屏即使 DPR 高也只取普通档。
    const desktop = Math.min(window.innerWidth, window.innerHeight) >= 600
    fruit.configure(view.cacheRatio * g.scale, view.pixelRatio * g.scale, desktop)
  }
  let scene, sceneLayout, stopScene, staticKey
  let state, terminal, celebration, shake, mergedTop, celebrated
  let aim = MID, held = MID, pressed, touch = false
  let physics = 0, last = null, saveAt = 0, visible = true, paused = false, alive = true
  let lastHud = ''
  let dustAt = 0
  const motion = new Map()
  const merges = []
  const saved = SAVE.get(readSave)
  let best = saved?.best ?? 0
  const showing = () => alive && visible && !document.hidden && !wrap.closest('[hidden], [aria-hidden="true"]')
  const running = () => showing() && !paused && !state.over && (isMoving(state) || state.danger > 0)
  const persist = () => SAVE.set(packSave(state, best, mergedTop))

  function hud() {
    const value = `${state.score} 分 · 最高 ${best}`
    if (value !== lastHud) {
      lastHud = value
      onHud(value)
    }
  }

  function stopPhysics() {
    cancelAnimationFrame(physics)
    physics = 0
    last = null
  }
  function wakePhysics() {
    if (!physics && running()) physics = requestAnimationFrame(tick)
  }

  function reset(next = createState(), highest) {
    stopPhysics()
    state = next
    onAnnounce('')
    mergedTop = highest
    if (!integer(mergedTop) || mergedTop > TOP_LEVEL) mergedTop = state.top >= 5 ? state.top : null
    celebrated = state.watermelons > 0
    aim = held = MID
    pressed = terminal = celebration = null
    shake = null
    staticKey = undefined
    motion.clear()
    merges.length = 0
    saveAt = state.time
    shell.fx.reset()
    shell.closeCard()
    shell.activity()
    persist()
    hud()
    wakePhysics()
  }

  function submit(round, receive) {
    if (!onResult || round.score < 1) return
    const done = (value) => { if (alive) receive(value || OFFLINE) }
    try {
      void Promise.resolve(onResult(round.board, round.score)).then(done, () => done(OFFLINE))
    } catch {
      done(OFFLINE)
    }
  }

  function restart() {
    if (!alive) return
    const outgoing = !terminal && state.score > 0 ? { board: 'suika', score: state.score } : null
    best = Math.max(best, state.score)
    reset()
    const next = state
    if (outgoing) {
      onNotice(PENDING)
      submit(outgoing, (message) => { if (state === next && !terminal) onNotice(message) })
    } else onNotice('')
  }

  function card() {
    if (!terminal || shell.cardOpen) return
    const round = terminal
    round.node = shell.card({
      title: '玻璃缸装满啦！',
      result: round.score > 0 ? `${round.score} 分` : '本局没有得分',
      best: `本机最高 ${round.best} 分`,
      detail: `最大水果：${LEVELS[round.top].name} · 投下 ${round.drops} 个`,
      note: round.note,
      buttons: [{ label: '再来一局', action: restart, primary: true }],
      tone: 'lost',
    })
  }

  function finish(now) {
    if (terminal) return
    state.over = true
    best = Math.max(best, state.score)
    const round = terminal = {
      board: 'suika', score: state.score, best, top: state.top, drops: state.drops,
      fruits: [...state.fruits].sort((a, b) => a.y - b.y), at: now,
      note: state.score > 0 && onResult ? PENDING : '',
    }
    stopPhysics()
    pressed = null
    merges.length = 0
    shell.fx.clear()
    persist()
    hud()
    submit(round, (message) => {
      if (terminal !== round) return
      round.note = message
      if (round.node) round.node.textContent = message
    })
    if (shell.reduced()) card()
    else vibrate(touch, 22)
    shell.wake()
  }

  function consume(events, now, before) {
    for (const e of events) {
      if (e.type === 'over') {
        finish(now)
        continue
      }
      const burst = e.type === 'burst'
      const first = !burst && e.level === TOP_LEVEL && !celebrated
      if (!burst && e.level > (mergedTop ?? 0)) {
        mergedTop = e.level
        onAnnounce(`合成新的最高级水果：${LEVELS[e.level].name}`)
      }
      if (!shell.reduced()) {
        const from = e.from.map((id) => before.get(id)).filter(Boolean)
        if (merges.length >= 8) merges.shift()
        merges.push({ ...e, from, at: now })
        const color = PAL[e.level]
        const g = geometry(shell.view)
        shell.fx.juice(g.x + e.x * g.scale, g.y + e.y * g.scale, burst ? 82 : first ? 43 : 9 + e.level, now + (burst ? 0 : 92), {
          pigment: burst ? ['#ff526e', '#ff8f8a', '#83ec91', '#fff0a0'] : [color[0], color[1], color[2], '#fff5d3'],
          intensity: burst ? 3.1 : first ? 1.8 : 1 + e.level * .06,
        })
        if (burst || e.level >= 8) shake = { at: now, power: burst ? 4.6 : 2.2 }
        vibrate(touch, burst ? 20 : 13)
      }
      if (burst && !shell.reduced()) celebration = { at: now, x: e.x, y: e.y, burst: true }
      if (first) {
        celebrated = true
        if (!shell.reduced()) celebration = { at: now, x: e.x, y: e.y }
      }
    }
    if (events.length && !state.over) {
      best = Math.max(best, state.score)
      persist()
      hud()
    }
  }

  function simulate(seconds, now) {
    const before = new Map()
    for (const f of state.fruits) before.set(f.id, { x: f.x, y: f.y, level: f.level, vy: f.vy })
    const events = advance(state, seconds)
    const calm = shell.reduced()
    for (const f of state.fruits) {
      const prev = before.get(f.id)
      if (!prev || calm) continue
      const m = motion.get(f.id) ?? { angle: 0, at: -Infinity, impulse: 0 }
      m.angle = (m.angle + (f.x - prev.x) / f.r) % (Math.PI * 2)
      const impact = prev.vy - f.vy
      if (impact > 95) {
        m.at = now
        m.impulse = Math.min(.23, impact / 2050)
      }
      motion.set(f.id, m)
    }
    for (const e of events) for (const id of e.from ?? []) motion.delete(id)
    consume(events, now, before)
    if (!state.over && state.time - saveAt >= 3) {
      saveAt = state.time
      persist()
    }
    shell.wake()
  }

  function tick(now) {
    physics = 0
    if (!running()) { last = null; return }
    // 恢复的第一帧不补算隐藏或暂停期间的时间。
    if (last !== null) simulate(Math.min(.035, (now - last) / 1000), now)
    last = now
    if (running()) wakePhysics()
    else {
      last = null
      if (!state.over) persist()
    }
  }

  function release(x = aim) {
    if (!showing() || paused || shell.cardOpen || !canDrop(state)) return false
    const result = drop(state, x)
    if (!result.ok) return false
    onAnnounce(`投下${LEVELS[result.fruit.level].name}`)
    aim = clampX(state.current, aim)
    persist()
    if (!shell.reduced()) vibrate(touch, 10)
    shell.activity()
    wakePhysics()
    return true
  }

  function syncScene(view) {
    if (sceneLayout === view.layout) return
    sceneLayout = view.layout
    scene = undefined
    artRevision++
    stopScene?.()
    const key = view.layout === 'landscape' ? 'suika-wide' : 'suika'
    stopScene = loadImage(artUrl(`scenes/${key}`), (image) => { scene = image; artRevision++; shell.wake() })
  }

  function warning(ctx, seconds) {
    const label = `快满了 · ${seconds.toFixed(1)} 秒`
    const x = WORLD.right - 8, y = WORLD.line - 10
    ctx.save()
    ctx.font = '800 11px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#fffbeb'
    ctx.lineWidth = 3
    ctx.strokeText(label, x, y)
    ctx.fillStyle = '#9d2844'
    ctx.fillText(label, x, y)
    ctx.restore()
  }

  function fruitAt(ctx, f, x, y, now, options = {}) {
    const m = motion.get(f.id)
    const t = unit((now - (m?.at ?? -Infinity)) / 230)
    const squash = (m?.impulse ?? 0) * Math.sin(t * Math.PI * 3) * (1 - t) ** 2
    fruit.paint(ctx, f.level, x, y, {
      angle: m?.angle ?? 0, squash, afraid: state.danger > 0 && f.y - f.r < WORLD.line, ...options,
    })
  }

  function heldFruitSize(calm) {
    return calm ? 1 : .64 + .36 * spring(unit((SUIKA.cooldown - state.cooldown) / .3))
  }

  function playfield(ctx, now, ambient, calm) {
    if (!terminal) {
      const ready = canDrop(state)
      const near = state.danger > 0 || state.fruits.some((f) => f.age >= SUIKA.grace && f.y - f.r < WORLD.line + 21)
      ctx.save()
      ctx.setLineDash(near ? [8, 5] : [5, 7])
      ctx.lineWidth = near ? 2 : 1.25
      ctx.strokeStyle = near ? '#b82c45' : '#b14a5b75'
      ctx.globalAlpha = near && !calm ? .74 + .24 * Math.sin(now / 115) : 1
      ctx.beginPath()
      ctx.moveTo(WORLD.left + 2, WORLD.line)
      ctx.lineTo(WORLD.right - 2, WORLD.line)
      ctx.stroke()
      ctx.restore()
      if (ready && !paused) {
        const r = LEVELS[state.current].r
        let end = WORLD.floor - r
        for (const f of state.fruits) {
          const dx = aim - f.x
          const reach = r + f.r
          if (Math.abs(dx) < reach) end = Math.min(end, f.y - Math.sqrt(reach * reach - dx * dx))
        }
        ctx.save()
        ctx.setLineDash([3, 6])
        ctx.strokeStyle = state.current === 0 ? '#176476e8' : '#176476b5'
        ctx.lineWidth = state.current === 0 ? 1.8 : 1.5
        ctx.beginPath()
        ctx.moveTo(aim, WORLD.dropY + r + 5)
        ctx.lineTo(aim, Math.max(WORLD.dropY + r + 5, end))
        ctx.stroke()
        ctx.restore()
        if (end > WORLD.dropY + r + 8) bubble(ctx, aim, end, 3, '#286d84', .75)
      }
      if (!ambient || calm) fruit.paint(ctx, state.current, aim, WORLD.dropY, { size: heldFruitSize(calm) })
    }
    if (terminal && !calm) {
      const age = now - terminal.at
      for (const [index, f] of terminal.fruits.entries()) {
        const delay = index / Math.max(1, terminal.fruits.length - 1) * 475
        const p = (age - delay) / 310
        if (p <= 0) fruitAt(ctx, f, f.x, f.y, now)
        else if (p < 1) {
          const [base, light] = PAL[f.level]
          bubble(ctx, f.x, f.y - 19 * p, f.r * mix(.88, .59, p), base, 1 - p)
          if (terminal.fruits.length <= 60) bubble(ctx, f.x + f.r * .62, f.y - (f.r + 23) * p, f.r * .21, light, 1 - p)
        }
      }
    } else if (!terminal) {
      for (const f of state.fruits) {
        const effect = !calm && merges.find((m) => m.id === f.id)
        const age = effect ? now - effect.at : Infinity
        if (age < 92) continue
        const p = unit((age - 92) / 268)
        const pop = p < 1 ? .62 + .38 * easeOut(p) + .22 * Math.sin(p * 2 * Math.PI) * (1 - p) : 1
        fruitAt(ctx, f, f.x, f.y, now, { size: pop })
      }
      if (!calm) for (const e of merges) {
        const age = now - e.at
        if (age < 92) {
          const p = easeOut(unit(age / 92))
          for (const f of e.from) fruit.paint(ctx, f.level, mix(f.x, e.x, p), mix(f.y, e.y, p), { size: 1 - p * .32, alpha: 1 - p * .55 })
        }
        if (e.level >= 4 && age > 65 && age < 485) {
          const p = (age - 65) / 420
          ctx.save()
          ctx.globalAlpha = (1 - p) * .8
          ctx.lineWidth = 3 * (1 - p) + 1
          ctx.strokeStyle = PAL[e.level][1]
          ctx.beginPath()
          ctx.arc(e.x, e.y, LEVELS[e.level].r * (.72 + p * .55), 0, 2 * Math.PI)
          ctx.stroke()
          ctx.restore()
        }
      }
    }
    glassFront(ctx, WORLD)
    if (state.danger > 0 && !terminal) warning(ctx, Math.max(0, SUIKA.dangerTime - state.danger))
    if (!calm && merges.length) scorePops(ctx, merges, now, WORLD)
  }

  shell.clearForeground = (ctx, view) => {
    const g = geometry(view)
    ctx.clearRect(g.x - 124 * g.scale, 0, (W + 248) * g.scale, view.height)
  }
  // 环境层只扫过缸上方，空闲时前景接回静止的待落水果。
  shell.renderAmbient = (ctx, now, view, version) => {
    const g = geometry(view)
    configureFruit(view, g)
    const r = 54 * g.scale
    if (dustAt !== version) {
      ctx.clearRect(0, 0, view.width, view.height)
      dustAt = version
    }
    ctx.clearRect(g.x, Math.max(0, g.y + WORLD.dropY * g.scale - r), W * g.scale, 2 * r + 8)
    if (terminal || paused) return false
    held = mix(held, aim, .52)
    ctx.save()
    ctx.translate(g.x, g.y)
    ctx.scale(g.scale, g.scale)
    fruit.paint(ctx, state.current, held, WORLD.dropY + 1.8 * Math.sin(now / 240), {
      angle: Math.sin(now / 380) * .12, size: heldFruitSize(shell.reduced()),
    })
    ctx.restore()
    return false
  }

  shell.render = (ctx, now, ambient, view) => {
    const calm = shell.reduced()
    const g = geometry(view)
    syncScene(view)
    configureFruit(view, g)
    const currentKey = `${shell.layerVersion}/${view.cacheRatio}/${artRevision}/${state.score}/${best}/${state.next}/${mergedTop}/${state.watermelons}`
    if (currentKey !== staticKey) {
      staticKey = currentKey
      shell.paintStatic((base) => {
        beach(base, view.width, view.height, scene)
        base.save()
        base.translate(g.x, g.y)
        base.scale(g.scale, g.scale)
        glassBack(base, WORLD)
        base.restore()
        suikaHud(base, g, state, best, fruit, mergedTop)
      })
    }
    // 背景与 HUD 留在静态层，震动只挪动水果。
    const age = shake ? now - shake.at : Infinity
    const offset = !calm && age < 245 ? Math.sin(age / 14) * shake.power * (1 - age / 245) : 0
    ctx.save()
    ctx.translate(g.x + offset, g.y)
    ctx.scale(g.scale, g.scale)
    playfield(ctx, now, ambient && !paused, calm)
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.rect(g.x - 120 * g.scale, 0, (W + 240) * g.scale, view.height)
    ctx.clip()
    const particles = shell.fx.draw(ctx, now)
    ctx.restore()
    if (calm) merges.length = 0
    while (merges.length && now - merges[0].at >= 685) merges.shift()
    if (celebration) {
      const p = (now - celebration.at) / (celebration.burst ? BURST_MS : CELEBRATE_MS)
      if (calm || terminal || p >= 1) celebration = null
      else {
        ctx.save()
        ctx.translate(g.x, g.y)
        ctx.scale(g.scale, g.scale)
        watermelonShow(ctx, celebration, p, MID)
        ctx.restore()
      }
    }
    if (terminal && !shell.cardOpen) {
      const elapsed = now - terminal.at
      if (calm || elapsed >= END_MS) card()
      else if (elapsed >= END_TITLE_MS) {
        const p = unit((elapsed - END_TITLE_MS) / 235)
        suikaTitle(ctx, '玻璃缸装满啦！', view.width / 2, g.y + 309 * g.scale, 240 * g.scale, {
          alpha: unit(p * 6), scale: .65 + .35 * spring(p), turn: -.055,
        })
      }
    }
    return Boolean(particles || merges.length || celebration != null ||
      (terminal && !shell.cardOpen) || age < 245)
  }

  function syncVisibility() {
    if (!showing() || paused) {
      stopPhysics()
      pressed = null
      persist()
    } else wakePhysics()
  }
  const intersect = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    syncVisibility()
  }) : null
  intersect?.observe(wrap)
  const panelWatch = typeof MutationObserver === 'function' ? new MutationObserver(syncVisibility) : null
  for (let node = wrap; node && node !== document.body; node = node.parentElement) {
    panelWatch?.observe(node, { attributes: true, attributeFilter: ['hidden', 'aria-hidden'] })
  }
  shell.on('visibilitychange', syncVisibility, document)
  shell.on('pagehide', () => { stopPhysics(); persist() }, window)
  shell.on('pageshow', syncVisibility, window)

  function aimAt(x) {
    aim = clampX(state.current, x)
    shell.activity()
  }
  function pointerAim(event) {
    const g = geometry(shell.view)
    const p = shell.point(event)
    return { x: (p.x - g.x) / g.scale, y: (p.y - g.y) / g.scale }
  }
  shell.on('pointerdown', (event) => {
    if (event.button !== 0 || !showing() || shell.cardOpen) return
    const p = pointerAim(event)
    if (p.x < 14 || p.x > 346 || p.y < 46 || p.y > WORLD.floor + 20 || paused) return
    if (terminal) { card(); return }
    event.preventDefault()
    touch = event.pointerType === 'touch'
    pressed = event.pointerId
    shell.canvas.focus({ preventScroll: true })
    shell.canvas.setPointerCapture?.(event.pointerId)
    aimAt(p.x)
  })
  shell.on('pointermove', (event) => {
    if (terminal || paused || !showing()) return
    const p = pointerAim(event)
    if (pressed === event.pointerId || (event.pointerType === 'mouse' && p.x >= 14 && p.x <= 346 && p.y >= 46 && p.y <= WORLD.floor + 20)) aimAt(p.x)
  })
  shell.on('pointerup', (event) => {
    if (pressed === null || pressed !== event.pointerId) return
    pressed = null
    aimAt(pointerAim(event).x)
    release()
  })
  for (const type of ['pointercancel', 'lostpointercapture']) shell.on(type, () => { pressed = null })
  shell.on('keydown', (event) => {
    if (!wrap.isConnected || wrap.offsetParent === null) return
    const active = document.activeElement
    if (active && active !== document.body && !wrap.contains(active)) return
    if (!showing() || paused || shell.cardOpen || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey ||
      event.target?.closest?.('input, textarea, select, [contenteditable]')) return
    const key = event.key
    const left = key === 'ArrowLeft' || key.toLowerCase() === 'a'
    const right = key === 'ArrowRight' || key.toLowerCase() === 'd'
    const falling = [' ', 'Enter', 'ArrowDown', 's', 'S'].includes(key)
    if (!left && !right && !falling) return
    event.preventDefault()
    if (terminal) { card(); return }
    touch = false
    if (left || right) aimAt(aim + (left ? -12 : 12))
    else release()
  }, window)

  reset(saved?.state ?? createState(), saved?.mergedTop)
  const api = {
    board: 'suika',
    restart,
    destroy() {
      if (!alive) return
      persist()
      alive = false
      stopPhysics()
      intersect?.disconnect()
      panelWatch?.disconnect()
      for (const off of offs) off?.()
      stopScene?.()
      shell.destroy()
      fruit.destroy()
      wrap.style.maxWidth = normalMaxWidth
      frame?.style.removeProperty('--suika-board-top')
    },
  }
  return {
    ...api,
    get state() { return state },
    get fx() { return shell.stats() },
    get view() { return shell.view },
    locate(x = aim, y = WORLD.dropY) {
      const g = geometry(shell.view)
      return shell.page(g.x + x * g.scale, g.y + y * g.scale)
    },
    drop: release,
    pause(value = true) { paused = value; syncVisibility(); shell.activity() },
    advance(seconds) {
      for (let left = seconds; left > 0 && !state.over; left -= .05) simulate(Math.min(.05, left), performance.now())
    },
    load(fruits, extra = {}) {
      const next = restoreState({ fruits, ...extra })
      if (!next) return false
      reset(next, extra.mergedTop)
      return true
    },
    finish(score = state.score) {
      if (!integer(score) || terminal) return
      state.score = score
      finish(performance.now())
    },
  }
}
