const sceneUrl = new URL('./art/scenes/sudoku.webp', import.meta.url).href
const wideUrl = new URL('./art/scenes/sudoku-wide.webp', import.meta.url).href
import {
  createGame, DIFFS, DIFF_IDS, col, emptyCount, erase, firstOpen, generate, hint, isLocked, MISTAKES,
  noteBit, pack, place, placed, row, solve, toggleNote, undo, unpack,
} from '../sudoku-core.js'
import { loadImage } from './assets.js'
import { rollingNumber, unit, vibrate } from './fx.js'
import { canvasGame, inRect, store, text } from './kit.js'
import { ambientStars, cellContent, glyphs, highlights, hud, mmss, paintStatic, prepareScene, WRONG } from './sudokuArt.js'
import { cellMotion, completeUnits, finale, INTRO, introPose, LOSE, MOVE_MS, paintMove, sweep, WIN } from './sudokuFx.js'
import { COMPACT_HEIGHT, PORTRAIT, responsiveSudoku, sudokuLayout } from './sudokuLayout.js'

const SAVE = store('sudoku')
const resultTime = (tenths) => `${mmss(tenths * 100)}.${Math.floor(tenths) % 10}`
const boardId = (level) => `sudoku-${level}`
const PENDING = '正在提交成绩……'
const OFFLINE = '榜单暂时连不上，成绩没有提交'
const clockTime = (n) => Number.isSafeInteger(n) && n >= 0 ? n : 0
const direction = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }

function readSave(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const level = DIFF_IDS.includes(data.level) ? data.level : 'normal'
  const games = {}, best = {}
  for (const id of DIFF_IDS) {
    const game = data.games?.[id]
    if (game?.diff === id) {
      const state = unpack(game)
      // 上游检查唯一解；另核对存档中的答案确实是那个解。
      if (state && solve([...state.puzzle].map(Number))?.join('') === state.solution) {
        games[id] = { ...pack(state), elapsed: clockTime(game.elapsed) }
      }
    }
    const record = clockTime(data.best?.[id])
    if (record) best[id] = record
  }
  return { level, games, best }
}

/**
 * @param {HTMLElement} wrap
 * @param {{ onHud?: (text: string) => void, onButtons?: (labels: Record<string, string | null>) => void,
 * onAnnounce?: (text: string) => void, onResult?: (board: string, score: number) => Promise<string> }} [options]
 */
export function mountSudoku(wrap, { onHud = (_text) => {}, onButtons = (_labels) => {}, onAnnounce = (_text) => {}, onResult, level, onLevel = (_id) => {} } = {}) {
  const frame = wrap.closest('#game')
  let fitted = false
  const shell = canvasGame(wrap, {
    ...PORTRAIT,
    label: '数独棋盘，方向键移动，数字键填入，N 笔记，Z 撤销，H 提示',
    layers: true, portraitLayers: true,
    responsive(args) {
      const width = frame?.parentElement?.getBoundingClientRect().width || args.width
      return responsiveSudoku({ ...args, width, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight })
    },
    onLayout(view, full) {
      if (!full && view.height === COMPACT_HEIGHT) {
        // 用这张画布的实际起点预留首屏高度，工具栏仍由舞台负责。
        const top = wrap.getBoundingClientRect().top + window.scrollY
        const room = Math.max(300, window.innerHeight - Math.max(0, top) - 6)
        const max = Math.floor(room * view.width / view.height)
        wrap.style.width = `min(100%, ${max}px)`
        fitted = true
      } else if (fitted) {
        wrap.style.removeProperty('width')
        fitted = false
      }
      if (!frame || full || view.layout !== 'landscape') return
      const top = `${Math.round(wrap.getBoundingClientRect().top + window.scrollY)}px`
      if (frame.style.getPropertyValue('--sudoku-board-top') !== top) frame.style.setProperty('--sudoku-board-top', top)
    },
  })
  shell.canvas.tabIndex = 0
  const progress = SAVE.get(readSave) ?? { level: 'normal', games: {}, best: {} }
  if (DIFF_IDS.includes(level)) progress.level = level   // 难度跟着账号走（prefs.js），以传进来的为准
  const sheet = document.createElement('canvas')
  const paper = sheet.getContext('2d')
  const scoreRoll = rollingNumber()
  const airDirty = []
  let g = sudokuLayout(shell.view)
  let state, selected, focus, note, count, left
  let elapsed = 0, anchor = null, clock, previousSecond = -1, savedSecond = 0
  let alive = true, ending, intro, move, pressed, notice, noticeTimer
  let layerVersion = -1, airVersion = -1, glyph, sceneLayout, cancelImage, sheetDensity
  let pieces = []
  let staticDirty = true, boardDirty = true, hudDirty = true
  let lastPatch, lastPress
  const playing = () => alive && state.status === 'playing'
  const time = (now = performance.now()) => elapsed + (anchor === null ? 0 : Math.max(0, now - anchor))

  function save() {
    progress.games[state.diff] = state.status === 'playing' ? { ...pack(state), elapsed: Math.round(time()) } : null
    SAVE.set(progress)
  }

  function publish() {
    onHud(`${DIFFS[state.diff].label} · 用时 ${mmss(time())} · 错误 ${state.mistakes}/${MISTAKES} · 待填 ${left} 格`)
  }

  function stopClock(now) {
    elapsed = time(now)
    anchor = null
    window.clearInterval(clock)
  }

  function clockTick() {
    const second = Math.floor(time() / 1000)
    if (second !== previousSecond) {
      previousSecond = second
      hudDirty = true
      publish()
      shell.wake()
    }
    if (second >= savedSecond + 5) {
      savedSecond = second
      save()
    }
  }

  function resumeClock(now) {
    if (anchor !== null || !playing() || document.hidden) return
    anchor = now
    clock = window.setInterval(clockTick, 250)
  }

  function changeBoard() {
    count = placed(state)
    left = emptyCount(state)
    boardDirty = hudDirty = true
  }

  function begin(next, resume, puzzle) {
    const now = performance.now()
    stopClock(now)
    const stored = resume ? progress.games[next] : null
    state = (stored && unpack(stored)) || createGame(puzzle ?? generate(next))
    progress.level = next
    elapsed = stored?.elapsed ?? 0
    previousSecond = savedSecond = Math.floor(elapsed / 1000)
    selected = -1
    onAnnounce('')
    focus = 0
    note = false
    ending = move = pressed = notice = null
    window.clearTimeout(noticeTimer)
    intro = shell.reduced() || stored ? -Infinity : now
    shell.fx.reset()
    scoreRoll.reset()
    shell.closeCard()
    changeBoard()
    save()
    resumeClock(performance.now())
    publish()
    onButtons({ setLevel: `难度 · ${DIFFS[state.diff].label}` })
    shell.activity()
  }

  function setLevel(level = DIFF_IDS[(DIFF_IDS.indexOf(state.diff) + 1) % DIFF_IDS.length]) {
    if (!alive || !DIFF_IDS.includes(level) || level === state.diff) return
    save()
    begin(level, true)
    onLevel(level)
  }

  function say(message) {
    notice = message
    hudDirty = true
    window.clearTimeout(noticeTimer)
    noticeTimer = window.setTimeout(() => {
      notice = null
      hudDirty = true
      shell.wake()
    }, 1450)
    shell.wake()
  }

  function showResult() {
    const result = ending
    if (!result || result.node) return
    move = null
    const fresh = { label: result.won ? '下一题' : '换一题', primary: result.won, action: () => begin(result.level, false) }
    const retry = {
      label: '重试本题', primary: !result.won,
      action: () => begin(result.level, false, { diff: result.level, puzzle: result.puzzle, solution: result.solution }),
    }
    const focusCard = document.activeElement === shell.canvas
    const resultText = result.won ? resultTime(result.score) : `错误 ${result.mistakes} / ${MISTAKES}`
    result.node = shell.card({
      title: result.won ? '星图完成' : '本题未解开',
      tone: result.won ? 'won' : 'lost',
      ornament: result.won ? '✦' : '',
      stamp: result.record ? '新纪录' : '',
      result: resultText,
      detail: result.won
        ? `${DIFFS[result.level].label} · 错误 ${result.mistakes} 次 · 提示 ${result.hints} 次`
        : `还差 ${result.left} 格 · 可以重试同一题`,
      best: `${DIFFS[result.level].label}最快：${result.best ? resultTime(result.best) : '暂无成绩'}`,
      note: result.note,
      buttons: result.won ? [fresh, { label: '换个难度', action: () => setLevel() }] : [retry, fresh],
    })
    if (result.won && !shell.reduced()) {
      result.scoreNode = result.node.parentElement.querySelector('.solo-result-score')
      scoreRoll.set(result.score, performance.now())
    }
    if (focusCard) result.node.parentElement.querySelector('.solo-primary')?.focus({ preventScroll: true })
    boardDirty = true
    shell.wake()
  }

  function finish(now, touch) {
    if (ending) return
    stopClock(now)
    const { diff: level, hints, mistakes, puzzle, solution } = state
    const won = state.status === 'won'
    const eligible = won && !hints
    const score = Math.max(1, Math.round(elapsed / 100))
    const record = eligible && (!progress.best[level] || score < progress.best[level])
    if (record) progress.best[level] = score
    const result = ending = {
      level, board: boardId(level), hints, mistakes, puzzle, solution, score, record, won, left,
      best: progress.best[level], at: now, node: null, scoreNode: null,
      note: won && hints ? '用了提示的局不计入榜单。' : eligible && onResult ? PENDING : '',
    }
    save()
    publish()
    if (eligible && onResult) {
      const notify = (message) => {
        if (!alive || ending !== result) return
        result.note = message
        if (result.node) result.node.textContent = message
      }
      void onResult(result.board, score).then(notify, () => notify(OFFLINE))
    }
    if (won) vibrate(touch, 24)
    if (shell.reduced()) showResult()
    else shell.wake()
  }

  function activity() {
    if (intro !== -Infinity) {
      intro = -Infinity
      boardDirty = true
    }
    shell.activity()
  }

  function announceCell() {
    if (selected < 0) { onAnnounce(''); return }
    const d = state.cells[selected]
    const notes = Array.from({ length: 9 }, (_, i) => i + 1).filter((n) => state.notes[selected] & noteBit(n))
    const content = state.given[selected] ? `已知 ${d}`
      : d ? `自填 ${d}，${d === Number(state.solution[selected]) ? '正确' : '错误'}`
        : notes.length ? `候选 ${notes.join('、')}` : '空格'
    onAnnounce(`第 ${row(selected) + 1} 行第 ${col(selected) + 1} 列，${content}`)
  }

  function pick(i) {
    if (!playing()) return
    selected = i
    announceCell()
    focus = 0
    boardDirty = hudDirty = true
    activity()
  }

  function update(kind, digit, now, touch) {
    const index = selected
    const calm = shell.reduced()
    move = kind && (!calm || kind === 'entry' || kind === 'hint')
      ? { kind: calm ? 'fade' : kind, index, digit, at: now, units: !calm && (kind === 'entry' || kind === 'hint') ? completeUnits(state, index) : [] }
      : null
    changeBoard()
    announceCell()
    if (state.status === 'playing') {
      save()
      publish()
      if (kind === 'entry' || kind === 'hint') vibrate(touch, 12)
    } else finish(now, touch)
  }

  function digit(d, touch = false) {
    if (!playing() || !Number.isInteger(d) || d < 1 || d > 9) return
    activity()
    if (selected < 0) {
      focus = focus === d ? 0 : d
      boardDirty = hudDirty = true
      return
    }
    if (note && state.cells[selected] === 0) {
      if (toggleNote(state, selected, d).ok) update(null)
      return
    }
    const result = place(state, selected, d)
    if (!result.ok) {
      if (result.reason === 'locked') say('这一格已经定了')
      return
    }
    if (!result.correct && state.status === 'playing') say(`不对，还剩 ${MISTAKES - state.mistakes} 次机会`)
    update(result.correct ? 'entry' : 'wrong', d, performance.now(), touch)
  }

  function tool(id, touch = false) {
    if (!playing()) return
    activity()
    if (id === 'note') {
      note = !note
      hudDirty = true
    } else if (id === 'undo') {
      if (undo(state).ok) update(null)
      else say('没有可以撤销的了')
    } else if (id === 'erase') {
      if (selected < 0) return say('先点一格')
      const old = state.cells[selected]
      if (erase(state, selected).ok) update('erase', old, performance.now(), touch)
      else say(isLocked(state, selected) ? '这一格已经定了' : '这一格是空的')
    } else if (id === 'hint') {
      const at = selected >= 0 && !isLocked(state, selected) ? selected : firstOpen(state)
      if (at < 0 || !hint(state, at).ok) return
      selected = at
      if (state.hints === 1 && state.status === 'playing') say('用了提示：这局不计入榜单')
      update('hint', state.cells[selected], performance.now(), touch)
    }
  }

  shell.on('pointerdown', (event) => {
    if (event.button !== 0) return
    const p = shell.point(event)
    const diff = g.diffs.find((item) => inRect(p, item))
    if (diff && diff.id !== state.diff) {
      event.preventDefault()
      shell.canvas.focus({ preventScroll: true })
      return setLevel(diff.id)
    }
    const i = g.cellAt(p)
    if (ending) {
      if (i >= 0 && !shell.cardOpen) showResult()
      return
    }
    event.preventDefault()
    shell.canvas.focus({ preventScroll: true })
    activity()
    const button = g.digits.find((item) => inRect(p, item)) ?? g.tools.find((item) => inRect(p, item))
    if (button) {
      if (!shell.reduced()) pressed = { item: button, until: performance.now() + 75 }
      const touch = event.pointerType === 'touch'
      if (typeof button.id === 'number') digit(button.id, touch)
      else tool(button.id, touch)
    } else if (i >= 0) pick(selected === i ? -1 : i)
  })

  shell.on('keydown', (event) => {
    if (!wrap.isConnected || wrap.offsetParent === null) return
    const active = document.activeElement
    if (active && active !== document.body && !wrap.contains(active)) return
    if (!playing() || shell.cardOpen || document.hidden || wrap.closest('[hidden], [aria-hidden="true"]')) return
    if (event.metaKey || event.ctrlKey || event.altKey || event.target?.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)) return
    const k = event.key
    let action
    if (/^[1-9]$/.test(k)) action = () => digit(Number(k))
    else if (k === 'Delete' || k === 'Backspace' || k === '0') action = () => tool('erase')
    else if (k.toLowerCase() === 'n') action = () => tool('note')
    else if (k.toLowerCase() === 'z') action = () => tool('undo')
    else if (k.toLowerCase() === 'h') action = () => tool('hint')
    else if (Object.hasOwn(direction, k)) {
      const [dy, dx] = direction[k]
      const from = selected < 0 ? 40 : selected
      action = () => pick(Math.max(0, Math.min(8, row(from) + dy)) * 9 + Math.max(0, Math.min(8, col(from) + dx)))
    }
    if (!action) return
    event.preventDefault()
    action()
  }, window)

  shell.on('visibilitychange', () => {
    const now = performance.now()
    if (document.hidden) {
      stopClock(now)
      save()
    } else {
      resumeClock(now)
      clockTick()
    }
  }, document)
  shell.on('pagehide', () => { if (playing()) save() }, window)

  function freeScene() {
    for (const image of pieces) image.width = image.height = 0
    pieces = []
  }
  function adapt(view) {
    if (sceneLayout !== view.layout) {
      sceneLayout = view.layout
      cancelImage?.()
      freeScene()
      cancelImage = loadImage(view.layout === 'landscape' ? wideUrl : sceneUrl, (image) => {
        pieces = prepareScene(image, view.layout === 'landscape')
        staticDirty = true
        shell.wake()
      })
    }
    if (layerVersion !== shell.layerVersion) {
      layerVersion = shell.layerVersion
      g = sudokuLayout(view)
      sheet.width = sheet.height = Math.ceil(g.board.w * view.pixelRatio)
      sheetDensity = sheet.width / g.board.w
      glyph?.destroy()
      glyph = glyphs(g.step, sheetDensity)
      staticDirty = hudDirty = boardDirty = true
    }
    if (staticDirty) {
      shell.paintStatic((ctx) => paintStatic(ctx, view, g, pieces))
      staticDirty = false
    }
  }

  shell.clearForeground = () => { /* 各区独立擦除，免得计时或星光清空整张画布。 */ }
  shell.renderAmbient = (ctx, now, view, version) => {
    if (version !== airVersion) {
      airVersion = version
      airDirty.length = 0
    }
    ambientStars(ctx, now, view, layerVersion === version ? g : sudokuLayout(view), airDirty)
    return false
  }

  function rebuildSheet(wave, omit) {
    const { x, y, w } = g.board
    paper.setTransform(sheetDensity, 0, 0, sheetDensity, -x * sheetDensity, -y * sheetDensity)
    paper.clearRect(x, y, w, w)
    highlights(paper, g, state, selected, focus)
    if (!wave) {
      for (let i = 0; i < 81; i++) if (i !== omit) cellContent(paper, g, state, glyph, i)
    }
  }

  function paintBoard(ctx, now, wave, motion, age) {
    const b = g.board
    const all = boardDirty || wave || ending || motion?.units.length
    const patch = all ? b : motion ? g.cells[motion.index] : lastPatch
    if (!patch) return
    const grow = all ? 0 : g.step * 1.42
    // 位移动效只复用一小块棋盘；波纹和终局才需要整盘重绘。
    const sx = Math.max(0, Math.floor((patch.x - b.x - grow) * sheetDensity))
    const sy = Math.max(0, Math.floor((patch.y - b.y - grow) * sheetDensity))
    const sw = Math.min(sheet.width - sx, Math.ceil((patch.x - b.x + patch.w + grow) * sheetDensity) - sx)
    const sh = Math.min(sheet.height - sy, Math.ceil((patch.y - b.y + patch.w + grow) * sheetDensity) - sy)
    const dx = b.x + sx / sheetDensity, dy = b.y + sy / sheetDensity, w = sw / sheetDensity, h = sh / sheetDensity
    if (boardDirty) rebuildSheet(wave, motion?.kind !== 'erase' ? motion?.index : -1)
    boardDirty = false
    lastPatch = motion ? patch : null
    ctx.save()
    ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip()
    ctx.clearRect(dx, dy, w, h)
    ctx.drawImage(sheet, sx, sy, sw, sh, dx, dy, w, h)
    if (wave) for (let i = 0; i < 81; i++) {
      if (state.cells[i]) cellContent(ctx, g, state, glyph, i, introPose(i, now - intro, g.step))
    }
    if (motion) {
      const pose = cellMotion(motion.kind, now - motion.at)
      if (pose.shake) pose.shift = pose.shake * Math.min(5, g.step * .13)
      if (motion.kind !== 'erase') cellContent(ctx, g, state, glyph, motion.index, pose)
      paintMove(ctx, g, motion, now - motion.at, glyph)
      if (motion.units.length && !ending?.won) sweep(ctx, g, motion.units, now - motion.at)
    }
    if (ending?.node) {
      ctx.fillStyle = '#070b1bb3'
      ctx.fillRect(b.x, b.y, b.w, b.w)
    } else if (ending?.won) finale(ctx, g, state, glyph, age)
    else if (ending) {
      ctx.globalAlpha = unit((age - 160) / 240)
      ctx.fillStyle = '#100e28d9'
      ctx.fillRect(b.x, b.y, b.w, b.w)
      text(ctx, '星光暂歇', b.x + b.w / 2, b.y + b.w / 2, { size: g.step * .85, color: WRONG, weight: 900 })
      ctx.globalAlpha = 1
    }
    ctx.restore()
  }

  shell.render = (ctx, now, _ambient, view) => {
    adapt(view)
    const calm = shell.reduced()
    if (intro !== -Infinity && (calm || now >= intro + INTRO)) {
      intro = -Infinity
      boardDirty = true
    }
    const wave = intro !== -Infinity
    if (move) {
      const duration = move.units.length ? MOVE_MS.units : MOVE_MS[move.kind]
      if (now >= move.at + duration || (calm && move.kind !== 'fade')) {
        move = null
        boardDirty = true
      }
    }
    const age = ending ? now - ending.at : 0
    if (ending && !ending.node && (calm || age >= (ending.won ? WIN : LOSE))) showResult()
    const animatingEnd = ending && !ending.node
    if (boardDirty || wave || move || animatingEnd) {
      paintBoard(ctx, now, wave, move, age)
    }
    if (pressed && (now >= pressed.until || calm)) pressed = null
    if (hudDirty || lastPress !== pressed) {
      lastPress = pressed
      hudDirty = false
      const { info: a, pad: b } = g
      ctx.clearRect(a.x - 5, a.y, a.w + 10, a.h + (g.wide ? 40 : 0))
      ctx.clearRect(b.x, b.y, b.w, b.h)
      hud(ctx, g, state, { time: time(now), count, left, selected, focus, note, press: pressed?.item, notice })
    }
    if (ending?.scoreNode) {
      const rolling = !calm && scoreRoll.moving(now)
      ending.scoreNode.textContent = resultTime(rolling ? scoreRoll.value(now) : ending.score)
      if (rolling) return true
      ending.scoreNode = null
    }
    return Boolean(wave || move || pressed || animatingEnd)
  }

  const api = {
    get board() { return 'sudoku-' + state.diff },
    setLevel,
    restart() { if (alive) begin(state.diff, false) },
    destroy() {
      if (!alive) return
      stopClock(performance.now())
      save()
      alive = false
      ending = null
      window.clearTimeout(noticeTimer)
      cancelImage?.()
      freeScene()
      glyph?.destroy()
      sheet.width = sheet.height = 0
      frame?.style.removeProperty('--sudoku-board-top')
      if (fitted) wrap.style.removeProperty('width')
      shell.destroy()
    },
  }

  Object.defineProperties(api, {
    state: { get: () => state },
    selected: { get: () => selected },
    elapsed: { get: () => Math.round(time()) },
    fx: { get: () => ({ ...shell.stats(), intro: intro !== -Infinity, ending: !!ending && !ending.node, sweep: move?.units.length ?? 0 }) },
    view: { get: () => ({
      ...shell.view, cellCss: g.step * shell.view.cssScale, glyphGrade: glyph?.grade,
      regions: [{ x: 0, y: 0, w: shell.view.width, h: shell.view.height, role: 'main' }],
    }) },
  })
  Object.assign(api, {
    select(i) { if (Number.isInteger(i) && g.cells[i]) pick(i) },
    digit, tool,
    locate(kind, index) {
      const region = kind === 'cell' ? g.cells[index] : (kind === 'tool' ? g.tools
        : kind === 'level' ? g.diffs : g.digits).find(({ id }) => id === index)
      return region && shell.page(region.x + region.w / 2, region.y + region.h / 2)
    },
    load({ puzzle, solution }) { begin(state.diff, false, { diff: state.diff, puzzle, solution }) },
    finish(status = 'won') {
      if (!playing()) return
      activity()
      if (status === 'won') {
        for (let i = 0; i < 81; i++) if (!isLocked(state, i)) place(state, i, Number(state.solution[i]))
      } else if (status === 'lost') {
        for (; state.status === 'playing';) {
          const i = firstOpen(state)
          if (i < 0) return
          const wrong = [1, 2, 3].find((d) => d !== state.cells[i] && d !== Number(state.solution[i]))
          place(state, i, wrong)
        }
      } else return
      if (state.status !== 'playing') update(null, 0, performance.now(), false)
    },
  })
  begin(progress.level, true)
  return api
}
