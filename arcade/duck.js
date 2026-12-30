const portraitUrl = new URL('./art/scenes/duck.webp', import.meta.url).href
const landscapeUrl = new URL('./art/scenes/duck-wide.webp', import.meta.url).href
import { CROSS, DUCK, EMPTY, LEVELS, conflicts, covered, createGame, cycle, ducksOf, hintStep, isSolved, setMark, shapeOf } from '../duck-core.js'
import { duckSound } from './duckSound.js'
import { loadImage } from './assets.js'
import { easeOut, mix, spring, unit, vibrate } from './fx.js'
import { duckSprites, loadDuckAtlas, oval, paintScene, paintVictoryTitle, pill, platformCache } from './duckArt.js'
import { panelBase, panelHud, pondLayout } from './duckLayout.js'
import { canvasGame, inRect, roundRect, store, text } from './kit.js'

const W = 360, H = 594, COMPACT_H = 506, WIDE = 1040, WIDE_H = 600
const SAVE = store('duck')
const IDS = Object.keys(LEVELS)
const LONG = 350, DOUBLE = 320, INTRO = 540, DANCE = 565, SWIM_END = 1200, FINALE = SWIM_END + 800
const TAU = Math.PI * 2
const RULE = '点按循环 · 拖动打叉 · 右键或长按放鸭'
const CLASH = '有鸭子打架了：不能同一行、同一列、同一色，也不能相邻'
const MARKS = ['空格', '叉号', '鸭子']
const OFFLINE = '榜单暂时连不上，成绩没有提交'
const clockText = (seconds) => {
  const t = Math.floor(seconds)
  const tail = String(t % 60).padStart(2, '0')
  return t < 3600 ? String(Math.floor(t / 60)).padStart(2, '0') + ':' + tail
    : Math.floor(t / 3600) + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0') + ':' + tail
}
const scoreText = (ticks) => `${clockText(ticks / 10)}.${ticks % 10}`

function parseSave(data) {
  if (!data || !IDS.includes(data.level) || typeof data.auto !== 'boolean') return null
  const games = {}, best = {}
  for (const id of IDS) {
    const g = data.games?.[id], n = LEVELS[id].size
    const list = (a, length, max) => Array.isArray(a) && a.length === length &&
      a.every((v) => Number.isInteger(v) && v >= 0 && v <= max)
    if (g?.level === id && g.size === n && Number.isSafeInteger(g.seed) &&
      list(g.region, n * n, n - 1) && new Set(g.region).size === n &&
      list(g.solution, n, n - 1) && new Set(g.solution).size === n &&
      new Set(g.solution.map((c, r) => g.region[r * n + c])).size === n &&
      g.solution.every((c, r) => !r || Math.abs(c - g.solution[r - 1]) > 1) &&
      list(g.marks, n * n, DUCK) && Number.isFinite(g.elapsed) && g.elapsed >= 0 &&
      typeof g.hinted === 'boolean' && g.done === isSolved(g)) games[id] = g
    if (Number.isSafeInteger(data.best?.[id]) && data.best[id] > 0) best[id] = data.best[id]
  }
  return { level: data.level, games, best, auto: data.auto, sound: data.sound === true }
}

/**
 * @param {HTMLElement} wrap
 * @param {{ onHud?: (text: string) => void, onButtons?: (labels: Record<string, string | null>) => void,
 * onAnnounce?: (text: string) => void, onResult?: (board: string, score: number) => Promise<string> }} [options]
 */
export function mountDuck(wrap, { onHud = (_value) => {}, onButtons = (_labels) => {}, onAnnounce = (_text) => {}, onResult } = {}) {
  const frame = wrap.closest('#game')
  let compactWidth = ''
  const progress = SAVE.get(parseSave) ?? { level: 'easy', games: {}, best: {}, auto: true, sound: true }
  const sound = duckSound(progress.sound)
  const shell = canvasGame(wrap, {
    width: W, height: H, label: '数独鸭棋盘。方向键选格，空格循环，0 清格，1 打叉，2 放鸭，H 提示，Z 撤销。',
    layers: true, portraitLayers: true,
    onLayout(view, full) {
      const top = Math.round(wrap.getBoundingClientRect().top + window.scrollY)
      // 矮屏按画布实际顶边留预算，横版及全屏沿用舞台原尺寸。
      const available = Math.max(228, window.innerHeight - top - 8)
      const next = !full && view.layout === 'portrait' ? `min(100%, 392px, ${Math.floor(available * W / (view.compact ? COMPACT_H : H))}px)` : ''
      if (next !== compactWidth) { wrap.style.width = next; compactWidth = next }
      if (!frame || full || view.layout !== 'landscape') return
      const value = `${top}px`
      if (frame.style.getPropertyValue('--duck-board-top') !== value) frame.style.setProperty('--duck-board-top', value)
    },
    responsive({ full, width, canvas }) {
      if (full && canvas.width && canvas.height) {
        const aspect = canvas.width / canvas.height
        return aspect >= 1.16 ? { width: WIDE_H * aspect, height: WIDE_H, layout: 'landscape', compact: false }
          : { width: W, height: W / aspect, layout: 'portrait', compact: false }
      }
      const room = frame?.parentElement?.getBoundingClientRect().width || width
      const available = Math.max(240, window.innerHeight - 220)
      if (room < 625 || room < available * 1.06) {
        const compact = !full && window.innerWidth <= 360 && window.innerHeight <= 620
        return { width: W, height: compact ? COMPACT_H : H, layout: 'portrait', compact }
      }
      return { width: WIDE, height: WIDE_H, layout: 'landscape', compact: false }
    },
  })
  const { canvas } = shell
  canvas.tabIndex = 0
  let game = null, terminal = null, pending = null, loadTimer, worker, alive = true
  let clock, runningSince = null, playingClock = false
  let drag = null, lastTap = null, cursor = null
  let introAt = -Infinity, hint = null, notice = '', generation = 0
  let undo = [], ducks = [], bad = new Set(), seen = new Set(), fills = new Set()
  const effects = new Map(), waves = new Map(), cheers = new Map()
  let art, sprites, sceneImage, sceneLayout, offImage, artKey, artRevision = 0
  let atlas, spriteRatio
  const offAtlas = loadDuckAtlas((image) => {
    atlas = image
    spriteRatio = undefined
    artRevision++
    shell.wake()
  })
  let staticKey, panelKey, panelDirty = true, airVersion = -1, spreadFinale = false
  let lowFx = false
  const airDirty = []
  const currentLayout = () => pondLayout(shell.view, LEVELS[progress.level].size)
  let lay = currentLayout()
  const elapsed = () => (game?.elapsed ?? 0) + (runningSince === null ? 0 : (performance.now() - runningSince) / 1000)
  const playing = () => game && !game.done && !terminal
  const cancelDrag = () => { window.clearTimeout(drag?.timer); drag = null; lastTap = null }
  const cancelGeneration = () => {
    window.clearTimeout(loadTimer)
    worker?.terminate()
    worker = null
    pending = null
  }
  const announce = () => {
    const { label, size } = LEVELS[progress.level]
    const cell = cursor === null || !game ? '' : ` · 第 ${Math.floor(cursor / size) + 1} 行第 ${cursor % size + 1} 列，${MARKS[game.marks[cursor]]}`
    onHud(`${label} ${size}×${size} · ${game ? '用时 ' + clockText(elapsed()) : '出题中'}${cell}${hint ? ' · ' + hint.why : notice ? ' · ' + notice : ''}`)
  }

  function announceCell(i) {
    if (i == null || !game) return
    const n = game.size
    onAnnounce(`第 ${Math.floor(i / n) + 1} 行第 ${i % n + 1} 列，区域 ${game.region[i] + 1}，${MARKS[game.marks[i]]}，${bad.has(i) ? '有冲突' : '无冲突'}`)
  }

  function buttons() {
    onButtons({ level: '难度 · ' + LEVELS[progress.level].label, toggleSound: sound.on ? '关音效' : '开音效' })
  }

  function toggleSound() {
    if (!alive) return
    sound.on = progress.sound = !sound.on
    if (sound.on) { sound.unlock(); sound.play('place') }
    else sound.pause()
    buttons()
    storeProgress()
  }

  function storeProgress() {
    if (runningSince !== null) { game.elapsed = elapsed(); runningSince = performance.now() }
    SAVE.set(progress)
  }

  function tick() {
    announce()
    shell.wake()
  }

  function syncClock() {
    if (document.hidden || !playingClock || !playing()) {
      if (runningSince !== null) game.elapsed = elapsed()
      runningSince = null
      window.clearInterval(clock)
    } else if (runningSince === null) {
      runningSince = performance.now()
      clock = window.setInterval(tick, 1000)
    }
  }

  function syncMarks() {
    if (!game) { ducks = []; bad = new Set(); seen = new Set(); fills = new Set(); return }
    ducks = ducksOf(game)
    bad = conflicts(game)
    seen = progress.auto && !game.done ? covered(game) : new Set()
    const shape = shapeOf(game)
    fills = new Set(shape.units.filter(({ cells }) => cells.some((i) => game.marks[i] === DUCK && !bad.has(i))))
  }

  function load(level, fresh = false, seed) {
    if (!alive) return
    if (game) {
      playingClock = false
      syncClock()
      storeProgress()
    }
    cancelGeneration()
    cancelDrag()
    sound.stop()
    onAnnounce('')
    progress.level = level
    game = terminal = hint = cursor = null
    introAt = -Infinity
    notice = ''
    undo = []
    effects.clear()
    waves.clear()
    cheers.clear()
    syncMarks()
    shell.fx.reset()
    shell.closeCard()
    shell.clearToast()
    generation++
    lay = currentLayout()
    const old = progress.games[level]
    pending = { level, old: !fresh && old && !old.done ? old : null, seed: seed ?? Math.max(Date.now(), (old?.seed ?? 0) + 1) }
    buttons()
    storeProgress()
    announce()
    shell.activity()
  }

  function accept(next, request) {
    if (!alive || pending !== request) return
    cancelGeneration()
    game = progress.games[request.level] = next
    generation++
    playingClock = game.elapsed > 0 || game.marks.some(Boolean)
    syncClock()
    syncMarks()
    introAt = shell.reduced() ? -Infinity : performance.now()
    if (!request.old) sound.play('deal')
    storeProgress()
    tick()
  }

  function generate(request) {
    if (!alive || pending !== request) return
    if (request.old) return accept(request.old, request)
    const local = () => {
      if (!alive || pending !== request) return
      try { accept(createGame(request.level, request.seed), request) }
      catch {
        cancelGeneration()
        notice = '出题失败，请点「换一题」重试'
        announce()
        shell.wake()
      }
    }
    // 困难档在后台算；不支持 Worker 时也先让加载画面出一帧。
    if (request.level === 'hard' && typeof Worker === 'function') {
      try {
        worker = new Worker(new URL('./duckWorker.js', import.meta.url), { type: 'module' })
        worker.onmessage = ({ data }) => accept(data, request)
        worker.onerror = (event) => { event.preventDefault(); local() }
        worker.postMessage({ level: request.level, seed: request.seed })
        return
      } catch { worker?.terminate(); worker = null }
    }
    local()
  }

  function showResult() {
    const card = terminal
    if (!card || card.shown) return
    card.shown = true
    card.node = shell.card({
      title: '各就各位', tone: 'won', ornament: '❋',
      stamp: card.record ? '新纪录' : '',
      result: scoreText(card.ticks),
      detail: `${LEVELS[card.level].label} · ${card.size}×${card.size}`,
      best: card.best ? '个人最佳：' + scoreText(card.best) : '个人最佳：暂无',
      note: card.note,
      buttons: [
        { label: '再来一题', primary: true, action: () => load(card.level, true) },
        { label: '看看棋盘', action: () => { shell.closeCard(); canvas.focus({ preventScroll: true }); shell.wake() } },
      ],
    })
    const primary = /** @type {HTMLButtonElement | null} */ (wrap.querySelector('.solo-primary'))
    primary?.focus({ preventScroll: true })
    shell.wake()
  }

  function win(touch) {
    if (terminal) return
    syncClock()
    const ticks = Math.max(1, Math.round(game.elapsed * 10))
    const level = game.level, before = progress.best[level]
    const record = !game.hinted && (!before || ticks < before)
    if (record) progress.best[level] = ticks
    const card = terminal = {
      level, ticks, record, best: progress.best[level], at: performance.now(), shown: false,
      size: game.size, ducks: ducks.slice(),
      note: game.hinted ? '用过提示，这一题不计入榜单。' : onResult ? '正在提交成绩……' : '',
    }
    storeProgress()
    if (!game.hinted && onResult) {
      const notify = (label) => {
        if (!alive || terminal !== card) return
        card.note = label
        if (card.node) card.node.textContent = label
      }
      void onResult('duck-' + level, ticks).then(notify, () => notify(OFFLINE))
    }
    sound.play('win', { rows: game.size, step: .08, delay: .3 })
    vibrate(touch, 25)
    introAt = -Infinity
    effects.clear()
    waves.clear()
    cheers.clear()
    if (shell.reduced()) showResult()
    tick()
  }

  function addEffect(i, kind, at) {
    if (effects.size >= 12 && !effects.has(i)) effects.delete(effects.keys().next().value)
    effects.set(i, { kind, at })
  }

  function changed(before, items, touch = false) {
    const oldFills = fills
    const now = performance.now()
    syncMarks()
    const completed = [...fills].filter((group) => !oldFills.has(group))
    for (const group of completed) cheers.set(group.cells.find((i) => game.marks[i] === DUCK), now + 520)
    for (const i of cheers.keys()) if (game.marks[i] !== DUCK || bad.has(i)) cheers.delete(i)
    if (!shell.reduced()) {
      for (const i of items) {
        const mark = game.marks[i]
        if (mark === DUCK) {
          addEffect(i, 'drop', now)
          for (const j of bad) if (shapeOf(game).sees[i].includes(j)) addEffect(j, 'clash', now)
        } else if (before[i] === DUCK) addEffect(i, 'fly', now)
        else if (mark === CROSS) addEffect(i, 'stone', now)
        else effects.delete(i)
      }
      for (const group of completed) waves.set(group, now)
      for (const group of waves.keys()) if (!fills.has(group)) waves.delete(group)
    } else {
      for (const i of items) if (game.marks[i] !== EMPTY) addEffect(i, 'fade', now)
    }
    if (game.done) win(touch)
    else if (items.some((i) => game.marks[i] === DUCK)) vibrate(touch, 12)
  }

  function apply(i, value, group, touch = false) {
    if (!playing() || !Number.isInteger(i) || i < 0 || i >= game.marks.length) return
    if (game.marks[i] === value) return
    const before = game.marks.slice()
    playingClock = true
    syncClock()
    if (!setMark(game, i, value)) return
    group.push([i, before[i]])
    hint = null
    notice = ''
    changed(before, [i], touch)
    if (!game.done) {
      sound.play(value === DUCK ? 'place' : before[i] === DUCK ? 'pickup' : value === CROSS ? 'cross' : 'erase')
      if (value === DUCK && bad.has(i)) sound.play('clash', { delay: .3 })
    }
    shell.wake()
  }

  function commit(group) {
    announceCell(group.at(-1)?.[0] ?? cursor)
    if (group.length && !terminal) { undo.push(group); storeProgress() }
    tick()
  }

  function undoMove() {
    if (!playing()) return
    const group = undo.pop()
    if (!group) { notice = '没有可以撤销的操作'; tick(); return }
    const before = game.marks.slice()
    for (const [i, v] of [...group].reverse()) game.marks[i] = v
    hint = null
    notice = ''
    changed(before, [...new Set(group.map(([i]) => i))])
    sound.play('undo')
    announceCell(cursor ?? group[0][0])
    storeProgress()
    tick()
  }

  function tool(key) {
    if (!playing()) return
    introAt = -Infinity
    shell.activity()
    if (key === 'undo') return undoMove()
    if (key === 'auto') {
      sound.play('toggle')
      progress.auto = !progress.auto
      notice = progress.auto ? '自动标记已开启：浅点表示被排除的空位' : '自动标记已关闭'
      syncMarks(); storeProgress(); tick()
      return
    }
    const before = game.marks.slice()
    if (key === 'hint') {
      playingClock = true; syncClock()
      const step = hintStep(game)
      if (!step) return
      hint = { ...step, at: performance.now() }
      sound.play('hint')
      if (step.cells.some((i) => game.marks[i] === DUCK)) sound.play('place', { delay: .12 })
      changed(before, step.cells)
      commit(step.cells.map((i) => [i, before[i]]))
      return
    }
    const indices = before.flatMap((v, i) => v !== EMPTY ? [i] : [])
    hint = null
    notice = indices.length ? '棋盘已清空，可以撤销' : '棋盘已经是空的'
    if (indices.length) sound.play('clear')
    game.marks.fill(EMPTY)
    changed(before, indices)
    commit(indices.map((i) => [i, before[i]]))
  }

  function nextLevel() { sound.unlock(); load(IDS[(IDS.indexOf(progress.level) + 1) % IDS.length]) }

  shell.on('pointerdown', (event) => {
    if (event.isPrimary === false || (event.button !== 0 && event.button !== 2)) return
    const p = shell.point(event)
    const i = lay.cellAt(p)
    if (terminal) {
      if (i !== null && !terminal.shown) showResult()
      return
    }
    if (!playing()) return
    sound.unlock()
    shell.activity()
    introAt = -Infinity
    const button = lay.tools.find((rect) => inRect(p, rect))
    if (button) { tool(button.key); return }
    if (i === null || drag) return
    event.preventDefault()
    canvas.focus({ preventScroll: true })
    cursor = null
    const d = drag = { id: event.pointerId, start: i, last: i, from: p, point: p, group: [], right: event.button === 2, touch: event.pointerType === 'touch' }
    if (!d.right) {
      d.timer = window.setTimeout(() => {
        if (drag !== d || d.mode || !playing()) return
        d.long = true
        apply(i, game.marks[i] === DUCK ? EMPTY : DUCK, d.group, d.touch)
        announceCell(i)
        announce()
      }, LONG)
    }
    try { canvas.setPointerCapture?.(event.pointerId) } catch { /* 合成指针事件没有可捕获的触点。 */ }
  })

  function paint(d, i) {
    const cur = game.marks[i]
    if (d.mode === 'cross' && cur === EMPTY) apply(i, CROSS, d.group)
    if (d.mode === 'erase' && cur === CROSS) apply(i, EMPTY, d.group)
  }

  shell.on('pointermove', (event) => {
    const d = drag
    if (!d || event.pointerId !== d.id || d.right || d.long || !playing()) return
    const p = shell.point(event)
    if (!d.mode) {
      if (Math.hypot(p.x - d.from.x, p.y - d.from.y) < Math.max(6, lay.board.cell * .25)) return
      window.clearTimeout(d.timer)
      d.mode = game.marks[d.start] === CROSS ? 'erase' : 'cross'
      paint(d, d.start)
    }
    // 补齐两个采样点之间掠过的格，不因鼠标拖得快而漏格。
    const clamp = (v, edge, size) => Math.max(edge - 1, Math.min(edge + size + 1, v))
    p.x = clamp(p.x, lay.board.x, lay.board.size)
    p.y = clamp(p.y, lay.board.y, lay.board.size)
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - d.point.x, p.y - d.point.y) / (lay.board.cell / 3)))
    for (let j = 1; j <= steps; j++) {
      const at = lay.cellAt({ x: mix(d.point.x, p.x, j / steps), y: mix(d.point.y, p.y, j / steps) })
      if (at === null || at === d.last) continue
      d.last = at
      paint(d, at)
    }
    d.point = p
    shell.activity()
  })

  function endDrag(event) {
    const d = drag
    if (!d || event.pointerId !== d.id) return
    drag = null
    window.clearTimeout(d.timer)
    if (!d.mode && !d.long && event.type === 'pointerup' && playing()) {
      const i = d.start, cur = game.marks[i], now = performance.now()
      if (d.right) {
        lastTap = null
        apply(i, cur === DUCK ? EMPTY : DUCK, d.group)
      } else {
        const first = lastTap
        if (first?.i === i && now - first.at < DOUBLE && undo.at(-1) === first.group) {
          lastTap = null
          if (first.from !== DUCK) apply(i, cycle(cur), first.group, d.touch)
          if (!terminal) storeProgress()
          announceCell(i)
          tick()
          return
        }
        apply(i, cycle(cur), d.group, d.touch)
        lastTap = { i, at: now, from: cur, group: d.group }
      }
    }
    if (!d.group.length && !d.mode && event.type === 'pointerup') announceCell(d.start)
    commit(d.group)
  }

  shell.on('pointerup', endDrag, window)
  shell.on('pointercancel', endDrag, window)
  shell.on('lostpointercapture', endDrag)
  shell.on('contextmenu', (event) => event.preventDefault())
  shell.on('keydown', (event) => {
    if (!wrap.isConnected || wrap.offsetParent === null) return
    const active = document.activeElement
    if (active && active !== document.body && active !== canvas) return
    if (document.hidden || shell.cardOpen || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
    const key = event.key.toLowerCase()
    if (terminal) {
      if (!terminal.shown && (key === 'enter' || key === ' ')) { event.preventDefault(); showResult() }
      return
    }
    if (!playing() || drag) return
    const moves = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }
    const keys = { h: 'hint', z: 'undo', x: 'clear', a: 'auto' }
    if (!Object.hasOwn(moves, key) && !Object.hasOwn(keys, key) && !['0', '1', '2', ' ', 'enter', 'delete', 'backspace'].includes(key)) return
    event.preventDefault()
    sound.unlock()
    introAt = -Infinity
    shell.activity()
    if (Object.hasOwn(keys, key)) { if (!event.repeat) tool(keys[key]); return }
    const n = game.size, i = cursor ?? 0
    if (Object.hasOwn(moves, key)) {
      const [dx, dy] = moves[key]
      cursor = Math.max(0, Math.min(n - 1, Math.floor(i / n) + dy)) * n + Math.max(0, Math.min(n - 1, i % n + dx))
      announceCell(cursor)
      announce()
    } else if (!event.repeat) {
      cursor = i
      const group = []
      apply(i, key === '1' ? CROSS : key === '2' ? DUCK : ['0', 'delete', 'backspace'].includes(key) ? EMPTY : cycle(game.marks[i]), group)
      commit(group)
    }
  }, window)
  shell.on('visibilitychange', () => {
    if (document.hidden) sound.pause()
    if (document.hidden && drag) { const { group } = drag; cancelDrag(); commit(group) }
    syncClock()
    if (game) storeProgress()
  }, document)
  shell.on('pagehide', () => { sound.pause(); if (game) storeProgress() }, window)

  function syncArt(view) {
    if (sceneLayout !== view.layout) {
      sceneLayout = view.layout
      sceneImage = null
      offImage?.()
      offImage = loadImage(lay.wide ? landscapeUrl : portraitUrl, (image) => { sceneImage = image; artRevision++; shell.wake() })
    }
    // 缓存向上取半档；缩放过程中也不会把低密度缓存放大。
    const ratio = Math.ceil(view.pixelRatio * 2) / 2
    if (spriteRatio !== ratio) {
      spriteRatio = ratio
      sprites?.dispose()
      sprites = duckSprites(ratio, atlas)
    }
    const key = `${generation}/${lay.board.x}/${lay.board.y}/${lay.board.cell}/${ratio}`
    if (artKey === key) return
    artKey = key
    art?.dispose()
    art = game ? platformCache(game, lay.board, ratio) : null
  }

  function wave(ctx, x, y, radius, opacity, color, compress = .39) {
    if (radius <= 0 || opacity <= 0) return
    ctx.save()
    ctx.globalAlpha *= opacity
    ctx.beginPath()
    ctx.ellipse(x, y, radius, radius * compress, -.04, 0, TAU)
    ctx.lineWidth = Math.max(1, radius * .038)
    ctx.strokeStyle = color
    ctx.stroke()
    ctx.restore()
  }

  function splash(ctx, x, y, s, p, color, small = false) {
    const t = unit(p)
    if (t <= 0 || t === 1) return
    for (let i = 0; i < 2; i++) {
      const q = unit((t - i * .17) * 1.25)
      wave(ctx, x, y + s * .08, s * (.14 + q * (small ? .4 : .62)), (1 - q) * (t > i * .17 ? .9 : 0), color)
    }
    ctx.save()
    ctx.globalAlpha = (1 - t) ** 1.4
    const drops = small ? 4 : 7
    for (let i = 0; i < (lowFx ? Math.floor(drops / 2) : drops); i++) {
      const a = -.19 + i * 2.399, r = easeOut(t) * (.24 + i % 3 * .095) * s
      oval(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r * .28 - Math.sin(t * Math.PI) * s * .23,
        s * .027, s * .046 * (1 - t * .5), color, a)
    }
    ctx.restore()
  }

  function drawCross(ctx, x, y, s, p = 1) {
    const d = s * .117 * (.83 + .17 * spring(p))
    oval(ctx, x, y + s * .04, s * .22, s * .12, '#20546628')
    ctx.strokeStyle = '#31494b'; ctx.lineWidth = Math.max(1.7, s * .057); ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d)
    ctx.moveTo(x - d, y + d); ctx.lineTo(x + d, y - d)
    ctx.stroke()
  }

  function drawMarks(ctx, now) {
    const s = lay.board.cell
    const glowAge = hint ? now - hint.at : Infinity
    if (hint) {
      for (const i of hint.focus) {
        const { x, y } = lay.centre(i)
        const calm = shell.reduced() || glowAge > 2000
        const p = (glowAge % 680) / 680
        wave(ctx, x, y, s * (calm ? .34 : .25 + .17 * p), calm ? .85 : 1 - .63 * p, '#fff9dc', .84)
      }
    }
    for (const [group, at] of waves) {
      for (const [j, i] of group.cells.entries()) {
        const p = unit((now - at - j * Math.min(38, 200 / group.cells.length)) / 300)
        if (p <= 0 || p === 1) continue
        const { x, y } = lay.centre(i)
        ctx.save()
        ctx.globalAlpha = Math.sin(p * Math.PI) * .65
        pill(ctx, { x: x - s * .44, y: y - s * .44, w: s * .88, h: s * .88 }, '#ffffbc', '#fff9d8', s * .16)
        ctx.restore()
      }
    }
    for (let i = 0; i < game.marks.length; i++) {
      const mark = game.marks[i], fx = effects.get(i)
      if (!mark && !fx && !seen.has(i)) continue
      let { x, y } = lay.centre(i)
      const age = fx ? now - fx.at : Infinity
      ctx.save()
      if (fx?.kind === 'fade') ctx.globalAlpha = .45 + .55 * unit(age / 100)
      if (mark === CROSS && !terminal) {
        const p = fx?.kind === 'stone' ? unit(age / 175) : 1
        splash(ctx, x, y, s, age / 320, '#e4fffb', true)
        drawCross(ctx, x, y - s * .32 * (1 - p * p), s, p)
      } else if (mark === EMPTY && seen.has(i)) oval(ctx, x, y, s * .047, s * .047, '#2546577d')
      if (mark === DUCK) {
        const pose = bad.has(i) ? 'angry' : game.done || cheers.has(i) ? 'happy' : 'idle'
        if (bad.has(i)) {
          pill(ctx, { x: x - s * .42, y: y - s * .42, w: s * .84, h: s * .84 }, '#b72b3b28', '#a02a38', s * .16)
          if (fx && fx.kind !== 'fade') splash(ctx, x, y, s, (age - (fx.kind === 'drop' ? 110 : 0)) / 300, '#fa6870')
          if (age < 240) x += s * .066 * (1 - age / 240) * Math.sin(age / 12)
        }
        if (fx?.kind === 'drop') {
          if (!bad.has(i)) splash(ctx, x, y, s, (age - 122) / 348, '#ddfff9')
          const p = unit(age / 145)
          y -= s * .77 * (1 - p * p)
          const bump = Math.sin(Math.PI * unit((age - 120) / 110))
          ctx.translate(x, y); ctx.scale(1 + .12 * bump, 1 - .17 * bump)
          sprites.draw(ctx, 0, 0, s, p < .98 ? 'flap' : pose)
        } else sprites.draw(ctx, x, y, s, pose)
      } else if (fx?.kind === 'fly') {
        const p = unit(age / 280)
        ctx.globalAlpha *= 1 - p
        sprites.draw(ctx, x + s * .34 * p, y - s * .8 * easeOut(p), s, 'flap', 1 - .28 * p)
      }
      ctx.restore()
    }
    if (cursor !== null && playing()) {
      const { x, y } = lay.centre(cursor)
      roundRect(ctx, x - s * .44, y - s * .44, s * .88, s * .88, s * .14)
      ctx.lineWidth = 3; ctx.strokeStyle = '#fffceb'; ctx.stroke()
      ctx.lineWidth = 1.3; ctx.strokeStyle = '#174e54'; ctx.stroke()
    }
    if (drag && !drag.mode && !drag.long) {
      const { x, y } = lay.centre(drag.start)
      wave(ctx, x, y, s * .44, .8, '#fffce8', .91)
    }
  }

  function drawFinale(ctx, age, view) {
    const { board } = lay, { x: bx, y: by, cell: s, size } = board
    const cx = view.width / 2, cy = by + size * .53
    if (age < DANCE) {
      if (age < 280) {
        ctx.save()
        ctx.globalAlpha = 1 - unit(age / 280)
        game.marks.forEach((mark, i) => {
          if (mark !== CROSS) return
          const { x, y } = lay.centre(i)
          drawCross(ctx, x, y, s)
        })
        ctx.restore()
      }
      for (const [i, cell] of terminal.ducks.entries()) {
        const { x, y } = lay.centre(cell)
        const p = unit((age - i * 27) / 310), bounce = Math.sin(p * Math.PI)
        wave(ctx, x, y + s * .28, s * (.28 + p * .32), (1 - p) * bounce, '#f7fff5')
        sprites.draw(ctx, x, y - bounce * s * .52, s, p > 0 && p < .5 ? 'flap' : 'happy', 1 + .08 * bounce)
      }
      return
    }
    if (age < SWIM_END) {
      spreadFinale = true
      const t = unit((age - DANCE) / (SWIM_END - DANCE))
      const lane = lay.swimY
      for (const [i, cell] of terminal.ducks.entries()) {
        const from = lay.centre(cell), s2 = Math.min(s * .81, size * .75 / terminal.size)
        const p = easeOut(unit(t * 3.7))
        const lead = mix(bx + size * .23, view.width + terminal.size * s2 * .87, unit((t - .12) / .88))
        const x = mix(from.x, lead - i * s2 * .87, p)
        const y = mix(from.y, lane + Math.sin(t * 22 + i) * s2 * .1, p)
        wave(ctx, x - s2 * .28, y + s2 * .25, s2 * .57, .54, '#f2fff4')
        sprites.draw(ctx, x, y, s, 'happy', .8)
      }
      return
    }
    const t = unit((age - SWIM_END) / 245)
    paintVictoryTitle(ctx, cx, cy, Math.min(64, size * .147), t, scoreText(Math.floor(terminal.ticks * easeOut(t))))
  }

  shell.renderAmbient = (ctx, now, _view, version) => {
    if (version !== airVersion) { airVersion = version; airDirty.length = 0 }
    for (const rect of airDirty.splice(0)) ctx.clearRect(...rect)
    if (!game || terminal) return false
    const b = lay.board
    for (let i = 0; i < 7; i++) {
      const t = (now / (1800 + i * 270) + i * .263) % 1
      const x = b.x + b.size * (.05 + (i * 127 % 93) / 100) + Math.sin(t * TAU) * 3
      const y = b.y + (i % 2 ? b.size + 8 : -6)
      const r = 8 + t * b.size * .042
      wave(ctx, x, y, r, Math.sin(t * Math.PI) * .48, '#e0ffff', .21)
      airDirty.push([x - r - 3, y - r * .25 - 3, r * 2 + 6, r * .5 + 6])
    }
    return false
  }

  function fieldInk() {
    const { board: b } = lay
    const padding = b.cell * .88 + 5
    const x = lay.wide ? lay.left.x + lay.left.w + 4 : 0
    const right = lay.wide ? lay.right.x - 4 : shell.view.width
    const y = lay.wide ? Math.max(0, b.y - padding) : lay.left.y + lay.left.h + 1
    const bottom = lay.wide ? b.y + b.size + padding : lay.right.y - 1
    return [x, y, right - x, bottom - y]
  }

  shell.clearForeground = (ctx, view) => {
    ctx.clearRect(...fieldInk())
    if (spreadFinale) {
      const cell = lay.board.cell
      ctx.clearRect(0, lay.board.y, view.width, lay.swimY - lay.board.y + cell)
      panelDirty = true
      spreadFinale = false
    }
  }

  shell.render = (ctx, now, _ambient, view) => {
    if (pending && !pending.scheduled) {
      const request = pending
      request.scheduled = true
      loadTimer = window.setTimeout(() => generate(request), 32)
    }
    lay = currentLayout()
    syncArt(view)
    lowFx = shell.stats().degraded
    const calm = shell.reduced()
    const reveal = calm ? 1 : unit((now - introAt) / INTRO)
    const baseKey = `${shell.layerVersion}/${artRevision}/${artKey}/${reveal === 1}`
    if (baseKey !== staticKey) {
      staticKey = baseKey
      panelDirty = true
      shell.paintStatic((base) => {
        paintScene(base, view, sceneImage)
        if (reveal === 1) art?.draw(base)
        panelBase(base, lay, sprites)
      })
    }
    if (reveal < 1) art?.draw(ctx, reveal)
    if (!game) {
      const cx = view.width / 2, cy = view.height / 2
      pill(ctx, { x: cx - 113, y: cy - 64, w: 226, h: 128 }, '#f7fdf0', '#6bb4ac', 22)
      sprites.draw(ctx, cx, cy - 20, 62, 'happy')
      text(ctx, pending ? '正在布置池塘…' : '出题失败', cx, cy + 23, { size: 18, color: '#215c5a', weight: 900 })
      text(ctx, pending ? '把彩色浮台拼在一起' : '请点「换一题」重试', cx, cy + 44, { size: 12, color: '#366761' })
    } else {
      const winAge = terminal ? now - terminal.at : 0
      if (terminal && !terminal.shown && (calm || winAge >= FINALE)) showResult()
      for (const [i, fx] of effects) {
        const life = { drop: 470, stone: 320, fly: 280, clash: 300, fade: 100 }[fx.kind]
        if (now - fx.at >= life || (calm && fx.kind !== 'fade')) effects.delete(i)
      }
      for (const [group, at] of waves) if (now - at >= 500 || calm) waves.delete(group)
      for (const [i, until] of cheers) if (now >= until) cheers.delete(i)
      if (terminal && !terminal.shown && winAge >= DANCE && winAge < SWIM_END) drawFinale(ctx, winAge, view)
      else if (reveal > .1) {
        ctx.save()
        ctx.beginPath(); ctx.rect(...fieldInk()); ctx.clip()
        if (terminal && !terminal.shown) drawFinale(ctx, winAge, view)
        else drawMarks(ctx, now)
        ctx.restore()
      }
    }
    const message = terminal ? '鸭子们都就位啦！'
      : hint?.why ?? (bad.size ? CLASH : notice || RULE)
    const shownTime = clockText(elapsed())
    const hud = {
      title: `${LEVELS[progress.level].label} · ${LEVELS[progress.level].size}×${LEVELS[progress.level].size}`,
      clock: shownTime, count: `${ducks.length}/${LEVELS[progress.level].size}`,
      bad: bad.size, message, usedHint: Boolean(hint), canUndo: undo.length > 0,
      auto: progress.auto, loading: !game, done: Boolean(terminal),
    }
    const hudKey = JSON.stringify(hud)
    if (panelDirty || hudKey !== panelKey || spreadFinale) {
      const { left, status, right } = lay
      if (lay.wide) ctx.clearRect(left.x + 6, left.y + 159, left.w - 12, left.h - 165)
      else ctx.clearRect(left.x + 6, left.y + 5, left.w - 12, lay.rules.y - left.y - 6)
      ctx.clearRect(right.x + 5, status.y - 1, right.w - 10, right.y + right.h - status.y - 3)
      panelHud(ctx, lay, hud)
      panelKey = hudKey
      panelDirty = false
    }
    return Boolean(game && (reveal < 1 || effects.size || waves.size || cheers.size ||
      (!calm && hint && now - hint.at < 2000) || (terminal && !terminal.shown)))
  }

  const api = {
    get board() { return 'duck-' + progress.level },
    restart() { sound.unlock(); load(progress.level, true) },
    toggleSound,
    level: nextLevel,
    hint: () => tool('hint'),
    undo: () => tool('undo'),
    destroy() {
      if (!alive) return
      alive = false
      sound.destroy()
      playingClock = false
      syncClock()
      if (game) storeProgress()
      cancelGeneration()
      cancelDrag()
      offImage?.()
      offAtlas()
      if (compactWidth) wrap.style.removeProperty('width')
      sprites?.dispose()
      art?.dispose()
      frame?.style.removeProperty('--duck-board-top')
      shell.destroy()
    },
  }

  Object.defineProperties(api, {
    state: { get: () => game },
    fx: { get: () => ({ ...shell.stats(), effects: effects.size, waves: waves.size }) },
    view: { get: () => ({ ...shell.view, tileCss: lay.board.cell * shell.view.cssScale, grade: lay.board.cell * shell.view.pixelRatio >= 88 ? 'fine' : lay.board.cell * shell.view.pixelRatio < 45 ? 'compact' : 'standard',
      duckArt: atlas ? 'atlas' : 'fallback',
      regions: [{ role: 'main', x: 0, y: 0, w: shell.view.width, h: shell.view.height }] }) },
  })
  Object.assign(api, {
    locate(i) { const { x, y } = lay.centre(i); return shell.page(x, y) },
    locateButton(key) {
      const t = lay.tools.find((item) => item.key === key)
      return t && shell.page(t.x + t.w / 2, t.y + t.h / 2)
    },
    goto(level, seed) { if (IDS.includes(level)) load(level, true, seed) },
    tap(i) {
      if (!playing()) return
      introAt = -Infinity
      shell.activity()
      const group = []
      apply(i, cycle(game.marks[i]), group)
      commit(group)
    },
    solve() {
      if (!playing()) return
      const answer = new Set(game.solution.map((c, r) => r * game.size + c))
      const group = []
      for (const i of ducks) if (!answer.has(i)) apply(i, EMPTY, group)
      for (const i of answer) apply(i, DUCK, group)
      commit(group)
    },
  })
  load(progress.level)
  return api
}
