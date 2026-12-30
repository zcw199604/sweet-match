const portrait = new URL('./art/scenes/nonogram.webp', import.meta.url).href
const landscape = new URL('./art/scenes/nonogram-wide.webp', import.meta.url).href
import { CROSS, EMPTY, FILL, LEVELS, cluesOf, colOf, createGame, hintCell, isSolved, lineDone, rowOf, setCell } from '../nonogram-core.js'
import { framePoint } from '../screen-frame.js'
import { loadImage } from './assets.js'
import { rollingNumber, vibrate } from './fx.js'
import { canvasGame, inRect, store, text } from './kit.js'
import { animatedMark, basePanels, cursorRing, dragCount, finaleArt, grid, hud, marks, PICTURE_AT, scene, sweep, themeOf, tileCache, victory, victoryFaces } from './nonogramArt.js'
import { nonogramLayout, PORTRAIT, responsiveNonogram, rowIndex } from './nonogramLayout.js'

const IDS = Object.keys(LEVELS)
const BOARD = 'nonogram'
const SAVE = store(BOARD)
const HIDDEN = '[hidden], [aria-hidden="true"]'
const TITLE_AT = PICTURE_AT + 700, TITLE_IN = 100, CARD_AT = TITLE_AT + TITLE_IN + 800
const directions = { arrowup: [-1, 0], arrowdown: [1, 0], arrowleft: [0, -1], arrowright: [0, 1] }
const markNames = ['空格', '已涂色', '叉号']
const pad = (n) => String(n).padStart(2, '0')
const clockText = (ms) => {
  const seconds = Math.floor(ms / 1000)
  return seconds < 3600 ? `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`
    : `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`
}
const scoreText = (score) => `${clockText(score * 100)}.${score % 10}`
const clamp = (v, end) => Math.max(0, Math.min(end - 1, v))
const int = (v, hi) => Number.isSafeInteger(v) && v >= 0 && v <= hi
const list = (a, size, max) => Array.isArray(a) && a.length === size && a.every((v) => int(v, max))

function readSave(data) {
  if (data?.version !== 1) return null
  const games = {}, best = {}
  for (const id of IDS) {
    const g = data.games?.[id], size = LEVELS[id].size, count = size * size
    if (g?.level === id && g.size === size && int(g.seed, Number.MAX_SAFE_INTEGER - 1) &&
      list(g.solution, count, FILL) && g.solution.includes(FILL) && list(g.marks, count, CROSS) &&
      int(g.tool, CROSS) && Number.isFinite(g.elapsed) && g.elapsed >= 0 &&
      typeof g.started === 'boolean' && typeof g.hinted === 'boolean' &&
      Array.isArray(g.undo) && g.undo.every((group) => Array.isArray(group) && group.length > 0 && group.length <= count &&
        group.every((entry) => list(entry, 2, count - 1) && int(entry[1], CROSS)) &&
        new Set(group.map(([i]) => i)).size === group.length)) {
      const rows = Array.from({ length: size }, (_, r) => cluesOf(rowOf(g.solution, size, r)))
      const cols = Array.from({ length: size }, (_, c) => cluesOf(colOf(g.solution, size, c)))
      const checked = { ...g, rows, cols }
      if (g.done === isSolved(checked) && (!g.done || !g.marks.includes(EMPTY))) games[id] = checked
    }
    if (int(data.best?.[id], Number.MAX_SAFE_INTEGER) && data.best[id] > 0) best[id] = data.best[id]
  }
  return { version: 1, level: IDS.includes(data.level) ? data.level : 'easy', games, best }
}

/**
 * @param {HTMLElement} wrap
 * @param {{ onHud?: (text: string) => void, onButtons?: (labels: Record<string, string | null>) => void,
 * onAnnounce?: (text: string) => void, onResult?: (board: string, score: number) => Promise<string> }} [options]
 */
export function mountNonogram(wrap, { onHud = (_text) => {}, onButtons = (_labels) => {}, onAnnounce = (_text) => {}, onResult } = {}) {
  const frame = wrap.closest('#game')
  let compactWidth = ''
  const shell = canvasGame(wrap, {
    ...PORTRAIT, layers: true, portraitLayers: true,
    label: '数织题板。方向键选格，空格落笔，1 涂色，2 打叉，0 擦除，F、X、E 切换工具，H 提示，Z 撤销，L 换难度。',
    allowAmbient: () => Boolean(game && !game.done),
    responsive(args) {
      const room = frame?.parentElement?.getBoundingClientRect().width || args.width
      return responsiveNonogram({ ...args, room, viewportHeight: window.innerHeight })
    },
    onLayout(view, full) {
      const top = wrap.getBoundingClientRect().top + window.scrollY
      const room = Math.max(220, window.innerHeight - Math.max(0, top) - 8)
      const next = !full && view.layout === 'portrait' && window.innerHeight <= 620
        ? `min(100%, ${Math.floor(room * view.width / view.height)}px)` : ''
      if (compactWidth !== next) { wrap.style.width = next; compactWidth = next }
      if (!full && view.layout === 'landscape' && frame) {
        const value = `${Math.round(top)}px`
        if (frame.style.getPropertyValue('--nonogram-board-top') !== value) frame.style.setProperty('--nonogram-board-top', value)
      }
    },
  })
  const { canvas } = shell
  canvas.tabIndex = 0
  const progress = SAVE.get(readSave) ?? { version: 1, level: 'easy', games: {}, best: {} }
  const sheet = document.createElement('canvas'), paper = sheet.getContext('2d')
  const roll = rollingNumber()
  const pops = new Map(), sweeps = new Map(), airDirty = []
  let alive = true, game, pending, worker, loadTimer, loadError
  let timeAt = null, timer, pageAway = false, lastSecond, lastSavedSecond = 0
  let drag, active = -1, keyboard = false, noticed, noticeTimer, pressed, hintMark
  let completion, finishedCount = 0, colors = [], ending, titleTimer, finishTimer
  let sheetScale, lay, tiles, titleArt, revision = -1, airRevision = -1
  let sceneLayout, sceneImage, cancelImage, baseDirty, sheetDirty, boardDirty, hudDirty
  let lastHud = '', animated = false

  const level = () => progress.level
  const layout = (view) => nonogramLayout(view, LEVELS[level()].size, game)
  const elapsed = (now = performance.now()) => (game?.elapsed ?? 0) + (timeAt === null ? 0 : Math.max(0, now - timeAt))
  const visible = () => !pageAway && !document.hidden && wrap.isConnected && wrap.offsetParent !== null && !wrap.closest(HIDDEN)
  const playing = () => Boolean(alive && game && !game.done)
  const progressLabel = () => `完成线索 ${finishedCount}/${2 * LEVELS[level()].size}`

  function publish() {
    const { label, size } = LEVELS[level()]
    onHud(`${label} ${size}×${size} · ${game ? `用时 ${clockText(elapsed())} · ${progressLabel()}` : loadError ? '出题失败' : '出题中'}${game?.hinted ? ' · 已用提示' : ''}`)
  }

  function announceCell(i) {
    if (!game || i < 0) return
    const r = rowIndex(i, game.size), c = i % game.size
    const clue = (numbers, done) => `${numbers.join('、') || '0'}${done ? '，已完成' : ''}`
    onAnnounce(`第 ${r + 1} 行第 ${c + 1} 列，${markNames[game.marks[i]]}。行提示 ${clue(game.rows[r], completion.rows[r])}；列提示 ${clue(game.cols[c], completion.cols[c])}。`)
  }

  function save() {
    if (timeAt !== null) {
      const now = performance.now()
      game.elapsed = elapsed(now)
      timeAt = now
    }
    SAVE.set(progress)
  }

  function tick() {
    const second = Math.floor(elapsed() / 1000)
    if (second !== lastSecond) {
      lastSecond = second
      publish()
      hudDirty = true
      shell.wake()
    }
    if (second >= lastSavedSecond + 5) { lastSavedSecond = second; save() }
  }

  function stopClock() {
    if (timeAt !== null) game.elapsed = elapsed()
    timeAt = null
    window.clearInterval(timer)
  }

  function syncClock() {
    if (!playing() || !game.started || !visible()) {
      if (timeAt !== null) { stopClock(); save(); tick() }
    } else if (timeAt === null) {
      timeAt = performance.now()
      timer = window.setInterval(tick, 250)
    }
  }

  function activity() { shell.activity() }

  function say(message) {
    noticed = message
    hudDirty = true
    window.clearTimeout(noticeTimer)
    noticeTimer = window.setTimeout(() => {
      noticed = hintMark = null
      hudDirty = boardDirty = true
      shell.wake()
    }, 1600)
    shell.wake()
  }

  function computeLines(now) {
    const { size, rows, cols } = game
    const check = (clues, read, key) => clues.map((clue, i) => {
      const done = lineDone(game.marks, clue, read(game.marks, size, i))
      const id = i + (key === 'rows' ? 0 : size)
      if (done && completion && !completion[key][i] && !shell.reduced()) sweeps.set(id, { key, i, now })
      else if (!done) sweeps.delete(id)
      return done
    })
    completion = { rows: check(rows, rowOf, 'rows'), cols: check(cols, colOf, 'cols') }
    finishedCount = completion.rows.filter(Boolean).length + completion.cols.filter(Boolean).length
    sheetDirty = boardDirty = hudDirty = true
  }

  function cancelLoad() {
    pending = null
    window.clearTimeout(loadTimer)
    worker?.terminate()
    worker = null
  }

  function clearFinaleTimers() {
    window.clearTimeout(titleTimer)
    window.clearTimeout(finishTimer)
  }

  function begin(next, fresh = false, seed) {
    if (!alive) return
    stopClock()
    if (game) save()
    cancelLoad()
    window.clearTimeout(noticeTimer)
    clearFinaleTimers()
    lastSecond = undefined
    lastSavedSecond = 0
    game = drag = completion = ending = hintMark = pressed = noticed = null
    animated = false
    roll.reset()
    active = -1
    keyboard = false
    loadError = false
    finishedCount = 0
    pops.clear()
    sweeps.clear()
    shell.closeCard()
    shell.fx.reset()
    progress.level = next
    const old = progress.games[next]
    pending = { next, old: fresh ? null : old, seed: seed ?? Math.max(Date.now(), (old?.seed ?? 0) + 1) }
    if (fresh) delete progress.games[next]
    // 题面、命中和各自的缓存一起失效。
    revision = -1
    lay = layout(shell.view)
    onButtons({ level: '难度 · ' + LEVELS[next].label, hint: '提示' })
    onAnnounce('')
    save()
    publish()
    activity()
  }

  function accept(request, next) {
    if (!alive || pending !== request) return
    cancelLoad()
    game = progress.games[request.next] = request.old ?? { ...next, tool: FILL, undo: [], started: false }
    colors = themeOf(game)
    computeLines(performance.now())
    revision = -1
    lay = layout(shell.view)
    lastSavedSecond = Math.floor(game.elapsed / 1000)
    if (game.done) {
      ending = resultData(performance.now() - CARD_AT, game.marks, false, game.hinted ? '用过提示，这题不计入榜单。' : '')
      showResult()
    }
    syncClock()
    save()
    publish()
    activity()
  }

  function generate(request) {
    if (pending !== request) return
    if (request.old) { accept(request, request.old); return }
    const local = () => {
      if (pending !== request) return
      try { accept(request, createGame(request.next, request.seed)) }
      catch {
        cancelLoad()
        loadError = true
        publish()
        onAnnounce('出题失败，请用换一题重试。')
        boardDirty = true
        shell.wake()
      }
    }
    if (request.next === 'hard' && typeof Worker === 'function') {
      try {
        worker = new Worker(new URL('./nonogramWorker.js', import.meta.url), { type: 'module' })
        worker.onmessage = ({ data }) => accept(request, data)
        worker.onerror = (event) => { event.preventDefault(); local() }
        worker.postMessage({ level: request.next, seed: request.seed })
        return
      } catch { worker?.terminate(); worker = null }
    }
    local()
  }

  function nextLevel() { begin(IDS[(IDS.indexOf(level()) + 1) % IDS.length]) }

  function resultData(now, crosses, record, note) {
    return {
      board: `${BOARD}-${game.level}`, level: game.level, size: game.size, at: now,
      score: Math.max(1, Math.round(game.elapsed / 100)), best: progress.best[game.level],
      record, crosses, note, shown: false, titleAt: null, lastScore: -1,
    }
  }

  function showResult(result = ending) {
    if (!alive || !result || ending !== result || result.shown || !visible()) return
    clearFinaleTimers()
    titleArt?.dispose()
    titleArt = null
    result.shown = true
    const keepFocus = document.activeElement === canvas
    result.node = shell.card({
      title: '拼好啦！', tone: 'won', stamp: result.record ? '新纪录' : '',
      result: scoreText(result.score), detail: `${LEVELS[result.level].label} · ${result.size}×${result.size}`,
      best: '个人最佳：' + (result.best ? scoreText(result.best) : '暂无'),
      note: result.note,
      buttons: [
        { label: '再来一题', primary: true, action: () => begin(result.level, true) },
        { label: '看看拼图', action: () => { shell.closeCard(); canvas.focus({ preventScroll: true }) } },
      ],
    })
    if (!shell.reduced() && performance.now() - result.at > 0) {
      result.scoreNode = result.node.parentElement.querySelector('.solo-result-score')
      roll.set(result.score, performance.now())
    }
    if (keepFocus) result.node.parentElement.querySelector('.solo-primary')?.focus({ preventScroll: true })
    boardDirty = true
    shell.wake()
  }

  function finish(now, crosses, touch) {
    if (ending) return
    stopClock()
    const score = Math.max(1, Math.round(game.elapsed / 100)), best = progress.best[level()]
    const record = !game.hinted && (!best || score < best)
    if (record) progress.best[level()] = score
    const result = ending = resultData(now, crosses, record, game.hinted ? '用过提示，这题不计入榜单。' : onResult ? '正在提交成绩……' : '')
    save()
    publish()
    if (!game.hinted && onResult) {
      const notify = (note) => {
        if (!alive || ending !== result) return
        result.note = note
        if (result.node) result.node.textContent = note
      }
      void onResult(result.board, result.score).then(notify, () => notify('榜单暂时连不上，成绩没有提交'))
    }
    drag = null
    pops.clear()
    hintMark = null
    sheetDirty = boardDirty = hudDirty = true
    onAnnounce('拼好啦！' + (game.hinted ? '这题用过提示，不计入榜单。' : ''))
    vibrate(touch, 24)
    if (shell.reduced()) showResult()
    else {
      titleTimer = window.setTimeout(() => {
        if (!alive || ending !== result || result.shown) return
        result.titleAt = performance.now()
        boardDirty = true
        shell.wake()
      }, TITLE_AT)
      // 帧时间戳可能早于定时器；到点直接开卡。
      finishTimer = window.setTimeout(() => showResult(result), CARD_AT)
    }
    activity()
  }

  function armClock() {
    if (!game.started) { game.started = true; syncClock() }
  }

  function changed(i, old, group, touch = false, hinted = false, before) {
    const now = performance.now()
    if (!group.length) game.undo.push(group)
    group.push([i, old])
    active = i
    hintMark = hinted ? i : null
    if (game.marks[i] !== EMPTY) pops.set(i, now)
    else pops.delete(i)
    computeLines(now)
    if (game.done) finish(now, before, touch)
    else if (game.marks[i] === FILL) vibrate(touch, 10)
  }

  function apply(i, value, group, touch = false) {
    if (!playing() || !int(i, game.marks.length - 1) || game.marks[i] === value) return
    const old = game.marks[i]
    const before = game.marks
    armClock()
    if (setCell(game, i, value)) changed(i, old, group, touch, false, before)
  }

  function afterStroke(i) {
    if (!playing()) return
    save()
    publish()
    announceCell(i)
    shell.wake()
  }

  function undo() {
    if (!playing()) return
    drag = null
    const last = game.undo.pop()
    if (!last) { say('没有可撤销操作'); onAnnounce('没有可撤销操作。'); return }
    for (const [i, previous] of last) {
      game.marks[i] = previous
      pops.delete(i)
    }
    active = last[0][0]
    hintMark = null
    computeLines(performance.now())
    afterStroke(active)
  }

  function hint() {
    if (!playing()) return
    drag = null
    activity()
    const before = game.marks.slice()
    armClock()
    const i = hintCell(game)
    if (i === null) return
    changed(i, before[i], [], false, true, before)
    if (!game.done) {
      say('提示后不计榜')
      afterStroke(i)
      onAnnounce(`提示：第 ${rowIndex(i, game.size) + 1} 行第 ${i % game.size + 1} 列，${markNames[game.marks[i]]}。这题不计入榜单。`)
    }
  }

  function selectTool(tool) {
    if (!playing()) return
    drag = null
    game.tool = tool
    hudDirty = true
    save()
    onAnnounce(`${tool === FILL ? '涂色' : tool === CROSS ? '打叉' : '擦除'}模式。`)
  }

  function useTool(key) {
    if (key === 'undo') undo()
    else if (key === 'hint') hint()
    else selectTool(key)
  }

  function pointDown(event) {
    if (event.isPrimary === false || (event.button !== 0 && event.button !== 2) || drag) return
    const p = shell.point(event), i = lay.cellAt(p)
    if (ending) {
      if (inRect(p, lay.board) && !ending.shown) showResult()
      return
    }
    if (!playing()) return
    const tool = event.button === 0 && lay.tools.find((t) => inRect(p, t))
    if (!tool && i < 0) return
    event.preventDefault()
    canvas.focus({ preventScroll: true })
    keyboard = false
    boardDirty = true
    activity()
    if (tool) {
      if (!shell.reduced()) pressed = { key: tool.key, until: performance.now() + 75 }
      useTool(tool.key)
      return
    }
    const cur = game.marks[i], want = event.button === 2 ? CROSS : game.tool
    const d = drag = { id: event.pointerId, start: i, target: cur === want ? EMPTY : want, from: cur, group: [], axis: null, last: i }
    active = i
    try { canvas.setPointerCapture?.(event.pointerId) } catch { /* 合成事件没有捕获目标。 */ }
    apply(i, d.target, d.group, event.pointerType === 'touch')
    sheetDirty = true
    afterStroke(i)
  }

  function pointMove(event) {
    const d = drag
    if (!d || !playing() || d.id !== event.pointerId) return
    const p = shell.point(event), n = game.size, rr = rowIndex(d.start, n), cc = d.start % n
    const r = clamp(Math.floor((p.y - lay.gy) / lay.cell), n), c = clamp(Math.floor((p.x - lay.gx) / lay.cell), n)
    if (!d.axis) {
      if (r === rr && c === cc) return
      const at = lay.centre(d.start)
      d.axis = Math.abs(p.x - at.x) >= Math.abs(p.y - at.y) ? 'row' : 'col'
    }
    const horizontal = d.axis === 'row', from = horizontal ? cc : rr, to = horizontal ? c : r
    const end = horizontal ? rr * n + c : r * n + cc
    if (end === d.last) return
    d.last = end
    const length = Math.abs(to - from), direction = Math.sign(to - from)
    for (let step = 1; step <= length && playing(); step++) {
      const k = from + step * direction, i = horizontal ? rr * n + k : k * n + cc
      if (game.marks[i] === (d.target === EMPTY ? d.from : EMPTY)) apply(i, d.target, d.group)
    }
    active = end
    sheetDirty = boardDirty = true
    activity()
    afterStroke(end)
  }

  function pointEnd(event) {
    if (!drag || drag.id !== event.pointerId) return
    drag = null
    if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
    boardDirty = true
    shell.wake()
  }

  function touchStart(event) {
    if (event.cancelable && event.touches.length === 1 && game && lay.cellAt(shell.point(event.touches[0])) >= 0) {
      event.preventDefault()
    }
  }
  canvas.addEventListener('touchstart', touchStart, { passive: false })

  shell.on('pointerdown', pointDown)
  shell.on('pointermove', pointMove)
  shell.on('pointerup', pointEnd, window)
  shell.on('pointercancel', pointEnd, window)
  shell.on('lostpointercapture', pointEnd)
  shell.on('blur', () => { if (keyboard) { keyboard = false; boardDirty = true; shell.wake() } })
  shell.on('contextmenu', (event) => event.preventDefault())
  shell.on('keydown', (event) => {
    if (event.defaultPrevented || !visible() || shell.cardOpen || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
    const owner = document.activeElement
    if (owner && owner !== document.body && owner !== canvas) return
    if (event.target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(event.target?.tagName)) return
    const key = event.key.toLowerCase()
    if (key === 'l' && !event.repeat) { event.preventDefault(); nextLevel(); return }
    if (ending) {
      if (!ending.shown && (key === ' ' || key === 'enter')) { event.preventDefault(); showResult() }
      return
    }
    if (!playing() || drag) return
    const move = Object.hasOwn(directions, key) && directions[key]
    const actions = { f: FILL, x: CROSS, e: EMPTY, z: 'undo', h: 'hint' }
    const action = Object.hasOwn(actions, key)
    const value = key === '1' ? FILL : key === '2' ? CROSS
      : ['0', 'delete', 'backspace'].includes(key) ? EMPTY : key === ' ' || key === 'enter' ? game.tool : null
    if (!move && !action && value === null) return
    event.preventDefault()
    activity()
    keyboard = true
    const i = active < 0 ? 0 : active
    active = i
    sheetDirty = boardDirty = true
    if (move) {
      const n = game.size, [dy, dx] = move
      const origin = framePoint(0, 0), direction = framePoint(dx, dy)
      active = clamp(rowIndex(i, n) + direction.y - origin.y, n) * n + clamp(i % n + direction.x - origin.x, n)
      announceCell(active)
    } else if (!event.repeat) {
      if (action) useTool(actions[key])
      else {
        apply(i, value === game.marks[i] ? EMPTY : value, [])
        afterStroke(i)
      }
    }
  }, window)

  function visibility() {
    if (!visible() && drag) { drag = null; boardDirty = true }
    syncClock()
    if (visible()) {
      if (ending && (shell.reduced() || performance.now() - ending.at >= CARD_AT)) showResult()
      shell.wake()
    }
  }

  shell.on('visibilitychange', visibility, document)
  shell.on('pagehide', () => { pageAway = true; visibility(); if (game) save() }, window)
  shell.on('pageshow', () => { pageAway = false; visibility() }, window)
  const folded = typeof MutationObserver === 'function' ? new MutationObserver(visibility) : null
  for (let el = wrap; folded && el; el = el.parentElement) {
    folded.observe(el, { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'] })
  }

  function adapt(ctx, view) {
    if (sceneLayout !== view.layout) {
      sceneLayout = view.layout
      sceneImage = null
      cancelImage?.()
      cancelImage = loadImage(view.layout === 'landscape' ? landscape : portrait, (image) => {
        sceneImage = image
        baseDirty = true
        shell.wake()
      })
    }
    if (revision !== shell.layerVersion) {
      revision = shell.layerVersion
      ctx.clearRect(0, 0, view.width, view.height)
      lay = layout(view)
      sheetScale = Math.ceil(view.pixelRatio * 64) / 64
      sheet.width = Math.ceil(lay.board.w * sheetScale)
      sheet.height = Math.ceil(lay.board.h * sheetScale)
      tiles?.dispose()
      tiles = tileCache(lay.cell, sheetScale)
      titleArt?.dispose()
      titleArt = null
      baseDirty = sheetDirty = boardDirty = hudDirty = true
      lastHud = ''
    }
    if (baseDirty) {
      shell.paintStatic((ctx) => { scene(ctx, view, sceneImage); basePanels(ctx, lay) })
      baseDirty = false
    }
  }

  function refreshSheet() {
    const b = lay.board
    paper.setTransform(sheetScale, 0, 0, sheetScale, -b.x * sheetScale, -b.y * sheetScale)
    paper.clearRect(b.x, b.y, sheet.width / sheetScale, sheet.height / sheetScale)
    grid(paper, lay, game, completion, ending ? -1 : active, sheetScale)
    if (!ending) marks(paper, lay, game, colors, tiles, pops)
    sheetDirty = false
  }

  shell.clearForeground = () => { /* 只更新题板和发生变化的面板。 */ }
  shell.renderAmbient = (ctx, now, view, version) => {
    if (airRevision !== version) { airRevision = version; airDirty.length = 0 }
    for (const rect of airDirty.splice(0)) ctx.clearRect(...rect)
    if (!game || game.done) return false
    const b = revision === version ? lay.board : layout(view).board
    for (let i = 0; i < 6; i++) {
      const p = (now / (2300 + i * 173) + i * .17) % 1
      const x = i < 3 ? b.x * .55 : view.width - b.x * .55
      const y = b.y + b.h * (.12 + (i % 3) * .34) - p * 8
      const r = Math.min(7, Math.max(2, b.x * .32)) * (.55 + p * .45)
      ctx.save()
      ctx.globalAlpha = Math.sin(p * Math.PI) * .7
      ctx.fillStyle = '#fffde3'
      ctx.beginPath()
      ctx.moveTo(x, y - r); ctx.lineTo(x + r * .7, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * .7, y)
      ctx.fill(); ctx.restore()
      airDirty.push([x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4])
    }
    return false
  }

  function renderBoard(ctx, now, age, titleAge, calm) {
    const b = lay.board
    ctx.clearRect(b.x, b.y, b.w, b.h)
    if (!game) {
      text(ctx, loadError ? '出题失败' : '正在准备题板…', b.x + b.w / 2, b.y + b.h / 2 - 12, { size: 22, color: '#193f61', weight: 900 })
      text(ctx, loadError ? '请点「换一题」重试' : '正在排好行列线索', b.x + b.w / 2, b.y + b.h / 2 + 17, { size: 13, color: '#49647b' })
      return
    }
    ctx.save()
    if (ending) ctx.globalAlpha = ending.shown ? 0 : Math.max(0, 1 - age / 310)
    if (ctx.globalAlpha !== 0) ctx.drawImage(sheet, b.x, b.y, sheet.width / sheetScale, sheet.height / sheetScale)
    ctx.restore()
    if (ending) {
      finaleArt(ctx, lay, game, tiles, colors, ending.shown ? Infinity : age, ending.crosses)
      if (!ending.shown && titleAge >= 0) {
        titleArt ??= victoryFaces(lay, sheetScale)
        victory(ctx, lay, scoreText(ending.score), titleAge / TITLE_IN, titleArt)
      }
      return
    }
    ctx.save()
    ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip()
    for (const [i, at] of pops) animatedMark(ctx, lay, game, tiles, colors[i], i, now - at, calm)
    for (const s of sweeps.values()) sweep(ctx, lay, s.key, s.i, now - s.now)
    if (hintMark !== null) cursorRing(ctx, lay, hintMark, true)
    if (keyboard && active >= 0) cursorRing(ctx, lay, active)
    if (drag?.axis) dragCount(ctx, lay, drag.group.length)
    ctx.restore()
  }

  shell.render = (ctx, now, _ambient, view) => {
    if (pending && !pending.scheduled) {
      const request = pending
      request.scheduled = true
      loadTimer = window.setTimeout(() => generate(request), 32)
    }
    adapt(ctx, view)
    const calm = shell.reduced(), current = performance.now()
    const age = ending ? current - ending.at : 0
    const titleAge = ending?.titleAt != null ? current - ending.titleAt : -Infinity
    if (ending && !ending.shown && (calm || age >= CARD_AT)) showResult()
    for (const [i, at] of pops) if (now - at >= (calm ? 100 : 165)) { pops.delete(i); sheetDirty = true }
    for (const [i, s] of sweeps) if (calm || now - s.now >= 390) sweeps.delete(i)
    if (pressed && (calm || current >= pressed.until)) { pressed = null; hudDirty = true }
    if (sheetDirty && game) { refreshSheet(); boardDirty = true }
    const moving = Boolean(pops.size || sweeps.size ||
      (ending && !ending.shown && (age < PICTURE_AT || (titleAge >= 0 && titleAge < TITLE_IN))))
    if (boardDirty || animated || moving) renderBoard(ctx, now, age, titleAge, calm)
    boardDirty = false
    animated = moving
    const data = {
      level: level(), clock: clockText(elapsed(now)), count: finishedCount, tool: game?.tool,
      canUndo: Boolean(game?.undo.length), notice: noticed ?? (game?.hinted && !game.done ? '本题不计榜' : ''),
      ready: Boolean(game), done: Boolean(ending), press: pressed?.key,
    }
    const hudKey = JSON.stringify(data)
    if (hudDirty || hudKey !== lastHud) {
      for (const { x, y, w, h } of [lay.left, lay.right]) ctx.clearRect(x, y, w, h + 2)
      hud(ctx, lay, data)
      hudDirty = false
      lastHud = hudKey
    }
    const rolling = ending?.scoreNode && !calm && roll.moving(now)
    if (ending?.scoreNode) {
      const score = rolling ? Math.round(roll.value(now)) : ending.score
      if (score !== ending.lastScore) { ending.lastScore = score; ending.scoreNode.textContent = scoreText(score) }
    }
    return moving || Boolean(pressed || rolling)
  }

  const api = {
    get board() { return 'nonogram-' + level() },
    restart: () => begin(level(), true),
    level: nextLevel,
    hint,
    undo() { activity(); undo() },
    destroy() {
      if (!alive) return
      alive = false
      canvas.removeEventListener('touchstart', touchStart)
      stopClock()
      if (game) save()
      cancelLoad()
      window.clearTimeout(noticeTimer)
      clearFinaleTimers()
      cancelImage?.()
      folded?.disconnect()
      tiles?.dispose()
      titleArt?.dispose()
      sheet.width = sheet.height = 0
      frame?.style.removeProperty('--nonogram-board-top')
      if (compactWidth) wrap.style.removeProperty('width')
      shell.destroy()
    },
  }
  Object.assign(Object.defineProperties(api, {
    state: { get: () => game },
    elapsed: { get: elapsed },
    fx: { get: () => ({ ...shell.stats(), pops: pops.size, sweeps: sweeps.size }) },
    view: { get: () => ({
      ...shell.view, tileCss: lay.cell * shell.view.cssScale, clueCss: lay.font * shell.view.cssScale,
      board: lay.board, tools: lay.tools, cursor: keyboard ? active : null, scene: sceneImage ? 'image' : 'fallback',
      regions: [{ role: 'main', x: 0, y: 0, w: shell.view.width, h: shell.view.height }],
    }) },
  }), {
    locate(i) { const { x, y } = lay.centre(i); return shell.page(x, y) },
    locateButton(key) {
      const t = lay.tools.find((item) => item.key === key)
      return t && shell.page(t.x + t.w / 2, t.y + t.h / 2)
    },
    goto(next, seed) { if (IDS.includes(next)) begin(next, true, seed) },
    solve() {
      if (!playing()) return
      const group = []
      const solution = game.solution
      game.marks.forEach((mark, i) => { if (mark === FILL && !solution[i]) apply(i, CROSS, group) })
      solution.forEach((mark, i) => { if (mark === FILL) apply(i, FILL, group) })
      afterStroke(active)
    },
  })
  begin(level())
  return api
}
