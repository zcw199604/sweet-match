const portraitUrl = new URL('./art/scenes/klotski.webp', import.meta.url).href
const wideUrl = new URL('./art/scenes/klotski-wide.webp', import.meta.url).href
const masksOne = new URL('./art/sprites/masks-1.webp', import.meta.url).href
const masksTwo = new URL('./art/sprites/masks-2.webp', import.meta.url).href
import { GOAL, LEVELS, canMove, commit, createLevel, move, solved, stars, startDrag, undo } from '../klotski-core.js'
import { framePoint } from '../screen-frame.js'
import { loadImage } from './assets.js'
import { easeOut, mix, unit, vibrate } from './fx.js'
import { carvedPieces, loadScene, paintEmbers, paintGate, paintHud, paintPanels, paintScene, paintStamp, paintTitle, paintWalls, rolesFor, TITLE } from './klotskiArt.js'
import { COMPACT, PORTRAIT, klotskiLayout, responsiveKlotski } from './klotskiLayout.js'
import { devSolution, readKlotski } from './klotskiSave.js'
import { canvasGame, inRect, roundRect, store } from './kit.js'

const SAVE = store('klotski')
const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
const PENDING = '正在提交成绩……'
const OFFLINE = '榜单暂时连不上，成绩没有提交'
const INTRO = 505, STAMP_AT = 705, IMPACT_AT = 795, STAMP_HOLD = 350, TITLE_AT = 1175, CARD_AT = 2110
const INK_DUST = ['#3a211a', '#673f2c', '#916144', '#ae7850', '#e9c287']
const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

/**
 * @param {HTMLElement} wrap
 * @param {{ onHud?: (text: string) => void, onAnnounce?: (text: string) => void,
 * onResult?: (board: string, score: number) => Promise<string> }} [options]
 */
export function mountKlotski(wrap, { onHud = (_text) => {}, onAnnounce = (_text) => {}, onResult } = {}) {
  const frame = wrap.closest('#game')
  let fitted = false, alive = true, terminal = null
  const shell = canvasGame(wrap, {
    ...PORTRAIT,
    label: '华容道棋盘。方向键找棋块，回车或空格选中，再按方向键移动。Escape 取消选择，Z 撤销，R 重开。',
    layers: true, portraitLayers: true,
    allowAmbient: () => !terminal,
    responsive: (args) => responsiveKlotski({
      ...args, width: frame?.parentElement?.getBoundingClientRect().width || args.width,
    }, window.innerWidth, window.innerHeight),
    onLayout(view, full) {
      const top = Math.round(wrap.getBoundingClientRect().top + window.scrollY)
      if (!full && view.height === COMPACT) {
        const navigation = document.querySelector('nav[aria-label="主导航"]')?.getBoundingClientRect()
        const bottom = navigation?.height > 0 ? navigation.top : window.innerHeight
        const budget = Math.max(215, bottom - top - 7)
        wrap.style.width = `min(100%, ${Math.floor(budget * view.width / view.height)}px)`
        fitted = true
      } else if (fitted) {
        wrap.style.removeProperty('width')
        fitted = false
      }
      if (frame && !full && view.layout === 'landscape') {
        const value = `${top}px`
        if (frame.style.getPropertyValue('--klotski-board-top') !== value) frame.style.setProperty('--klotski-board-top', value)
      }
    },
  })
  const { canvas } = shell
  const court = document.createElement('canvas')
  court.className = 'solo-layer'
  court.setAttribute('aria-hidden', 'true')
  Object.assign(court.style, { right: 'auto', bottom: 'auto', borderRadius: '0', zIndex: '1' })
  wrap.insertBefore(court, wrap.querySelector('.solo-overlay'))
  const courtContext = court.getContext('2d')
  canvas.tabIndex = 0
  canvas.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight Enter Space Escape Z R')
  const loaded = SAVE.get(readKlotski)
  const progress = loaded ?? { state: createLevel(1), best: 0, records: {} }
  let { state } = progress
  let roles = rolesFor(state.blocks), g = klotskiLayout(shell.view)
  let drag, cursor = null, selected = null, motion, pressed, intro = -Infinity
  let gate = { from: 0, to: 0, at: 0 }
  let version = -1, art, scene, sceneLayout, offScene, baseDirty = true, hudDirty = true
  let artDirty = true, message = '', messageTimer
  let courtKey, courtBounds, patches = [], dust = [], holdWake
  const artworks = []
  const offMasks = [masksOne, masksTwo].map((url, i) => loadImage(url, (image) => {
    if (image.naturalWidth !== 1024 || image.naturalHeight !== 1024) return
    artworks[i] = image
    artDirty = true
    shell.wake()
  }))

  function save() {
    SAVE.set({
      version: 1, best: progress.best, records: progress.records, level: state.level, moves: state.moves,
      positions: state.blocks.map(({ id, r, c }) => drag?.id === id ? { r: drag.r, c: drag.c } : { r, c }),
      history: state.history,
    })
  }

  function publish() {
    onHud(`第 ${state.level} 关 ${state.name} · 步数 ${state.moves} · 最少 ${state.par} 步 · 已完成 ${progress.best} / ${LEVELS.length} 关`)
    hudDirty = true
    shell.wake()
  }

  function announce(id, status = '') {
    const b = state.blocks[id]
    if (b) onAnnounce(`${roles[id][1]}，第 ${b.r + 1} 行第 ${b.c + 1} 列${status ? '，' + status : ''}`)
  }

  function say(value) {
    window.clearTimeout(messageTimer)
    message = value
    hudDirty = true
    messageTimer = window.setTimeout(() => { message = ''; hudDirty = true; shell.wake() }, 1300)
    shell.wake()
  }

  function gateValue(now) {
    return shell.reduced() ? gate.to : mix(gate.from, gate.to, easeOut(unit((now - gate.at) / 470)))
  }

  function syncGate(now) {
    const { r, c } = state.blocks[0]
    const distance = Math.abs(GOAL.r - r) + Math.abs(GOAL.c - c)
    const to = distance === 0 ? 1 : distance === 1 ? .75 : distance === 2 && r >= 2 ? .34 : 0
    if (to !== gate.to) gate = { from: gateValue(now), to, at: now }
  }

  function activity() {
    intro = -Infinity
    shell.activity()
  }

  function dropCapture(id) {
    if (canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id)
  }

  function cancelDrag() {
    if (!drag) return
    const { pointerId, id, r, c } = drag
    drag = null
    state.blocks[id].r = r
    state.blocks[id].c = c
    dropCapture(pointerId)
    syncGate(performance.now())
    shell.wake()
  }

  function begin(level, resumed = null) {
    if (!alive) return
    const returnFocus = shell.cardOpen && wrap.contains(document.activeElement)
    cancelDrag()
    shell.closeCard()
    window.clearTimeout(messageTimer)
    window.clearTimeout(holdWake)
    state = resumed ?? createLevel(level)
    roles = rolesFor(state.blocks)
    terminal = motion = pressed = cursor = selected = null
    artDirty = true
    message = ''
    shell.fx.reset()
    dust = []
    gate = { from: 0, to: 0, at: 0 }
    const now = performance.now()
    syncGate(now)
    gate.from = gate.to
    intro = resumed || shell.reduced() ? -Infinity : now
    onAnnounce(`第 ${state.level} 关，${state.name}，最少 ${state.par} 步`)
    save()
    publish()
    if (returnFocus) canvas.focus({ preventScroll: true })
    if (solved(state)) {
      terminal = resultSnapshot(-Infinity, false, '本关成绩已保存')
      showResult()
    }
    shell.activity()
  }

  function resultSnapshot(now, record, note) {
    const { level, name, moves, par } = state
    return { level, name, moves, par, star: stars(state), best: progress.records[level], cleared: progress.best,
      at: now, record, note, node: null, dust: false, shownAt: null }
  }

  function showResult(skip = false) {
    const result = terminal
    if (!result || result.node) return
    window.clearTimeout(holdWake)
    if (skip) { shell.fx.clear(); dust = [] }
    const last = result.level === LEVELS.length
    const delta = result.moves - result.par
    const compare = delta > 0 ? `多 ${delta} 步` : delta < 0 ? `少 ${-delta} 步` : '达到最少步数'
    const focus = document.activeElement === canvas
    result.shownAt = skip || shell.reduced() || !Number.isFinite(result.at) ? null : performance.now()
    result.node = shell.card({
      title: TITLE, tone: 'won', ornament: '◆',
      stamp: last ? '全关告捷' : result.record ? '新纪录' : '',
      result: `${result.moves} 步 · ${'★'.repeat(result.star)}${'☆'.repeat(3 - result.star)}`,
      detail: `最少 ${result.par} 步 · ${compare}`,
      best: last ? '三十九关尽破，山河画卷终篇' : `本关最佳 ${result.best} 步 · 已完成 ${result.cleared} / 39 关`,
      note: result.note,
      buttons: [
        { label: last ? '再闯一遍' : '下一关', primary: true, action: () => begin(last ? 1 : result.level + 1) },
        { label: '重玩本关', action: () => begin(result.level) },
      ],
    })
    if (focus) wrap.querySelector('.solo-primary')?.focus({ preventScroll: true })
    shell.wake()
  }

  function win(now, touch) {
    if (terminal) return
    const { level, moves } = state
    const best = progress.records[level]
    const record = best === undefined || moves < best
    if (record) progress.records[level] = moves
    progress.best = Math.max(progress.best, level)
    const result = terminal = resultSnapshot(now, record, onResult ? PENDING : '')
    selected = cursor = motion = null
    intro = -Infinity
    window.clearTimeout(messageTimer)
    message = ''
    shell.fx.clear()
    dust = []
    syncGate(now)
    save()
    publish()
    onAnnounce(`${TITLE}，第 ${level} 关完成，用了 ${moves} 步，最少 ${result.par} 步`)
    if (onResult) {
      const notify = (note) => {
        if (!alive || terminal !== result) return
        result.note = note
        if (result.node) result.node.textContent = note
      }
      void onResult('klotski', level).then(notify, () => notify(OFFLINE))
    }
    if (shell.reduced()) showResult(true)
    vibrate(touch, 24)
  }

  function emitDust(id, now) {
    const b = g.block(state.blocks[id])
    scatter(b.x + b.w * .5, b.y + b.h * .85, 7, now, b.w * .46, .51)
  }

  function scatter(x, y, count, now, spread, intensity) {
    if (shell.reduced()) return
    shell.fx.juice(x, y, count, now, { pigment: INK_DUST, spread, intensity })
    const reach = 116 * intensity
    dust.push({ x: x - spread / 2 - reach - 6, y: y - reach * .8 - 6,
      w: spread + reach * 2 + 12, h: reach * 1.6 + 36, until: now + 680 })
  }

  function commitMove(start, now, touch) {
    if (!commit(state, start)) return false
    syncGate(now)
    if (solved(state)) win(now, touch)
    else {
      save()
      announce(start.id, `第 ${state.moves} 步`)
      publish()
      emitDust(start.id, now)
      vibrate(touch, 12)
    }
    return true
  }

  function undoLast() {
    if (!alive || terminal || drag) return
    activity()
    const last = state.history.at(-1)
    if (!last) { say('还没有可以撤销的步数'); onAnnounce('还没有可以撤销的步数'); return }
    const { r, c } = state.blocks[last.id]
    undo(state)
    const now = performance.now()
    motion = { id: last.id, r, c, at: now, duration: 205 }
    if (cursor !== null) cursor = last.id
    if (selected !== null) selected = last.id
    syncGate(now)
    save()
    publish()
    announce(last.id, `已撤销，当前 ${state.moves} 步`)
  }

  function nudge(id, dr, dc) {
    const first = startDrag(state, id), now = performance.now()
    if (!move(state, id, dr, dc)) {
      motion = { ...first, dr, dc, blocked: true, at: now, duration: 215 }
      say('这边被挡住了')
      announce(id, '这边被挡住了')
      return false
    }
    motion = { ...first, at: now, duration: 205 }
    return commitMove(first, now, false)
  }

  function seek(dr, dc) {
    const b = state.blocks[cursor ?? 0]
    let next = b.id, best = Infinity
    for (const other of state.blocks) {
      const rr = other.r + other.h / 2 - b.r - b.h / 2, cc = other.c + other.w / 2 - b.c - b.w / 2
      const forward = rr * dr + cc * dc
      if (forward <= 0) continue
      const distance = forward + Math.abs(rr * dc - cc * dr) * 3
      if (distance < best) { best = distance; next = other.id }
    }
    cursor = next
    announce(next)
  }

  shell.on('keydown', (event) => {
    if (!alive || !wrap.isConnected || wrap.offsetParent === null || event.defaultPrevented ||
      document.hidden || wrap.closest('[hidden], [aria-hidden="true"]')) return
    const active = document.activeElement
    if ((active && active !== document.body && active !== canvas) || event.target?.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(event.target?.tagName)) return
    if (shell.cardOpen || drag || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
    const arrow = Object.hasOwn(ARROWS, event.key), lower = event.key.toLowerCase()
    const confirm = event.key === 'Enter' || event.key === ' '
    if (terminal) {
      if ((confirm || lower === 'escape') && !terminal.node) { event.preventDefault(); showResult(true) }
      return
    }
    if (!arrow && !confirm && !['escape', 'z', 'r'].includes(lower)) return
    if (lower === 'escape' && cursor === null) return
    event.preventDefault()
    if (event.repeat && !arrow) return
    if (active === document.body) canvas.focus({ preventScroll: true })
    activity()
    if (lower === 'z') return undoLast()
    if (lower === 'r') return begin(state.level)
    if (lower === 'escape') {
      selected = null
      if (cursor !== null) announce(cursor, '取消选中')
    } else if (confirm) {
      cursor ??= 0
      selected = selected === cursor ? null : cursor
      announce(cursor, selected === null ? '取消选中' : '已选中，按方向键移动')
    } else {
      const [dr, dc] = ARROWS[event.key]
      const from = framePoint(0, 0), to = framePoint(dc, dr)
      if (selected === null) seek(to.y - from.y, to.x - from.x)
      else nudge(selected, to.y - from.y, to.x - from.x)
    }
  }, window)

  shell.on('blur', () => {
    if (selected === null && cursor === null) return
    selected = cursor = null
    shell.wake()
  })

  const blockAt = (p) => state.blocks.find((block) => inRect(p, g.block(block)))
  const buttonAt = (p) => g.tools.find((t) => inRect(p, t))
  function touchStart(event) {
    if (!event.cancelable || event.touches.length !== 1) return
    const p = shell.point(event.touches[0])
    if (blockAt(p) || buttonAt(p)) event.preventDefault()
  }
  canvas.addEventListener('touchstart', touchStart, { passive: false })

  shell.on('pointerdown', (event) => {
    if (!alive || event.isPrimary === false || event.button !== 0 || drag) return
    const p = shell.point(event)
    const button = buttonAt(p)
    if (terminal && button?.id !== 'restart') {
      if (!terminal.node && inRect(p, g.board)) showResult(true)
      return
    }
    event.preventDefault()
    canvas.focus({ preventScroll: true })
    cursor = selected = null
    activity()
    if (button) {
      if (button.id === 'restart') begin(state.level)
      else undoLast()
      if (!shell.reduced()) { pressed = { id: button.id, until: performance.now() + 78 }; hudDirty = true }
      return
    }
    const b = blockAt(p)
    if (!b) return
    const box = g.block(b)
    drag = { ...startDrag(state, b.id), pointerId: event.pointerId, point: p, gx: (p.x - box.x) / g.cell,
      gy: (p.y - box.y) / g.cell, dc: 0, dr: 0, blocked: false, touch: event.pointerType === 'touch' }
    motion = null
    announce(b.id, '已拿起')
    try { canvas.setPointerCapture?.(event.pointerId) } catch { /* 合成事件没有可捕获的指针。 */ }
  })

  function pull(p, now) {
    const b = state.blocks[drag.id], { board, cell } = g
    const tr = (p.y - board.y) / cell - drag.gy, tc = (p.x - board.x) / cell - drag.gx
    // 先按旧版顺序逐格走，指针残余位移只沿一条合法的轴绘制。
    for (let guard = 0; guard < 8; guard++) {
      const dr = Math.round(tr - b.r), dc = Math.round(tc - b.c)
      const vertical = [Math.sign(dr), 0], horizontal = [0, Math.sign(dc)]
      const order = Math.abs(tr - b.r) >= Math.abs(tc - b.c) ? [vertical, horizontal] : [horizontal, vertical]
      if (!order.some(([r, c]) => (r || c) && move(state, b.id, r, c))) break
    }
    const dr = tr - b.r, dc = tc - b.c
    const order = Math.abs(dr) >= Math.abs(dc) ? [[dr, 0], [0, dc]] : [[0, dc], [dr, 0]]
    const found = order.find(([r, c]) => (r || c) && canMove(state, b.id, Math.sign(r), Math.sign(c)))
    drag.dr = found ? Math.max(-.5, Math.min(.5, found[0])) : 0
    drag.dc = found ? Math.max(-.5, Math.min(.5, found[1])) : 0
    drag.blocked = !found && Math.max(Math.abs(dr), Math.abs(dc)) > .13
    drag.axis = Math.abs(dr) >= Math.abs(dc) ? 'y' : 'x'
    syncGate(now)
  }

  shell.on('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return
    const p = shell.point(event), now = performance.now()
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return
    // 补齐快拖掠过的短段；采样数有上限，窗口外的指针不会拖慢画面。
    const steps = Math.min(24, Math.max(1, Math.ceil(Math.hypot(p.x - drag.point.x, p.y - drag.point.y) / (g.cell * .35))))
    for (let i = 1; i <= steps; i++) pull({ x: mix(drag.point.x, p.x, i / steps), y: mix(drag.point.y, p.y, i / steps) }, now)
    drag.point = p
    shell.activity()
  }, window)

  function release(event) {
    if (!drag || event.pointerId !== drag.pointerId) return
    if (event.type !== 'pointerup') { cancelDrag(); return }
    const d = drag, now = performance.now()
    const p = shell.point(event)
    if (Number.isFinite(p.x) && Number.isFinite(p.y)) pull(p, now)
    drag = null
    dropCapture(d.pointerId)
    const { r, c } = state.blocks[d.id]
    motion = { id: d.id, r: r + d.dr, c: c + d.dc, at: now, duration: 180 }
    if (!commitMove(d, now, d.touch)) {
      if (d.blocked) { say('这边被挡住了'); announce(d.id, '这边被挡住了') }
      else announce(d.id, '已放下')
    }
    shell.wake()
  }

  shell.on('pointerup', release, window)
  shell.on('pointercancel', release, window)
  shell.on('lostpointercapture', release)
  shell.on('visibilitychange', () => {
    if (document.hidden) { cancelDrag(); save() }
  }, document)
  shell.on('pagehide', () => { cancelDrag(); save() }, window)

  function syncArt(view) {
    if (sceneLayout !== view.layout) {
      sceneLayout = view.layout
      scene = undefined
      offScene?.()
      offScene = loadScene(g.wide ? wideUrl : portraitUrl, (image) => {
        scene = image
        baseDirty = true
        shell.wake()
      })
      baseDirty = true
    }
    if (artDirty) {
      art?.dispose()
      art = carvedPieces(g.cell, view.pixelRatio, state.blocks, roles, artworks)
      artDirty = false
      courtKey = null
    }
    if (baseDirty) {
      shell.paintStatic((ctx) => {
        paintScene(ctx, view, g.wide, scene)
        paintWalls(ctx, g, view.pixelRatio)
        paintPanels(ctx, g, view.pixelRatio)
      })
      baseDirty = false
    }
  }

  function pose(b, now, calm) {
    let r = b.r, c = b.c, sx = 1, sy = 1, alpha = 1
    if (drag?.id === b.id) {
      r += drag.dr; c += drag.dc
      if (drag.blocked && !calm) {
        if (drag.axis === 'x') { sx = .935; sy = 1.025 }
        else { sy = .935; sx = 1.025 }
      }
    } else if (motion?.id === b.id) {
      const p = unit((now - motion.at) / (calm ? 100 : motion.duration))
      if (calm) alpha = .5 + .5 * p
      else if (motion.blocked) {
        const bump = Math.sin(p * Math.PI) * (1 - p)
        c += (motion.dc ?? 0) * bump * .052; r += (motion.dr ?? 0) * bump * .052
        if (motion.dc) sx -= bump * .14
        else sy -= bump * .14
      } else {
        r = mix(motion.r, r, easeOut(p))
        c = mix(motion.c, c, easeOut(p))
        sy += Math.sin(p * Math.PI * 4) * .024 * (1 - p)
      }
    }
    if (!calm && now < intro + INTRO) {
      const p = unit((now - intro - (b.r + b.c) * 32) / 245)
      r -= (1 - easeOut(p)) * .125
      alpha *= unit(p * 3)
    }
    return { ...g.block({ ...b, r, c }), sx, sy, alpha }
  }

  function drawBlock(ctx, b, now, calm, terminalAge, outlineOnly = false) {
    const { x, y, w, h, sx, sy, alpha } = pose(b, now, calm)
    let lift = 0, opacity = alpha
    if (terminal && b.id === 0 && !calm) {
      if (terminal.node || terminalAge >= 590) return
      const p = unit((terminalAge - 95) / 495)
      lift = g.cell * (2.45 * p ** 1.08)
      opacity *= 1 - unit((p - .61) / .39)
    }
    if (opacity <= 0) return
    const pad = g.cell * .15
    patch(x - pad, y + lift - pad, w + pad * 2, h + pad * 2)
    ctx.save()
    ctx.globalAlpha = opacity
    ctx.translate(x + w / 2, y + h / 2 + lift)
    ctx.scale(sx, sy)
    if (!outlineOnly) art.draw(ctx, b.id, -w / 2, -h / 2, w, h)
    if (!terminal && (cursor === b.id || drag?.id === b.id)) {
      const inset = g.cell * .042
      roundRect(ctx, -w / 2 + inset, -h / 2 + inset, w - inset * 2, h - inset * 2 - g.cell * .055, g.cell * .101)
      ctx.lineWidth = g.cell * .044; ctx.strokeStyle = '#2c160f'; ctx.stroke()
      ctx.lineWidth = g.cell * (selected === b.id ? .032 : .022)
      ctx.strokeStyle = drag?.blocked ? '#ffc080' : selected === b.id ? '#ffd57b' : '#fff4ce'
      if (cursor === b.id && selected !== b.id) ctx.setLineDash([g.cell * .072, g.cell * .045])
      ctx.stroke()
    }
    ctx.restore()
  }

  function patch(x, y, w, h) {
    const [fx, fy, fw, fh] = g.field
    const left = Math.max(fx, x - 1), top = Math.max(fy, y - 1)
    const right = Math.min(fx + fw, x + w + 1), bottom = Math.min(fy + fh, y + h + 1)
    if (right > left && bottom > top) patches.push({ x: left, y: top, w: right - left, h: bottom - top })
  }

  function fitCourt(ctx) {
    const { board: b, gate: exit, cell } = g
    const { a: sx, d: sy, e: ox, f: oy } = ctx.getTransform()
    const left = Math.floor((b.x - cell * .15) * sx + ox), top = Math.floor((b.y - cell * .16) * sy + oy)
    const right = Math.ceil((b.x + b.w + cell * .15) * sx + ox), bottom = Math.ceil((exit.y + exit.h + 4) * sy + oy)
    const w = right - left, h = bottom - top
    court.width = w
    court.height = h
    Object.assign(court.style, {
      left: `${100 * left / canvas.width}%`, top: `${100 * top / canvas.height}%`,
      width: `${100 * w / canvas.width}%`, height: `${100 * h / canvas.height}%`,
    })
    courtBounds = [sx, 0, 0, sy, ox - left, oy - top]
    courtKey = null
  }

  function paintCourt(animate, gateStill) {
    const steady = state.blocks.filter((b) => !animate.has(b.id))
    const key = steady.map(({ id, r, c }) => `${id}:${r}:${c}`).join('/') + '|' + gateStill
    if (key === courtKey) return
    courtKey = key
    const ctx = courtContext
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, court.width, court.height)
    ctx.setTransform(...courtBounds)
    if (gateStill !== null) paintGate(ctx, g, gateStill)
    for (const b of steady) {
      const { x, y, w, h } = g.block(b)
      art.draw(ctx, b.id, x, y, w, h)
    }
  }

  function spectacle(ctx, now, age, view) {
    const { board: b, gate: exit } = g
    const cx = view.width / 2, cy = b.y + b.h * .49
    if (age >= 250 && age < STAMP_AT && !terminal.dust) {
      terminal.dust = now
      scatter(exit.x + exit.w / 2, exit.y + 4, 42, now, exit.w * .89, 1.7)
    }
    if (age < STAMP_AT) return
    const impact = unit((age - STAMP_AT) / (IMPACT_AT - STAMP_AT)) ** 1.65
    const sealMove = easeOut(unit((age - IMPACT_AT - STAMP_HOLD) / 190))
    const bump = age >= IMPACT_AT ? Math.sin((age - IMPACT_AT) / 18) * Math.max(0, 1 - (age - IMPACT_AT) / 100) : 0
    const enter = easeOut(unit((age - TITLE_AT) / 170))
    const fade = terminal.shownAt === null ? 1 : 1 - unit((now - terminal.shownAt) / 150)
    if (enter > 0) {
      ctx.save()
      ctx.globalAlpha = fade * enter
      const radius = b.w * .65
      patch(cx - radius, cy - radius, radius * 2, radius * 2)
      const shade = ctx.createRadialGradient(cx, cy, radius * .09, cx, cy, radius)
      shade.addColorStop(0, '#28130cf0'); shade.addColorStop(.48, '#28130cba'); shade.addColorStop(1, '#28130c00')
      ctx.fillStyle = shade
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2)
      paintTitle(ctx, cx, cy, b.w * .215, enter)
      ctx.restore()
    }
    const s = g.cell * (mix(1.54, .41, sealMove) + .055 * bump)
    const x = cx + b.w * .352 * sealMove, y = cy + (b.w * .163 * sealMove) + bump * 2
    const spread = s * (1.5 - impact * .87)
    patch(x - spread, y - spread - s * .45 * (1 - impact), spread * 2, spread * 2 + s * .45 * (1 - impact))
    paintStamp(ctx, x, y, s, impact, fade * unit((age - STAMP_AT) / 42))
  }

  shell.clearForeground = () => { /* 分区内局部擦除。 */ }
  shell.renderAmbient = (ctx, now) => {
    if (!terminal) paintEmbers(ctx, g, now)
    return false
  }

  shell.render = (ctx, now, _ambient, view) => {
    if (version !== shell.layerVersion) {
      cancelDrag()
      version = shell.layerVersion
      g = klotskiLayout(view)
      fitCourt(ctx)
      patches = []
      artDirty = baseDirty = hudDirty = true
    }
    syncArt(view)
    const calm = shell.reduced()
    if (motion && now - motion.at >= (calm ? 100 : motion.duration)) motion = null
    if (pressed && now >= pressed.until) { pressed = null; hudDirty = true }
    const age = terminal ? now - terminal.at : 0
    if (terminal && !terminal.node && (calm || age >= CARD_AT)) showResult(calm)
    const introActive = !calm && now < intro + INTRO
    const inFlight = Boolean(terminal && !calm)
    const animate = new Set(introActive ? state.blocks.map((b) => b.id) : [])
    if (drag) animate.add(drag.id)
    if (motion) animate.add(motion.id)
    if (inFlight) animate.add(0)
    const open = terminal ? Math.max(gateValue(now), easeOut(unit(age / 175))) : gateValue(now)
    const gateMoving = open !== gate.to
    paintCourt(animate, gateMoving ? null : open)
    // 上一帧的局部擦除，棋盘和两侧面板留在各自的层上。
    const oldPatches = patches
    patches = []
    for (const { x, y, w, h } of oldPatches) ctx.clearRect(x, y, w, h)
    ctx.save()
    ctx.beginPath(); ctx.rect(...g.field); ctx.clip()
    if (gateMoving) {
      const { x, y, w, h } = g.gate
      patch(x, y, w, h + 3)
      paintGate(ctx, g, open)
    }
    for (const id of animate) {
      if (id !== drag?.id && id !== motion?.id) drawBlock(ctx, state.blocks[id], now, calm, age)
    }
    if (motion) drawBlock(ctx, state.blocks[motion.id], now, calm, age)
    if (drag) drawBlock(ctx, state.blocks[drag.id], now, calm, age)
    if (cursor !== null && !animate.has(cursor)) {
      drawBlock(ctx, state.blocks[cursor], now, calm, age, true)
    }
    const ending = !calm && terminal && (!terminal.node || (terminal.shownAt !== null && now - terminal.shownAt < 150))
    if (ending) spectacle(ctx, now, age, view)
    const dustTime = terminal?.dust ? now + (now - terminal.dust) * .65 : now
    dust = dust.filter(({ until }) => until > dustTime && !calm)
    let particles = false
    if (dust.length) {
      for (const { x, y, w, h } of dust) patch(x, y, w, h)
      particles = shell.fx.draw(ctx, dustTime)
    } else shell.fx.clear()
    ctx.restore()
    const hudAreas = g.wide ? [g.left, g.right] : [g.left, g.exitLabel, ...g.tools.map((t) => ({ ...t, h: t.h + 2 }))]
    if (hudDirty || (!g.wide && hudAreas.some((r) => oldPatches.some((p) => intersects(p, r)) ||
      patches.some((p) => intersects(p, r))))) {
      for (const { x, y, w, h } of hudAreas) ctx.clearRect(x - 1, y - 1, w + 2, h + 2)
      paintHud(ctx, g, state, progress.best, message, Boolean(terminal), pressed?.id)
      hudDirty = false
    }
    if (particles || motion || pressed || introActive || gateMoving) return true
    if (!ending) return false
    const nextBeat = age >= TITLE_AT + 190 && age < CARD_AT ? CARD_AT
      : age >= IMPACT_AT + 100 && age < IMPACT_AT + STAMP_HOLD ? IMPACT_AT + STAMP_HOLD : 0
    if (!nextBeat) return true
    // 印章和标题停住时保留画面，只在下一段开始时唤醒。
    window.clearTimeout(holdWake)
    holdWake = window.setTimeout(shell.wake, nextBeat - age)
    return false
  }

  const api = {
    board: 'klotski',
    restart: () => begin(state.level),
    undo: undoLast,
    destroy() {
      if (!alive) return
      cancelDrag()
      save()
      alive = false
      canvas.removeEventListener('touchstart', touchStart)
      terminal = null
      window.clearTimeout(messageTimer)
      window.clearTimeout(holdWake)
      offScene?.()
      for (const off of offMasks) off()
      art?.dispose()
      court.width = court.height = 0
      if (fitted) wrap.style.removeProperty('width')
      frame?.style.removeProperty('--klotski-board-top')
      shell.destroy()
    },
  }

  Object.defineProperties(api, {
    state: { get: () => state },
    fx: { get: () => ({ ...shell.stats(), ending: Boolean(terminal && !terminal.node), gate: gateValue(performance.now()),
      blocked: Boolean(drag?.blocked || motion?.blocked), cursor, selected }) },
    view: { get: () => ({ ...shell.view, cellCss: g.cell * shell.view.cssScale, grade: g.cell * shell.view.pixelRatio >= 75 ? 'fine' : 'standard',
      atlases: [Boolean(artworks[0]), Boolean(artworks[1])],
      regions: [{ x: 0, y: 0, w: shell.view.width, h: shell.view.height, role: 'main' }] }) },
  })
  Object.assign(api, {
    locate(id) {
      const t = id === 'exit' ? g.exitLabel : typeof id === 'string' ? g.tools.find((tool) => tool.id === id)
        : state.blocks[id] && g.block(state.blocks[id])
      return t && shell.page(t.x + t.w / 2, t.y + t.h / 2)
    },
    goto(level) {
      if (Number.isInteger(level) && level >= 1 && level <= LEVELS.length) begin(level)
    },
    finish(prepareLastMove = false) {
      if (!alive || terminal) return false
      cancelDrag()
      const now = performance.now(), path = devSolution(state)
      const last = prepareLastMove && path.pop()
      for (const [id, dr, dc] of path) {
        const start = startDrag(state, id)
        move(state, id, dr, dc)
        commit(state, start)
      }
      if (last) {
        syncGate(now)
        save()
        publish()
        shell.activity()
        return last
      }
      if (!solved(state)) return false
      shell.activity()
      win(now, false)
      return true
    },
  })

  begin(state.level, loaded?.state)
  return api
}
