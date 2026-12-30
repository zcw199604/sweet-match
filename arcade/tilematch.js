const portraitUrl = new URL('./art/scenes/tilematch.webp', import.meta.url).href
const wideUrl = new URL('./art/scenes/tilematch-wide.webp', import.meta.url).href
const food1 = new URL('./art/sprites/foods-1.webp', import.meta.url).href
const food2 = new URL('./art/sprites/foods-2.webp', import.meta.url).href
const food3 = new URL('./art/sprites/foods-3.webp', import.meta.url).href
const food4 = new URL('./art/sprites/foods-4.webp', import.meta.url).href
import { createLevel, findHint, isFree, outcome, pickTile, useOut, useUndo, useShuffle, SLOT } from '../sheep-core.js'
import { levelSeed } from '../kit-core.js'
import { framePoint } from '../screen-frame.js'
import { loadImage } from './assets.js'
import { easeOut, floatText, mix, spring, unit, vibrate } from './fx.js'
import { canvasGame, inRect, roundRect, store, text } from './kit.js'
import { basket, box, hud, mat, panels, scene, star, sunlight, tilePainter, trayArt, trayShake, victoryTitle } from './tilematchArt.js'
import { centre, FOODS, PORTRAIT, responsiveTilematch, tileAt, tileLayout, TOOLS } from './tilematchLayout.js'
import { MAX_LEVEL, parseTilematch } from './tilematchSave.js'

const SAVE = store('tilematch')
const URLS = [food1, food2, food3, food4]
const INTRO = 640, FLY = 215, MATCH = 560, SHUFFLE = 490, WIN = 1600, LOSE = 560
const PENDING = '正在提交成绩……'
const OFFLINE = '榜单暂时连不上，成绩没有提交'
const directions = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
const props = { out: useOut, undo: useUndo, shuffle: useShuffle }
const visibilitySelector = '[hidden], [aria-hidden="true"]'
function isCollapsed(wrap) {
  if (wrap.closest(visibilitySelector)) return true
  for (let node = wrap; node && node !== document.body; node = node.parentElement) {
    const style = window.getComputedStyle(node)
    if (style.display === 'none' || style.visibility === 'hidden') return true
  }
  return false
}
const seedFor = (level) => levelSeed('tilematch', level)
const order = (a, b) => a.z - b.z || a.y - b.y || a.x - b.x
const clockText = (ms) => {
  const seconds = Math.floor(ms / 1000), min = Math.floor(seconds / 60), tail = String(seconds % 60).padStart(2, '0')
  return min < 60 ? `${String(min).padStart(2, '0')}:${tail}` : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}:${tail}`
}
const resizeRect = (r, k) => ({ x: r.x + r.w * (1 - k) / 2, y: r.y + r.h * (1 - k) / 2, w: r.w * k, h: r.h * k })

function flight(from, to, p, lift = 0) {
  const e = easeOut(unit(p))
  return { x: mix(from.x, to.x, e), y: mix(from.y, to.y, e) - Math.sin(Math.PI * e) * lift,
    w: mix(from.w, to.w, e), h: mix(from.h, to.h, e) }
}

/**
 * @param {HTMLElement} wrap
 * @param {{ onHud?: (text: string) => void, onButtons?: (labels: Record<string, string | null>) => void,
 * onAnnounce?: (text: string) => void, onResult?: (board: string, score: number) => Promise<string> }} [options]
 */
export function mountTilematch(wrap, { onHud = (_text) => {}, onButtons = (_labels) => {}, onAnnounce = (_text) => {}, onResult } = {}) {
  const frame = wrap.closest('#game')
  let alive = true, pageAway = false, terminal = null
  let collapsed = false
  const shell = canvasGame(wrap, {
    ...PORTRAIT, layers: true, portraitLayers: true,
    label: '叠叠消棋盘。方向键选择可拿的牌，空格或回车拿牌，1 移出，2 撤回，3 洗牌，4 提示。',
    allowAmbient: () => !terminal && !collapsed && !pageAway,
    responsive(args) {
      const top = Math.max(0, Math.round(wrap.getBoundingClientRect().top + window.scrollY))
      return responsiveTilematch(args, frame?.parentElement?.getBoundingClientRect().width || args.width, top)
    },
    onLayout(view, full) {
      const top = Math.round(wrap.getBoundingClientRect().top + window.scrollY)
      if (!frame || full || view.layout !== 'landscape') return
      const value = top + 'px'
      if (frame.style.getPropertyValue('--tilematch-board-top') !== value) frame.style.setProperty('--tilematch-board-top', value)
    },
  })
  const { canvas } = shell
  canvas.tabIndex = 0
  canvas.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight Enter Space 1 2 3 4')
  const pile = document.createElement('canvas')
  pile.className = 'solo-layer tilematch-pile'
  pile.setAttribute('aria-hidden', 'true')
  wrap.insertBefore(pile, wrap.querySelector('.solo-overlay'))
  collapsed = isCollapsed(wrap)
  const pileCtx = pile.getContext('2d')
  const data = SAVE.get(parseTilematch)
  let state = data?.state ?? createLevel(1, seedFor(1))
  let g = tileLayout(shell.view, state), board = [], free = new Set(), stackTops = new Map()
  let best = data?.best ?? 0, elapsed = data?.elapsed ?? 0, anchor = null, clock, lastSecond = -1
  let layoutVersion = -1, airVersion = -1, painter, painterKey, sceneLayout, sceneImage, cancelScene
  const atlas = [], pendingAtlas = new Map(), dirt = []
  let atlasRevision = 0, pilePaints = 0, pileDirty = true, staticDirty = true, frontDirty = true, hudDirty = true
  let intro = data || shell.reduced() ? -Infinity : performance.now()
  let shuffleAt = -Infinity, previousTypes, pressed, hint, blocked, motion, cursor = null
  let touchTap = null
  let match = null, combo = 0, lastClear = -Infinity, urgentAt = -Infinity, notice = '', noticeTimer
  let backTray, trayKey, animBefore = false
  const time = (now = performance.now()) => Math.round(elapsed + (anchor === null ? 0 : now - anchor))
  const playing = () => alive && !terminal
  const save = () => SAVE.set({
    version: 1, state, best, elapsed: time(),
    result: terminal ? { status: terminal.status, record: terminal.record, note: terminal.note === PENDING ? '' : terminal.note } : null,
  })

  function rebuildBoard() {
    board = state.tiles.filter((t) => t.where === 'board').sort(order)
    free = new Set(board.filter((t) => isFree(state, t.id)).map((t) => t.id))
    stackTops = new Map(board.filter((t) => t.blind).map((t) => [t.stack, t.id]))
    if (cursor !== null && !free.has(cursor) && state.tiles[cursor]?.where !== 'held') cursor = null
    pileDirty = frontDirty = hudDirty = true
  }

  function publish() {
    onHud(`第 ${state.level} 关 · 剩 ${board.length} 张 · 托盘 ${state.slot.length}/7 · ${clockText(time())}`)
  }

  function syncClock() {
    const active = playing() && !document.hidden && !collapsed && !pageAway
    if (active && anchor === null) {
      anchor = performance.now()
      clock = window.setInterval(() => {
        const second = Math.floor(time() / 1000)
        if (second === lastSecond) return
        lastSecond = second
        hudDirty = true
        publish()
        if (second % 5 === 0) save()
        shell.wake()
      }, 250)
    } else if (!active && anchor !== null) {
      elapsed = time()
      anchor = null
      window.clearInterval(clock)
      clock = undefined
    }
  }

  function visibility() {
    if (!alive) return
    collapsed = isCollapsed(wrap)
    if (collapsed || pageAway || document.hidden) touchTap = null
    syncClock()
    save()
    shell.wake()
  }
  const watch = typeof MutationObserver === 'function' ? new MutationObserver(visibility) : null
  for (let parent = wrap; parent && parent !== document.body; parent = parent.parentElement) {
    watch?.observe(parent, { attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'class', 'style'] })
  }
  shell.on('visibilitychange', visibility, document)
  shell.on('pagehide', () => { pageAway = true; visibility() }, window)
  shell.on('pageshow', () => { pageAway = false; visibility() }, window)

  function resetFx(now) {
    touchTap = null
    cursor = null; pressed = hint = blocked = motion = match = previousTypes = null
    shuffleAt = urgentAt = lastClear = -Infinity; combo = 0
    window.clearTimeout(noticeTimer); notice = ''
    shell.fx.reset()
    shell.closeCard()
    intro = shell.reduced() ? -Infinity : now
    pileDirty = frontDirty = hudDirty = true
  }

  function begin(level, seed = seedFor(level)) {
    if (!alive || !Number.isInteger(level) || level < 1 || level > MAX_LEVEL) return
    const refocus = shell.cardOpen && wrap.contains(document.activeElement)
    window.clearInterval(clock)
    anchor = null; elapsed = 0; lastSecond = -1; terminal = null
    state = createLevel(level, seed)
    g = tileLayout(shell.view, state)
    resetFx(performance.now())
    rebuildBoard()
    if (refocus) canvas.focus({ preventScroll: true })
    onAnnounce('')
    syncClock(); save(); publish(); shell.activity()
  }

  const enabled = (id) => {
    if (terminal?.status === 'won') return false
    if (id === 'out') return state.props.out > 0 && state.slot.length > 0 && !state.held.length
    if (id === 'undo') return state.props.undo > 0 && Boolean(state.last)
    if (id === 'shuffle') return state.props.shuffle > 0 && !terminal
    return !terminal
  }

  function say(label, spoken = label) {
    notice = label
    onAnnounce(spoken)
    window.clearTimeout(noticeTimer)
    noticeTimer = window.setTimeout(() => {
      notice = ''; frontDirty = hudDirty = true; shell.wake()
    }, 1650)
    frontDirty = hudDirty = true
    shell.wake()
  }

  function showResult() {
    const card = terminal
    if (!card || card.node) return
    const won = card.status === 'won', refocus = document.activeElement === canvas
    const retry = { label: '重试本关', action: () => begin(card.level, card.seed), primary: !won }
    const rescue = enabled('out') ? 'out' : enabled('undo') ? 'undo' : null
    const buttons = won ? [
      { label: card.level < MAX_LEVEL ? '下一关' : '再玩一局', primary: true,
        action: () => card.level < MAX_LEVEL ? begin(card.level + 1) : begin(card.level, card.seed) },
      { ...retry, label: '重玩本关' },
    ] : rescue ? [retry, { label: rescue === 'out' ? '移出继续' : '撤回继续', action: () => tool(rescue) }] : [retry]
    card.node = shell.card({
      title: won ? '野餐开动！' : '再来一次', tone: card.status, ornament: won ? '✦' : '',
      stamp: card.record ? '新纪录' : '',
      result: won ? `第 ${card.level} 关通过` : '托盘装满啦',
      detail: won ? `${card.moves} 步 · ${clockText(card.elapsed)}` : '下一次，先凑齐一组再拿新食物。',
      best: card.best ? `最高通关：第 ${card.best} 关` : '最高通关：暂无',
      note: card.note,
      buttons,
    })
    if (refocus) card.node.parentElement.querySelector('.solo-primary')?.focus({ preventScroll: true })
    frontDirty = true
    shell.wake()
  }

  function finish(status, now, touch = false, restored = null) {
    if (terminal) return
    const won = status === 'won', record = restored?.record ?? (won && state.level > best)
    if (won) best = Math.max(best, state.level)
    const card = terminal = {
      status, record, best, level: state.level, seed: state.seed, moves: state.moves, elapsed: time(), at: now,
      note: restored?.note ?? (won && onResult ? PENDING : ''), node: null,
      foods: (match?.items.map(({ id }) => state.tiles[id].type) ?? state.tiles.slice(-3).map((t) => t.type)),
    }
    cursor = null; hint = blocked = null
    syncClock()
    if (!restored) {
      save(); publish()
      onAnnounce(won ? `第 ${card.level} 关通过，野餐开动！` : '托盘装满了，可以重新挑战。')
      if (won && onResult) {
        const update = (message) => {
          if (!alive || terminal !== card) return
          card.note = message
          save()
          if (card.node) card.node.textContent = message
        }
        void onResult('sheep', card.level).then(update, () => update(OFFLINE))
      }
    }
    if (won) vibrate(touch, 25)
    if (restored || shell.reduced()) showResult()
    frontDirty = hudDirty = true
    shell.wake()
  }

  function stopIntro() {
    if (intro === -Infinity) return
    intro = -Infinity
    pileDirty = frontDirty = true
  }

  function flushMotion() {
    if (shuffleAt !== -Infinity) { shuffleAt = -Infinity; previousTypes = null; pileDirty = true }
    if (blocked) { blocked = null; pileDirty = true }
    motion = match = null
    frontDirty = true
  }

  function tap(id, touch = false, keyboard = false) {
    if (!playing()) return false
    const t = state.tiles[id]
    if (!t || (t.where !== 'board' && t.where !== 'held')) return false
    stopIntro(); shell.activity()
    const now = performance.now(), from = g.where(t), before = state.slot.slice()
    flushMotion()
    const result = pickTile(state, id)
    if (!result.ok) {
      if (result.reason === 'covered') {
        blocked = { id, at: now }
        if (!shell.reduced()) pileDirty = true
        say('被压住啦', `${FOODS[t.type]}被压住了，先拿上层的牌。`)
      }
      return false
    }
    hint = null
    const calm = shell.reduced()
    const insertAt = before.findLastIndex((i) => state.tiles[i].type === t.type) + 1 || before.length
    const row = before.toSpliced(insertAt, 0, id)
    motion = { id, at: now, from, before, row, calm }
    if (result.cleared) {
      combo = now - lastClear < 2400 ? combo + 1 : 1
      lastClear = now
      if (!calm) {
        match = { at: now, items: result.cleared.map((i) => ({ id: i, index: row.indexOf(i) })), combo }
      }
    }
    if (state.slot.length === SLOT - 1 || state.slot.length === SLOT) urgentAt = now
    else urgentAt = -Infinity
    rebuildBoard()
    const status = outcome(state)
    if (status !== 'playing') finish(status, now, touch)
    else {
      if (keyboard) cursor ??= choices()[0] ?? null
      const next = keyboard && cursor !== null ? `当前选中${FOODS[state.tiles[cursor].type]}。` : ''
      save(); publish()
      onAnnounce(`${FOODS[t.type]}，${result.cleared ? '消掉三张，' : ''}托盘占用 ${state.slot.length} 格${state.slot.length === SLOT - 1 ? '，只剩一格' : ''}。${next}`)
      vibrate(touch, result.cleared ? 19 : 9)
    }
    return true
  }

  function tool(id) {
    if (!alive || !TOOLS.some(([k]) => k === id)) return
    stopIntro(); shell.activity()
    if (!enabled(id)) {
      if (!terminal) say(state.props[id] === 0 ? '本关已用完' : '现在用不了')
      return
    }
    const now = performance.now()
    pressed = { id, at: now }
    hudDirty = true
    if (id === 'hint') {
      const suggested = findHint(state)
      if (suggested !== null) {
        hint = { id: suggested, at: now }
        say('留意亮边牌', `建议拿${FOODS[state.tiles[suggested].type]}。`)
      }
      return
    }
    const before = id === 'shuffle' && !shell.reduced() ? state.tiles.map((t) => t.type) : null
    if (!props[id](state)) return
    flushMotion()
    hint = null
    if (before) { previousTypes = before; shuffleAt = now }
    if (terminal) {
      const refocus = wrap.contains(document.activeElement)
      terminal = null
      shell.closeCard()
      if (refocus) canvas.focus({ preventScroll: true })
    }
    if (state.slot.length < SLOT - 1) urgentAt = -Infinity
    rebuildBoard(); syncClock(); save(); publish()
    if (id === 'out') say('已移到上方', `已移出 ${state.held.length} 张牌，可以再拿回来。`)
    if (id === 'undo') say('已撤回', '已撤回上一次拿牌。')
    if (id === 'shuffle') say('重新排好了', '已洗牌，只有桌上图案交换了。')
  }

  function choices() {
    return [...free, ...state.held]
  }

  function moveCursor(key) {
    const ids = choices()
    if (!ids.length) return
    if (cursor === null) cursor = ids[0]
    else {
      const [dx, dy] = directions[key]
      const src = framePoint(0, 0), dst = framePoint(dx, dy)
      const vx = dst.x - src.x, vy = dst.y - src.y
      const origin = centre(g.where(state.tiles[cursor]))
      let candidate = cursor, distance = Infinity, wrapCandidate = cursor, edge = -Infinity
      for (const id of ids) {
        if (id === cursor) continue
        const p = centre(g.where(state.tiles[id])), x = p.x - origin.x, y = p.y - origin.y
        const forward = x * vx + y * vy, across = Math.abs(x * vy - y * vx)
        const cost = forward + across * 2.4
        if (forward > .01 && cost < distance) { candidate = id; distance = cost }
        const other = -forward - across * .20
        if (other > edge) { edge = other; wrapCandidate = id }
      }
      cursor = candidate === cursor ? wrapCandidate : candidate
    }
    const t = state.tiles[cursor]
    const rank = ids.indexOf(cursor) + 1
    onAnnounce(`${FOODS[t.type]}，${t.where === 'held' ? '移出区' : '牌堆'}，可拿，第 ${rank} 张，共 ${ids.length} 张。`)
    frontDirty = true
  }

  shell.on('keydown', (event) => {
    if (!wrap.isConnected || wrap.offsetParent === null || collapsed || document.hidden || shell.cardOpen ||
      event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return
    const active = document.activeElement
    if (active && active !== document.body && active !== canvas) return
    if (event.target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(event.target?.tagName)) return
    const k = event.key, select = k === 'Enter' || k === ' ', arrow = Object.hasOwn(directions, k), command = /^[1-4]$/.test(k)
    if (!select && !arrow && !command) return
    if (terminal) {
      if (select && !event.repeat) { event.preventDefault(); showResult() }
      return
    }
    event.preventDefault()
    if (event.repeat && !arrow) return
    stopIntro(); shell.activity()
    if (arrow) moveCursor(k)
    else if (command) tool(TOOLS[+k - 1][0])
    else {
      const id = cursor ?? choices()[0]
      if (id !== undefined) tap(id, false, true)
    }
  }, window)
  shell.on('blur', () => { if (cursor !== null) { cursor = null; frontDirty = true; shell.wake() } })
  function activatePointer(button, id, touch) {
    canvas.focus({ preventScroll: true })
    if (button) tool(button.id)
    else tap(id, touch)
  }

  shell.on('pointerdown', (event) => {
    if (event.button !== 0 || event.isPrimary === false) return
    const touch = event.pointerType === 'touch'
    touchTap = null
    if (cursor !== null) { cursor = null; frontDirty = true; shell.wake() }
    const p = shell.point(event)
    if (terminal) {
      if (!shell.cardOpen && (inRect(p, g.board) || inRect(p, g.tray))) {
        if (touch) touchTap = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, terminal }
        else showResult()
      }
      return
    }
    stopIntro(); shell.activity()
    const button = g.tools.find((t) => inRect(p, t))
    const id = button ? null : tileAt(g, state, board, p, free, 6 / shell.view.cssScale)
    if (!button && id === null) return
    if (touch) {
      touchTap = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, button, id }
      return
    }
    event.preventDefault()
    activatePointer(button, id, false)
  })

  const beyondTap = (event, start) => Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10
  function cancelTap(event) {
    if (touchTap?.pointerId === event.pointerId) touchTap = null
  }
  shell.on('pointermove', (event) => {
    if (touchTap && touchTap.pointerId === event.pointerId && beyondTap(event, touchTap)) touchTap = null
  }, window)
  shell.on('pointercancel', cancelTap, window)
  shell.on('lostpointercapture', cancelTap)
  shell.on('pointerup', (event) => {
    const start = touchTap
    if (!start || start.pointerId !== event.pointerId || event.isPrimary === false) return
    touchTap = null
    if (beyondTap(event, start) || shell.cardOpen) return
    if (start.terminal && terminal === start.terminal) showResult()
    else if (!start.terminal && playing()) activatePointer(start.button, start.id, true)
  }, window)

  function syncImages(view) {
    if (sceneLayout !== view.layout) {
      cancelScene?.()
      sceneLayout = view.layout
      sceneImage = null; staticDirty = true
      cancelScene = loadImage(g.wide ? wideUrl : portraitUrl, (image) => {
        sceneImage = image; staticDirty = true; shell.wake()
      })
    }
    const groups = new Set(state.tiles.map((t) => Math.floor(t.type / 4)))
    for (const [group, cancel] of pendingAtlas) if (!groups.has(group)) { cancel(); pendingAtlas.delete(group) }
    for (const group of groups) if (!atlas[group] && !pendingAtlas.has(group)) {
      pendingAtlas.set(group, loadImage(URLS[group], (image) => {
        if (image.naturalWidth !== 640 || image.naturalHeight !== 640) return
        pendingAtlas.delete(group)
        atlas[group] = image; atlasRevision++; shell.wake()
      }))
    }
  }

  const tone = (t) => t.blind && stackTops.get(t.stack) !== t.id ? 'back' : free.has(t.id) ? 'free' : 'covered'
  function syncPaint(ctx, view) {
    if (layoutVersion !== shell.layerVersion) {
      if (layoutVersion !== -1 && (g.w !== view.width || g.h !== view.height || g.wide !== (view.layout === 'landscape'))) {
        flushMotion(); hint = null
      }
      layoutVersion = shell.layerVersion
      g = tileLayout(view, state)
      const t = ctx.getTransform()
      const b = g.board, pad = 7
      const x = Math.max(0, Math.floor(t.e + (b.x - pad) * t.a))
      const y = Math.max(0, Math.floor(t.f + (b.y - pad) * t.d))
      const w = Math.max(1, Math.min(canvas.width, Math.ceil(t.e + (b.x + b.w + pad) * t.a)) - x)
      const h = Math.max(1, Math.min(canvas.height, Math.ceil(t.f + (b.y + b.h + pad) * t.d)) - y)
      if (pile.width !== w) pile.width = w
      if (pile.height !== h) pile.height = h
      pile.style.inset = `${y / canvas.height * 100}% auto auto ${x / canvas.width * 100}%`
      pile.style.width = `${w / canvas.width * 100}%`
      pile.style.height = `${h / canvas.height * 100}%`
      pileCtx.setTransform(t.a, t.b, t.c, t.d, t.e - x, t.f - y)
      pileDirty = staticDirty = frontDirty = hudDirty = true
    }
    syncImages(view)
    const size = Math.max(g.size, g.slotAt(0).w, g.wide ? 62 : 45)
    const key = `${Math.ceil(size * view.pixelRatio * 1.32)}/${atlasRevision}`
    if (key !== painterKey) {
      painterKey = key
      painter?.destroy()
      painter = tilePainter(size, view.pixelRatio, atlas)
      pileDirty = frontDirty = true
    }
    if (staticDirty) {
      shell.paintStatic((base) => { scene(base, view, sceneImage); mat(base, g, view.pixelRatio); panels(base, g) })
      staticDirty = false
    }
  }

  function pileLayer(animated) {
    if (!pileDirty) return
    pileCtx.save(); pileCtx.setTransform(1, 0, 0, 1, 0, 0)
    pileCtx.clearRect(0, 0, pile.width, pile.height); pileCtx.restore()
    if (!animated) {
      // 牌面不会随动效逐帧重画，只在规则、几何或素材变更后合成。
      for (const t of board) {
        if (blocked?.id === t.id && !shell.reduced()) continue
        painter.draw(pileCtx, t.type, g.rects[t.id], tone(t))
      }
    }
    pilePaints++
    pileDirty = false
  }

  function animatedPile(ctx, now, dropping, shuffling) {
    if (!dropping && !shuffling) return
    for (const t of board) {
      const r = g.rects[t.id]
      let box = r, type = t.type
      if (dropping) {
        const delay = Math.min(365, t.z * 31 + (t.y % 9) * 13)
        const p = unit((now - intro - delay) / 254)
        if (!p) continue
        box = { ...r, y: r.y - (1 - easeOut(p)) * Math.min(55, r.w * .67) }
        ctx.globalAlpha = unit(p * 4)
      } else {
        const p = unit((now - shuffleAt) / SHUFFLE), lift = Math.sin(p * Math.PI)
        const x = g.w / 2, y = g.board.y + g.board.h / 2
        const dx = r.x + r.w / 2 - x, dy = r.y + r.h / 2 - y
        const angle = lift * .51
        box = resizeRect({ ...r, x: mix(r.x, x - r.w / 2 + dx * Math.cos(angle) - dy * Math.sin(angle), lift * .9),
          y: mix(r.y, y - r.h / 2 + dy * Math.cos(angle) + dx * Math.sin(angle) - r.w * .5, lift * .77) }, 1 - .27 * lift)
        type = p < .5 ? previousTypes[t.id] : t.type
      }
      painter.draw(ctx, type, box, tone(t))
    }
    ctx.globalAlpha = 1
  }

  function ring(ctx, r, color, weight = 2) {
    roundRect(ctx, r.x + 2, r.y + 1, r.w - 4, r.h - 5, r.w * .18)
    ctx.lineWidth = weight + 2.3; ctx.strokeStyle = '#3e4b27'; ctx.stroke()
    ctx.lineWidth = weight; ctx.strokeStyle = color; ctx.stroke()
  }

  function drawTray(ctx, now) {
    const urgent = state.slot.length >= SLOT - 1, { x, y, w, h } = g.tray
    const density = shell.view.pixelRatio, key = `${w}/${h}/${density}/${urgent}`
    if (key !== trayKey) {
      if (!backTray) backTray = document.createElement('canvas')
      backTray.width = Math.ceil((w + 4) * density); backTray.height = Math.ceil((h + 8) * density)
      const c = backTray.getContext('2d')
      c.setTransform(density, 0, 0, density, -(x - 2) * density, -(y - 1) * density)
      trayArt(c, g, urgent)
      trayKey = key
    }
    const tip = terminal?.status === 'lost' && !terminal.node && !shell.reduced()
      ? .12 * Math.sin(Math.PI * unit((now - terminal.at) / LOSE)) : 0
    const shake = urgent && !shell.reduced() ? trayShake(now - urgentAt, true) : 0
    ctx.save()
    ctx.translate(x + w / 2 + shake, y + h / 2); ctx.rotate(tip); ctx.translate(-x - w / 2, -y - h / 2)
    ctx.drawImage(backTray, x - 2, y - 1, w + 4, h + 8)
    const age = motion ? now - motion.at : Infinity
    const flying = motion && age < (motion.calm ? 100 : FLY)
    const gathering = match && now - match.at < 440
    const row = flying && !motion.calm || gathering ? motion?.row ?? state.slot : state.slot
    for (const [index, id] of row.entries()) {
      if (gathering && match.items.some((t) => t.id === id) || flying && id === motion.id) continue
      const t = state.tiles[id]
      let r = g.slotAt(index)
      if (flying && !motion.calm) {
        const before = motion.before.indexOf(id)
        if (before >= 0) r = flight(g.slotAt(before), r, age / 174)
      } else if (match && !gathering) {
        const before = motion?.row.indexOf(id)
        if (before >= 0) r = flight(g.slotAt(before), r, (now - match.at - 440) / 120)
      }
      painter.draw(ctx, t.type, r)
    }
    if (flying && !(gathering && !motion.calm)) {
      const index = motion.calm ? state.slot.indexOf(motion.id) : row.indexOf(motion.id)
      if (index >= 0) {
        ctx.globalAlpha = motion.calm ? .4 + .6 * unit(age / 100) : 1
        const end = g.slotAt(index)
        const r = motion.calm ? end : flight(motion.from, end, age / FLY, Math.min(41, motion.from.w * .68))
        painter.draw(ctx, state.tiles[motion.id].type, r)
        ctx.globalAlpha = 1
      }
    }
    if (gathering) {
      const mAge = now - match.at, middle = match.items[1].index
      for (const { id, index } of match.items) {
        const start = g.slotAt(index), p = unit((mAge - FLY) / 110), pop = Math.sin(Math.PI * unit((mAge - 305) / 120))
        const r = index === middle ? start : flight(start, g.slotAt(middle), p * .65)
        r.y -= pop * r.h * .37
        const pose = id === motion?.id && flying ? flight(motion.from, start, age / FLY, Math.min(41, motion.from.w * .68)) : r
        ctx.globalAlpha = 1 - unit((mAge - 344) / 83)
        painter.draw(ctx, state.tiles[id].type, resizeRect(pose, 1 + pop * .16))
      }
    }
    ctx.restore()
    for (const [i, id] of state.held.entries()) painter.draw(ctx, state.tiles[id].type, g.heldAt(i))
    if (!g.wide && notice) {
      const x = g.held.x / 2
      box(ctx, x - 37, g.held.y + g.held.h / 2 - 10, 74, 20, 9, '#fff4d8', '#89754e')
      text(ctx, notice, x, g.held.y + g.held.h / 2, { color: '#4c512a', size: 11.5 })
    }
  }

  function drawMatch(ctx, now) {
    if (!match || shell.reduced()) return
    const { x, y } = centre(g.slotAt(match.items[1].index))
    const age = now - match.at, p = unit((age - 340) / 390)
    if (p <= 0 || p >= 1) return
    const n = (shell.stats().degraded ? 7 : 12) + Math.min(5, match.combo) * 2
    ctx.save()
    ctx.globalAlpha = 1 - p
    for (let i = 0; i < n; i++) {
      const a = i * 2.399, r = easeOut(p) * (14 + (i * 21 % 56))
      const xx = x + Math.cos(a) * r, yy = y - 17 + Math.sin(a) * r * .65 - p * 20
      star(ctx, xx, yy, (i % 4 + 2) * (1 - p * .5), i % 3 ? '#fff0a1' : '#fbc76d', '#936237', a + p * 3)
    }
    ctx.globalAlpha = 1
    const label = match.combo > 1 ? `连消 ×${match.combo}` : '三张消除'
    const center = Math.max(g.board.x + 55, Math.min(g.board.x + g.board.w - 55, x))
    floatText(ctx, label, center, g.tray.y - 4, p, 14 + Math.min(5, match.combo), '#fff2b1')
    ctx.restore()
  }

  function finale(ctx, age) {
    ctx.save()
    const { x, y, w, h } = g.board
    ctx.globalAlpha = .44 * easeOut(unit((age - 260) / 290))
    box(ctx, x, y, w, h, 14, '#5e6f3c')
    ctx.globalAlpha = 1
    if (age >= 760) {
      victoryTitle(ctx, g, age)
    } else if (age >= 260) {
      const p = unit((age - 260) / 500), cx = g.w / 2, cy = y + h * .65, s = Math.min(w / 246, h / 167, 1.40)
      ctx.globalAlpha = unit(p * 10) * (1 - unit((p - .91) / .09) * .55)
      const open = easeOut(unit(p * 4))
      basket(ctx, cx, cy, s, open)
      for (const [i, type] of terminal.foods.entries()) {
        const t = unit((p - .19 - i * .09) / .55)
        if (t >= 1) continue
        const b = Math.min(g.wide ? 62 : 45, 48 * s), bx = cx + (i - 1) * 65 * s * (1 - t)
        const by = cy + 8 * s - (14 + Math.sin(Math.PI * t) * 89) * s
        painter.draw(ctx, type, { x: bx - b / 2, y: by - b / 2, w: b, h: b })
      }
      basket(ctx, cx, cy, s, open, true)
    }
    ctx.restore()
  }

  shell.clearForeground = () => { /* 牌堆旁的读数和中间动效分别擦除。 */ }
  shell.renderAmbient = (ctx, now, view, version) => {
    if (version !== airVersion) { dirt.length = 0; airVersion = version }
    if (!terminal) sunlight(ctx, layoutVersion === version ? g : tileLayout(view, state), now, dirt)
    return false
  }
  shell.render = (ctx, now, _ambient, view) => {
    syncPaint(ctx, view)
    const calm = shell.reduced()
    if (intro !== -Infinity && (calm || now - intro >= INTRO)) stopIntro()
    if (shuffleAt !== -Infinity && (calm || now - shuffleAt >= SHUFFLE)) {
      shuffleAt = -Infinity; previousTypes = null; pileDirty = frontDirty = true
    }
    if (blocked && now - blocked.at >= 240) { blocked = null; pileDirty = frontDirty = true }
    if (motion && now - motion.at >= (motion.calm ? 100 : FLY) && (!match || now - match.at >= MATCH)) {
      motion = null; frontDirty = true
    }
    if (match && (calm || now - match.at >= 731)) { match = null; frontDirty = true }
    if (hint && now - hint.at >= 1800) { hint = null; frontDirty = true }
    if (pressed && (calm || now - pressed.at >= 75)) { pressed = null; hudDirty = true }
    const age = terminal ? now - terminal.at : 0
    if (terminal && !terminal.node && (calm || age >= (terminal.status === 'won' ? WIN : LOSE))) showResult()
    const dropping = intro !== -Infinity, shuffling = shuffleAt !== -Infinity
    pileLayer(dropping || shuffling)
    const ending = terminal && !terminal.node
    const active = Boolean(dropping || shuffling || motion || match || ending ||
      (!calm && (blocked || hint || (state.slot.length >= SLOT - 1 && now - urgentAt < 460))))
    if (active || frontDirty || animBefore) {
      animBefore = active; frontDirty = false
      const x = g.wide ? g.left.x + g.left.w + 2 : 0, end = g.wide ? g.right.x - 2 : g.w
      const y = g.wide ? 0 : g.board.y - 4, bottom = g.wide ? g.h : g.right.y - 5
      ctx.clearRect(x, y, end - x, bottom - y)
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, end - x, bottom - y); ctx.clip()
      animatedPile(ctx, now, dropping, shuffling)
      drawTray(ctx, now)
      if (blocked && !dropping && !shuffling) {
        const t = state.tiles[blocked.id], r = g.rects[t.id], p = unit((now - blocked.at) / 240)
        if (!calm) {
          painter.draw(ctx, t.type, { ...r, x: r.x + Math.sin(p * Math.PI * 6) * Math.min(4, r.w * .09) * (1 - p) }, tone(t))
        }
        ring(ctx, r, '#e69a7d')
        // 补画相交的上层牌，只让露出的牌边抖动。
        for (const upper of board) {
          const b = g.rects[upper.id]
          if (order(upper, t) > 0 && Math.abs(b.x - r.x) < r.w * 1.06 && Math.abs(b.y - r.y) < r.h * 1.06) {
            painter.draw(ctx, upper.type, b, tone(upper))
          }
        }
      }
      if (hint && !terminal) ring(ctx, g.where(state.tiles[hint.id]), '#ffe88b',
        calm ? 2.6 : 2.5 + .7 * Math.sin((now - hint.at) / 96))
      if (cursor !== null && !terminal) ring(ctx, g.where(state.tiles[cursor]), '#fff9e8', 1.8)
      if (!terminal?.node && (!terminal || age < 420)) drawMatch(ctx, now)
      if (ending && terminal.status === 'won') finale(ctx, age)
      ctx.restore()
    }
    if (hudDirty) {
      for (const p of [g.left, g.right]) ctx.clearRect(p.x, p.y, p.w, p.h)
      hud(ctx, g, state, board.length, enabled, pressed?.id, clockText(time(now)), notice)
      hudDirty = false
    }
    return active || Boolean(pressed)
  }

  rebuildBoard()
  if (data?.result) finish(data.result.status, performance.now(), false, data.result)
  onButtons({ hint: '提示' })
  syncClock(); save(); publish(); shell.activity()

  const api = {
    board: 'sheep',
    hint: () => tool('hint'),
    restart() { begin(state.level, state.seed) },
    destroy() {
      if (!alive) return
      alive = false
      syncClock(); save()
      watch?.disconnect()
      window.clearTimeout(noticeTimer)
      cancelScene?.()
      for (const cancel of pendingAtlas.values()) cancel()
      painter?.destroy()
      if (backTray) backTray.width = backTray.height = 0
      pile.width = pile.height = 0
      frame?.style.removeProperty('--tilematch-board-top')
      shell.destroy()
    },
  }
  Object.defineProperties(api, {
    state: { get: () => state },
    cursor: { get: () => cursor },
    elapsed: { get: () => time() },
    fx: { get: () => ({ ...shell.stats(), pilePaints, intro: intro !== -Infinity, ending: !!terminal && !terminal.node }) },
    view: { get: () => ({
      ...shell.view, tileCss: g.size * shell.view.cssScale, grade: g.size * shell.view.pixelRatio >= 75 ? 'fine' : 'standard',
      tileCachePixels: painter?.pixels,
      regions: [{ x: 0, y: 0, w: g.w, h: g.h, role: 'main' }],
    }) },
  })
  Object.assign(api, {
    locate(kind, index) {
      const rect = kind === 'tool' ? g.tools.find((t) => t.id === index)
        : kind === 'board' ? g.board : kind === 'slot' ? g.slotAt(index) : state.tiles[index] && g.where(state.tiles[index])
      if (!rect) return
      const { x, y } = centre(rect)
      return shell.page(x, y)
    },
    tap, tool, goto: begin,
    finish(status = 'won') {
      if (!playing() || !['won', 'lost'].includes(status)) return
      stopIntro(); flushMotion()
      if (status === 'won') {
        state.tiles.forEach((t) => { t.where = 'gone' })
        state.slot = []; state.held = []; state.last = null
      } else {
        // 用规则制造满盘，便于验证继续道具和终局存档。
        for (let seed = 1; seed <= 24 && outcome(state) !== 'lost'; seed++) {
          begin(Math.max(6, state.level), seed)
          stopIntro()
          while (outcome(state) === 'playing') {
            const t = state.tiles.find((t) => isFree(state, t.id) &&
              state.slot.filter((id) => state.tiles[id].type === t.type).length < 2)
            if (!t) break
            pickTile(state, t.id)
          }
        }
      }
      if (outcome(state) === status) { rebuildBoard(); finish(status, performance.now()) }
    },
  })
  return api
}
