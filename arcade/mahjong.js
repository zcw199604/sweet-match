const sceneUrl = new URL('./art/scenes/mahjong.webp', import.meta.url).href
const wideUrl = new URL('./art/scenes/mahjong-wide.webp', import.meta.url).href
import { clearLandscapeHud, landscapeHud, landscapePanels, wideSwitch } from './mahjongWide.js'
import { createLevel, findPair, link, outcome, remaining, tick, timeBonus, useHint, useShuffle } from '../mahjong-core.js'
import { framePoint } from '../screen-frame.js'
import { mahjongBird } from './art/manifest.js'
import { loadImage } from './assets.js'
import { easeOut, floatFont, FLOAT_OUTLINE, floatText, goldRing, lightRibbon, mix, rollingNumber, spring, trail, unit, vibrate } from './fx.js'
import { canvasGame, inRect, roundRect, store, text } from './kit.js'
import { finaleLight, gradient, scenePainter, tilePainter, tilePigment } from './mahjongArt.js'

const W = 360
const H = 624
const TABLE_TOP = 128
const FLASH = 102
const MATCH_TIME = 790
const INTRO = 660
const SHUFFLE = 420
const WIN_PAUSE = 380
const WIN_IMPACT = WIN_PAUSE + 372
const END = { won: 1340, lost: 660 }
const BOARD_SCALE = 1.23
const BOARD_Y = 10 - TABLE_TOP * BOARD_SCALE
const WIDE = { width: 998, height: H, layout: 'landscape' }
const birdUrl = new URL('./art/sprites/mahjong-bird.webp', import.meta.url).href
const WIDE_VEIL_RADIUS = 325
const FINALE_Y = (H + TABLE_TOP) / 2 - 14
const SWITCH = {
  classic: { x: 58, y: 65, w: 62, h: 31 },
  move: { x: 120, y: 65, w: 63, h: 31 },
}
const NUMERALS = '一二三四五六七八九'
const tileName = (kind) => kind < 27 ? NUMERALS[kind % 9] + ['万', '筒', '条'][Math.floor(kind / 9)]
  : ['东风', '南风', '西风', '北风', '红中', '发财', '白板'][kind - 27]
const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
const MODE_NAME = { classic: '经典', move: '移动' }
const TOWARD = { none: '消牌后位置不变', down: '↓  向下靠拢', left: '←  向左靠拢', up: '↑  向上靠拢', right: '→  向右靠拢' }
const SERIF = '"Songti SC", "Noto Serif SC", "STSong", serif'
const SAVE = store('mahjong')
const PENDING = '正在提交成绩……'
const OFFLINE = '榜单暂时连不上，成绩没有提交'

function makeLayout(rows, cols) {
  const ratio = 1.23
  const tw = Math.min(84, (W - 30) / cols - 4, (H - TABLE_TOP - 25) / rows / ratio - 4)
  const th = tw * ratio
  const dx = tw + 4
  const dy = th + 4
  const x = (W - dx * cols + 4) / 2
  const y = TABLE_TOP + (H - TABLE_TOP - dy * rows + 4) / 2
  return {
    tw, th, x, y, dx, dy,
    origin: (r, c) => [x + c * dx, y + r * dy],
    center: (r, c) => [
      c < 0 ? x - 11 : c >= cols ? x + cols * dx + 7 : x + c * dx + tw / 2,
      r < 0 ? y - 11 : r >= rows ? y + rows * dy + 7 : y + r * dy + th / 2,
    ],
  }
}

function parseSave(data) {
  const progress = (p) => p && Number.isSafeInteger(p.level) && p.level >= 1 &&
    Number.isSafeInteger(p.best) && p.best >= 0 && p.best < p.level
  return data && Object.hasOwn(MODE_NAME, data.mode) && progress(data.classic) && progress(data.move) ? data : null
}
const cellKey = (r, c) => r + ',' + c
const same = (p, r, c) => p?.r === r && p.c === c

function plaque(ctx, x, y, w, h, radius, fill, stroke) {
  roundRect(ctx, x, y, w, h, radius)
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) {
    ctx.lineWidth = 1
    ctx.strokeStyle = stroke
    ctx.stroke()
  }
}

function drawHud(ctx, state, now, reduced, score) {
  plaque(ctx, 52, 10, W - 104, 91, 12, '#071d18ee', '#d6af6b83')
  const gold = gradient(ctx, 0, 16, 0, 40, [[0, '#fff1bb'], [.48, '#f4d590'], [1, '#d8ab59']])
  plaque(ctx, 58, 16, 82, 24, 6, gold, '#ffe7ab')
  text(ctx, `第 ${state.level} 关`, 99, 28, { size: 14, color: '#30200e', font: SERIF, weight: 900 })
  text(ctx, `${score} 分`, 300, 28, { size: 19, color: '#ffe2a0', align: 'right', weight: 800 })
  text(ctx, `${remaining(state) / 2} 对待消`, 183, 28, { size: 12, color: '#fff3d1' })

  const urgent = state.left < 15
  const fraction = unit(state.left / state.time)
  const width = 194 * fraction
  plaque(ctx, 58, 46, 194, 13, 7, '#17382d', urgent ? '#ad605b' : '#9d8250')
  if (width > 0) {
    ctx.save()
    roundRect(ctx, 58, 46, 194, 13, 7)
    ctx.clip()
    const fluid = gradient(ctx, 0, 46, 0, 59, urgent
      ? [[0, '#ffc1a3'], [.23, '#f87b65'], [.47, '#cb4a3a'], [.82, '#9b2c2d'], [1, '#e77460']]
      : [[0, '#fff1b6'], [.22, '#f9dc8c'], [.45, '#e6b75d'], [.8, '#ad7430'], [1, '#ebc16e']])
    ctx.globalAlpha = urgent && !reduced ? .83 + .17 * Math.sin(now / 255) : 1
    plaque(ctx, 58, 46, width, 13, 7, fluid)
    ctx.restore()
  }
  text(ctx, `${Math.ceil(state.left)} 秒`, 301, 52.5, { size: 12, color: urgent ? '#ffafa0' : '#ffebc6', align: 'right' })
  plaque(ctx, 58, 65, 125, 31, 9, '#1f4035', '#a489545e')
  for (const [key, { x, y, w, h }] of Object.entries(SWITCH)) {
    const active = key === state.mode
    if (active) {
      const sheen = gradient(ctx, 0, y + 2, 0, y + h - 2, [[0, '#fff3c9'], [.45, '#f7dc97'], [1, '#e2b55d']])
      plaque(ctx, x + 2, y + 2, w - 4, h - 4, 7, sheen, '#ffeac1')
    }
    text(ctx, MODE_NAME[key], x + w / 2, y + h / 2, {
      size: 14, color: active ? '#30200e' : '#fff2d0', weight: 800,
    })
  }
  text(ctx, TOWARD[state.gravity], 300, 81, { size: 12, color: '#fbe2ac', align: 'right' })
}

/**
 * @param {HTMLElement} wrap
 * @param {{ onHud?: (text: string) => void, onButtons?: (labels: Record<string, string | null>) => void,
 * onAnnounce?: (text: string) => void, onResult?: (board: string, score: number) => Promise<string> }} [options]
 */
export function mountMahjong(wrap, { onHud = (_text) => {}, onButtons = (_labels) => {}, onAnnounce = (_text) => {}, onResult } = {}) {
  const frame = wrap.closest('#game')
  const shell = canvasGame(wrap, {
    width: W, height: H, label: '麻将连连看棋盘。方向键移牌，回车或空格选牌，M 切换经典和移动。', layers: true,
    onLayout(view, full) {
      if (!frame || full || view.layout !== 'landscape') return
      const value = `${Math.round(wrap.getBoundingClientRect().top + window.scrollY)}px`
      if (frame.style.getPropertyValue('--mahjong-board-top') !== value) frame.style.setProperty('--mahjong-board-top', value)
    },
    responsive: ({ full, width, canvas }) => {
      if (wrap.closest('.online-embed')) return null
      if (full) {
        const aspect = canvas.width / canvas.height
        return aspect >= 1.34 ? { ...WIDE, width: H * aspect } : null
      }
      const availableHeight = Math.max(240, window.innerHeight - 220)
      // 外框随画布收窄后，用外层可用宽度判断是否继续保持横版。
      const room = frame?.parentElement?.getBoundingClientRect().width || width
      if (room < 630 || room < availableHeight * 1.08) return null
      return WIDE
    },
  })
  shell.canvas.tabIndex = 0
  shell.canvas.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight Enter Space M')
  let cursor = null
  let scene, sceneKey, offImage, sceneImage, sceneLayout
  let staticKey, artVersion = 0, ambientVersion = -1, wideVeilPainted = false
  const ambientDirty = []
  const dynamicTiles = []
  let bird, offBird
  const portrait = () => shell.view.layout === 'portrait'
  const boardScale = () => portrait() ? 1 : BOARD_SCALE
  const boardLeft = () => (shell.view.width - W * boardScale()) / 2
  const boardTop = () => portrait() ? 0 : BOARD_Y

  function syncArt(view) {
    const wide = view.layout === 'landscape'
    if (sceneLayout !== view.layout) {
      sceneLayout = view.layout
      sceneImage = undefined
      offImage?.()
      offImage = loadImage(wide ? wideUrl : sceneUrl, (image) => {
        sceneImage = image
        scene?.update(image)
        artVersion++
        shell.wake()
      })
    }
    // 拖动全屏窗口时复用横版底图，只等像素档位稳定后重建。
    const sceneWidth = wide ? Math.round(view.cacheWidth / 48) * 48 : W
    const density = view.cacheRatio
    const key = `${sceneLayout}/${sceneWidth}/${density}`
    if (key !== sceneKey) {
      scene?.destroy()
      scene = scenePainter(sceneWidth, H, density, wide, sceneImage)
      sceneKey = key
      artVersion++
    }
    const tilePhysical = layout.tw * view.pixelRatio * boardScale()
    paintTile.configure(view.cacheRatio * boardScale(), tilePhysical, bird)
    if (!offBird && tilePhysical >= 45) {
      offBird = loadImage(birdUrl, (image) => { bird = { image, cell: mahjongBird.cell }; shell.wake() })
    }
  }
  const progress = SAVE.get(parseSave) ?? { mode: 'classic', classic: { level: 1, best: 0 }, move: { level: 1, best: 0 } }
  const scoreRoll = rollingNumber()
  let state, layout, paintTile
  let alive = true
  let pick, pressed, error, hint, collapse, terminal
  const matches = []
  let finishLight
  let intro = -Infinity
  let last = 0
  let clock
  const slides = new Map()
  const isPlaying = () => !terminal
  const persist = () => SAVE.set(progress)

  function updateStatus() {
    onHud(`第 ${state.level} 关 · ${MODE_NAME[state.mode]} · 剩 ${remaining(state) / 2} 对 · ${state.score} 分`)
    onButtons({ hint: `提示 · ${state.hints}`, shuffle: `洗牌 · ${state.shuffles}` })
  }

  function begin(level, seed) {
    if (!Number.isSafeInteger(level) || level < 1) return
    const returnFocus = shell.cardOpen && wrap.contains(document.activeElement) && document.activeElement !== shell.canvas
    terminal = null
    cursor = null
    onAnnounce('')
    state = createLevel(level, seed, progress.mode)
    layout = makeLayout(state.rows, state.cols)
    paintTile?.destroy()
    paintTile = tilePainter(layout.tw, layout.th)
    staticKey = undefined
    scoreRoll.reset()
    shell.fx.reset()
    shell.closeCard()
    if (returnFocus) shell.canvas.focus({ preventScroll: true })
    shell.clearToast()
    pick = pressed = error = hint = collapse = null
    matches.length = 0
    slides.clear()
    last = performance.now()
    intro = shell.reduced() ? -Infinity : last
    window.clearInterval(clock)
    clock = window.setInterval(advanceClock, 125)
    updateStatus()
    shell.activity()
  }

  function advanceClock() {
    const now = performance.now()
    const elapsed = (now - last) / 1000
    last = now
    if (!isPlaying() || document.hidden) return
    const seconds = Math.ceil(state.left)
    tick(state, Math.min(elapsed, .5))
    if (state.left <= 0) finish('lost', now)
    if (seconds !== Math.ceil(state.left)) shell.wake()
  }

  function showResult() {
    const card = terminal
    if (!card || card.node) return
    discardMatches()
    card.shownAt = performance.now()
    card.node = shell.card({
      keepAmbient: card.won,
      title: card.won ? `第 ${card.level} 关 · 清台` : '时间到',
      tone: card.won ? 'won' : 'lost',
      ornament: card.won ? '◆' : '',
      stamp: card.record ? '新纪录' : '',
      result: card.won ? `${card.score + card.bonus} 分` : `还剩 ${card.pairs} 对 · ${card.score} 分`,
      best: `${MODE_NAME[card.mode]}最高通关：${card.best ? `第 ${card.best} 关` : '尚未通关'}`,
      detail: card.won ? `消牌 ${card.score} 分 · 时间奖励 ${card.bonus} 分` : '',
      note: card.note,
      buttons: card.won
        ? [{ label: '下一关', primary: true, action: () => begin(card.level + 1) },
          { label: '重玩本关', action: () => begin(card.level, card.seed) }]
        : [{ label: '重试本关', primary: true, action: () => begin(card.level, card.seed) },
          { label: '换个玩法', action: switchMode }],
    })
    if (document.activeElement === shell.canvas) card.node.parentElement.querySelector('.solo-primary')?.focus({ preventScroll: true })
    shell.wake()
  }

  function finish(end, now, touch = false) {
    if (terminal) return
    window.clearInterval(clock)
    const { level, mode, seed, score } = state
    const won = end === 'won'
    const record = won && level > progress[mode].best
    if (won) {
      const previous = progress[mode]
      progress[mode] = { level: Math.max(previous.level, level + 1), best: Math.max(previous.best, level) }
    }
    const board = mode === 'move' ? 'mahjong-move' : 'mahjong'
    const card = terminal = {
      won, record, level, mode, seed, score, bonus: won ? timeBonus(state) : 0,
      pairs: remaining(state) / 2, best: progress[mode].best, at: now,
      note: won ? (onResult ? PENDING : '') : '先消外圈，可以给里面的牌腾出路。',
      node: null, shownAt: 0, lightAge: 0,
    }
    discardMatches(won)
    if (won) {
      persist()
      if (onResult) {
        const notify = (message) => {
          if (!alive || terminal !== card) return
          card.note = message
          if (card.node) card.node.textContent = message
        }
        void onResult(board, level).then(notify, () => notify(OFFLINE))
      }
      vibrate(touch, 24)
      shell.fx.rain(W / 2, TABLE_TOP - 12, 100, now + WIN_PAUSE, W - 14)
    }
    if (shell.reduced()) showResult()
    else shell.wake()
  }

  function switchMode() {
    progress.mode = progress.mode === 'move' ? 'classic' : 'move'
    persist()
    begin(progress[progress.mode].level)
    onAnnounce(`已切换到${MODE_NAME[state.mode]}模式`)
  }

  function choose(r, c, touch = false) {
    if (!isPlaying() || !(state.grid[r]?.[c] >= 0)) return
    const name = tileName(state.grid[r][c])
    const now = performance.now()
    shell.activity()
    intro = -Infinity
    error = null
    if (!pick || same(pick, r, c)) {
      pick = pick ? null : { r, c, at: now }
      onAnnounce(`${name}，${pick ? '已选中' : '取消选中'}`)
      if (pick) vibrate(touch, 9)
      return
    }

    const first = pick
    const removed = [tilePose(first.r, first.c, now), tilePose(r, c, now)]
    const beforeScore = state.score
    const result = link(state, first, { r, c }, now / 1000)
    if (!result.ok) {
      pick = { r, c, at: now }
      error = { ...first, target: pick, at: now }
      onAnnounce(`${name}，配对失败，已选中`)
      return
    }

    pick = hint = pressed = null
    if (cursor && !occupied(cursor)) cursor = nearbyTile()
    onAnnounce(`${name}，配对成功`)
    const calm = shell.reduced()
    if (!calm) {
      const intensity = Math.min(5, state.combo)
      const ends = removed.map(({ x, y }) => [x + layout.tw / 2, y + layout.th * .45])
      const coords = result.path.map(([row, col]) => layout.center(row, col))
      coords[0] = ends[0]
      coords[coords.length - 1] = ends[1]
      if (matches.length === 4) shell.fx.drop(matches.shift())
      const match = {
        at: now, kind: result.kind, removed, ends, path: trail(coords), combo: state.combo,
        intensity, delta: state.score - beforeScore, sparked: -1,
      }
      matches.push(match)
      const powder = 4 + intensity
      for (const [x, y] of ends) {
        shell.fx.burst(x, y, 9 + intensity + powder, now + FLASH, {
          intensity, group: match, pigment: tilePigment(result.kind), powder,
        })
      }
    }
    scoreRoll.set(state.score, now)
    // 先读旧坐标再换索引，避免一列连续补位时覆盖另一张牌的轨迹。
    const carried = result.moves.map(({ from, to }) => {
      const [x, y] = tileOrigin(...from, now)
      return { from, to, slide: { x, y, at: now + (calm ? 0 : FLASH), duration: calm ? 100 : 220 } }
    })
    slides.delete(cellKey(first.r, first.c))
    slides.delete(cellKey(r, c))
    for (const { from } of carried) slides.delete(cellKey(...from))
    for (const { to, slide } of carried) slides.set(cellKey(...to), slide)
    if (result.shuffled) {
      startShuffle(now + (calm ? 0 : FLASH))
      shell.toast('没有能连的牌，已自动洗牌', 1350, ['没有能连的牌', '已自动洗牌'])
    }
    updateStatus()
    if (outcome(state) === 'won') finish('won', now, touch)
    else vibrate(touch, 14)
  }

  function startShuffle(now) {
    if (!shell.reduced()) collapse = { at: now }
  }

  function useProp(kind) {
    if (!isPlaying()) return
    shell.activity()
    const now = performance.now()
    if (kind === 'hint') {
      const pair = useHint(state)
      if (!pair) shell.toast(state.hints <= 0 ? '本关提示用完了' : '没有能连的牌')
      else hint = { pair, at: now }
    } else {
      if (useShuffle(state)) {
        intro = -Infinity
        pick = pressed = error = hint = null
        startShuffle(now)
      } else shell.toast('本关洗牌用完了')
    }
    updateStatus()
  }

  function tileOrigin(r, c, now) {
    const [x, y] = layout.origin(r, c)
    const sliding = slides.get(cellKey(r, c))
    if (!sliding || shell.reduced()) return [x, y]
    const p = easeOut(unit((now - sliding.at) / sliding.duration))
    return [mix(sliding.x, x, p), mix(sliding.y, y, p)]
  }

  function tilePose(r, c, now) {
    const calm = shell.reduced()
    let [x, y] = tileOrigin(r, c, now)
    let scale = 1, flip = 1, alpha = 1, back = false, glow = 0
    if (!calm && now < intro + INTRO) {
      const delay = (r + c) / (state.rows + state.cols - 2) * 417
      const p = unit((now - intro - delay) / 240)
      y -= 50 * (1 - easeOut(p))
      scale *= .91 + .09 * spring(p)
      alpha = unit(p * 3)
    }
    if (!calm && collapse && now >= collapse.at && now < collapse.at + SHUFFLE) {
      const p = (now - collapse.at) / SHUFFLE
      const bend = Math.sin(Math.PI * p)
      const turn = Math.cos(p * Math.PI * 2)
      flip = Math.max(.05, Math.abs(turn))
      back = turn < 0
      x = mix(x, W / 2 - layout.tw / 2, bend * .52)
      y = mix(y, (TABLE_TOP + H - layout.th) / 2, bend * .52)
      scale *= 1 - .16 * bend
    }
    const sliding = slides.get(cellKey(r, c))
    if (sliding && calm) alpha *= .42 + .58 * unit((now - sliding.at) / 100)
    const wrong = error && now < error.at + 240 && (same(error, r, c) || same(error.target, r, c))
    if (same(pick, r, c)) {
      glow = .93
      if (!calm) {
        const p = unit((now - pick.at) / 155)
        y -= spring(p) * 3
        scale *= 1 + .055 * spring(p)
      }
    }
    if (same(pressed, r, c) && now < pressed.until && !calm) {
      y -= 2
      glow = 1
    }
    if (wrong) {
      const p = unit((now - error.at) / 240)
      if (!calm) x += Math.sin(p * Math.PI * 6) * 5 * (1 - p)
      glow = Math.max(glow, 1 - p)
    }
    if (hint && now < hint.at + 2000 && hint.pair.some((pos) => same(pos, r, c))) {
      glow = Math.max(glow, calm ? 1 : .68 + Math.sin((now - hint.at) / 126) * .31)
    }
    return { x, y, scale, flip, alpha, back, glow, error: !!wrong }
  }

  function animatedCell(r, c, now) {
    return now < intro + INTRO || (collapse && now < collapse.at + SHUFFLE) ||
      slides.has(cellKey(r, c)) || same(pick, r, c) ||
      (same(pressed, r, c) && now < pressed.until) ||
      (error && now < error.at + 240 && (same(error, r, c) || same(error.target, r, c))) ||
      (hint && now < hint.at + 2000 && hint.pair.some((pos) => same(pos, r, c)))
  }

  function cellAt(p, now) {
    const { tw, th } = layout
    // 横版有静止层和交互层，先命中画在上层的活动牌。
    for (const moving of portrait() ? [null] : [true, false]) {
      for (let r = state.rows - 1; r >= 0; r--) for (let c = state.cols - 1; c >= 0; c--) {
        if (state.grid[r][c] < 0 || (moving !== null && moving !== Boolean(animatedCell(r, c, now)))) continue
        const { x, y, scale, flip, alpha } = tilePose(r, c, now)
        const w = tw * scale * flip, h = th * scale
        if (alpha > 0 && inRect(p, { x: x + (tw - w) / 2 - 2, y: y + (th - h) / 2 - 2, w: w + 4, h: h + 4 })) return { r, c }
      }
    }
    return null
  }

  const occupied = (p) => p && state.grid[p.r]?.[p.c] >= 0

  function nextTile(dx, dy) {
    const reference = cursor ?? pick
    let best = null, distance = Infinity
    for (let r = 0; r < state.rows; r++) for (let c = 0; c < state.cols; c++) {
      if (state.grid[r][c] < 0) continue
      if (!reference) return { r, c }
      const x = c - reference.c, y = r - reference.r
      const forward = x * dx + y * dy
      if (forward <= 0) continue
      // 优先同一行或列；稀疏牌阵仍可走到邻行或邻列。
      const cost = Math.abs(x * dy - y * dx) * Math.max(state.rows, state.cols) + forward
      if (cost < distance) { best = { r, c }; distance = cost }
    }
    return best ?? (occupied(reference) ? reference : null)
  }

  const nearbyTile = () => nextTile(1, 0) ?? nextTile(-1, 0) ?? nextTile(0, 1) ?? nextTile(0, -1)

  function clearCursor() {
    if (!cursor) return
    cursor = null
    shell.wake()
  }

  shell.on('blur', clearCursor)
  shell.on('keydown', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.isComposing || shell.cardOpen) return
    const key = event.key
    const arrow = Object.hasOwn(ARROWS, key)
    const select = key === 'Enter' || key === ' '
    const mode = key.toLowerCase() === 'm'
    if (!arrow && !select && !mode) return
    if (terminal && !select && !mode) return
    event.preventDefault()
    if (event.repeat && !arrow) return
    if (mode) { switchMode(); return }
    if (terminal) { showResult(); return }
    intro = -Infinity
    shell.activity()
    if (arrow) {
      const [x, y] = ARROWS[key]
      // 全屏模拟旋转时，方向键仍按眼前的方向走。
      const from = framePoint(0, 0), to = framePoint(x, y)
      const next = nextTile(to.x - from.x, to.y - from.y)
      if (!next) return
      cursor = next
      const name = tileName(state.grid[next.r][next.c])
      onAnnounce(`${name}，第 ${next.r + 1} 行第 ${next.c + 1} 列${same(pick, next.r, next.c) ? '，已选中' : ''}`)
    } else {
      if (!occupied(cursor)) cursor = occupied(pick) ? pick : nearbyTile()
      if (cursor) choose(cursor.r, cursor.c)
    }
  })

  shell.on('pointerdown', (event) => {
    if (event.button !== 0) return
    event.preventDefault()
    clearCursor()
    shell.activity()
    const point = shell.point(event)
    const other = state.mode === 'move' ? 'classic' : 'move'
    if (inRect(point, portrait() ? SWITCH[other] : wideSwitch(shell.view.width)[other])) return switchMode()
    const p = { x: (point.x - boardLeft()) / boardScale(), y: (point.y - boardTop()) / boardScale() }
    if (terminal) {
      if (!shell.cardOpen && p.y >= TABLE_TOP && inRect(p, { x: 0, y: 0, w: W, h: H })) showResult()
      return
    }
    const now = performance.now()
    if (now < intro + INTRO) { intro = -Infinity; return }
    const cell = cellAt(p, now)
    if (!cell) return
    choose(cell.r, cell.c, event.pointerType === 'touch')
    if (same(pick, cell.r, cell.c)) pressed = { ...cell, until: now + 78 }
  })
  const release = () => { if (pressed) { pressed = null; shell.wake() } }
  shell.on('pointerup', release, window)
  shell.on('pointercancel', release, window)
  shell.on('visibilitychange', () => { last = performance.now() }, document)

  function drawBoardFrame(ctx) {
    const { x, y, dx, dy } = layout
    const w = dx * state.cols - 4, h = dy * state.rows - 4
    plaque(ctx, x - 12, y - 12, w + 24, h + 24, 13, '#082c2354', '#ebc4824f')
    plaque(ctx, x - 8, y - 8, w + 16, h + 16, 10, '#091f1924', '#c6a36435')
    if (state.gravity !== 'none') {
      const edge = {
        down: [x + 6, y + h + 8, w - 12, 2], up: [x + 6, y - 10, w - 12, 2],
        left: [x - 10, y + 6, 2, h - 12], right: [x + w + 8, y + 6, 2, h - 12],
      }[state.gravity]
      plaque(ctx, ...edge, 1, '#ecc671b0')
    }
  }

  function drawBoard(ctx, now) {
    drawBoardFrame(ctx)
    for (let r = 0; r < state.rows; r++) for (let c = 0; c < state.cols; c++) {
      const kind = state.grid[r][c]
      if (kind < 0) continue
      const pose = tilePose(r, c, now)
      if (pose.alpha > 0) paintTile(ctx, pose.back ? -1 : kind, pose.x, pose.y, pose)
    }
  }

  function discardMatches(keepLast = false) {
    const count = Math.max(0, matches.length - Number(keepLast))
    for (const group of matches.splice(0, count)) shell.fx.drop(group)
  }

  function drawMatches(ctx, now, captionFade) {
    while (matches.length && now - matches[0].at >= MATCH_TIME) matches.shift()
    if (shell.reduced()) { matches.length = 0; return false }
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, TABLE_TOP, W, H - TABLE_TOP)
    ctx.clip()
    const labels = []
    for (const [index, match] of matches.entries()) {
      const age = now - match.at
      const { path, intensity } = match
      const step = Math.floor(age / 24)
      if (age < 200 && step !== match.sparked) {
        match.sparked = step
        shell.fx.sparks(...path(age / 200), 2, now, match)
      }
      if (age < FLASH) {
        const pulse = easeOut(unit(age / FLASH))
        for (const { x, y, scale, flip } of match.removed) {
          paintTile(ctx, match.kind, x, y - 2 * pulse, {
            scale: scale * (1 + pulse * .045), flip, glow: 1, flash: .14 + .8 * pulse,
          })
        }
      }
      lightRibbon(ctx, path, age, intensity)
      for (const [x, y] of match.ends) goldRing(ctx, x, y, unit((age - FLASH) / 350), 32 + intensity * 5)
      const p = unit((age - 90) / 565)
      if (p > 0 && p < 1) {
        const [midX, midY] = path(.5)
        const size = 16 + intensity * 1.7
        const caption = `+${match.delta}`
        ctx.font = floatFont(size)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        const { width, actualBoundingBoxLeft, actualBoundingBoxRight,
          actualBoundingBoxAscent, actualBoundingBoxDescent } = ctx.measureText(caption)
        const edge = 24 + FLOAT_OUTLINE / 2
        const wide = !portrait()
        const left = Math.max(edge, wide ? layout.x - 8 : 0) + Math.max(width / 2, actualBoundingBoxLeft ?? 0)
        const right = Math.min(W - edge, wide ? W - layout.x + 8 : W) - Math.max(width / 2, actualBoundingBoxRight ?? 0)
        const x = Math.max(left, Math.min(right, midX))
        const ascent = (actualBoundingBoxAscent ?? size / 2) + FLOAT_OUTLINE / 2
        const descent = (actualBoundingBoxDescent ?? size / 2) + FLOAT_OUTLINE / 2
        const top = wide ? Math.max(TABLE_TOP, layout.y - 8) + ascent : TABLE_TOP + size / 2 + 3
        const bottom = wide ? Math.min(H, layout.y + layout.dy * state.rows + 4) - descent : H - size / 2 - 4
        let row = Math.max(top, Math.min(bottom, midY + index * 16 - 38 * easeOut(p)))
        // 快速连消时分数各占一行，避免在同一处堆字。
        while (labels.some(([lx, ly]) => Math.abs(lx - x) < 69 && Math.abs(ly - row) < 23)) row += 24
        if (row <= bottom) {
          labels.push([x, row])
          ctx.save()
          ctx.globalAlpha = captionFade
          floatText(ctx, caption, x, row + easeOut(p) * 38, p, size, '#fff0a5')
          ctx.restore()
        }
      }
    }
    ctx.restore()
    return matches.length > 0
  }

  function rays(ctx, x, y, angle, radius, alpha, count = 12) {
    if (alpha <= 0) return
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    const light = ctx.createRadialGradient(0, 0, 1, 0, 0, radius)
    light.addColorStop(0, '#fff2ac')
    light.addColorStop(.35, '#e3a94a98')
    light.addColorStop(1, '#d98b3400')
    ctx.fillStyle = light
    ctx.globalAlpha = alpha
    ctx.beginPath()
    for (let i = 0; i < count; i++) {
      const theta = i * Math.PI * 2 / count
      const r = radius * (i % 2 ? .76 : 1)
      ctx.moveTo(0, 0)
      ctx.lineTo(Math.cos(theta - .09) * r, Math.sin(theta - .09) * r)
      ctx.lineTo(Math.cos(theta + .09) * r, Math.sin(theta + .09) * r)
      ctx.closePath()
    }
    ctx.fill()
    ctx.restore()
  }

  function drawCombo(ctx, now, captionFade) {
    const latest = matches.at(-1)
    if (!latest || latest.combo < 2 || terminal?.node || shell.reduced()) return
    const p = unit((now - latest.at) / 730)
    const y = (101 + TABLE_TOP) / 2
    const size = (13 + latest.intensity * 2.1) * (.8 + .2 * spring(unit(p * 5)))
    const label = `连击 ×${latest.combo}`
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 102, W, TABLE_TOP - 102)
    ctx.clip()
    ctx.globalAlpha = captionFade * unit(p * 17) * (1 - unit((p - .58) / .42))
    if (latest.intensity >= 5) rays(ctx, W / 2, y, now / 4700, 110, ctx.globalAlpha * .68)
    ctx.font = `900 ${size}px ${SERIF}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3.8
    ctx.strokeStyle = '#301b0b'
    ctx.strokeText(label, W / 2, y)
    ctx.lineWidth = 1.7
    ctx.strokeStyle = '#a96d21'
    ctx.strokeText(label, W / 2, y)
    ctx.fillStyle = gradient(ctx, 0, y - size / 2, 0, y + size / 2, [[0, '#fff4bd'], [.5, '#ffdd82'], [1, '#e5a344']])
    ctx.fillText(label, W / 2, y)
    ctx.restore()
  }

  function drawFinaleBase(ctx, now, age, prelude, calm, ambient) {
    if (!terminal || prelude) return 0
    const card = terminal
    const { won } = card
    if ((age >= END[won ? 'won' : 'lost'] || calm) && !card.node) showResult()
    const elapsed = Math.max(0, age - (won ? WIN_PAUSE : 0))
    const entrance = card.node ? 1 : easeOut(unit(elapsed / 265))
    ctx.save()
    ctx.globalAlpha = entrance * (won ? .39 : .68)
    if (portrait()) {
      ctx.fillStyle = won ? '#041611' : '#060d0b'
      ctx.fillRect(0, TABLE_TOP - 7, W, H - TABLE_TOP + 7)
    } else {
      // 用径向渐隐延伸过牌阵边线，避免压暗出现竖直切口。
      const veil = ctx.createRadialGradient(W / 2, FINALE_Y, 0, W / 2, FINALE_Y, WIDE_VEIL_RADIUS)
      veil.addColorStop(0, '#060d0b')
      veil.addColorStop(.53, '#060d0b')
      veil.addColorStop(.79, '#060d0ba6')
      veil.addColorStop(1, '#060d0b00')
      ctx.fillStyle = veil
      ctx.fillRect(W / 2 - WIDE_VEIL_RADIUS, FINALE_Y - WIDE_VEIL_RADIUS, WIDE_VEIL_RADIUS * 2, WIDE_VEIL_RADIUS * 2)
      wideVeilPainted = true
    }
    if (won) {
      if (portrait()) {
        ctx.beginPath()
        ctx.rect(0, TABLE_TOP, W, H - TABLE_TOP)
        ctx.clip()
      }
      if (!calm && (!card.node || ambient)) card.lightAge = elapsed
      const strength = card.node ? 1 - .52 * unit((now - card.shownAt) / 360) : entrance
      finishLight.draw(ctx, W / 2, FINALE_Y, card.lightAge, calm ? .4 : strength)
      if (!card.node) {
        ctx.globalAlpha = 1
        goldRing(ctx, W / 2, FINALE_Y, unit((age - WIN_IMPACT) / 460), 220, 4.5)
      }
    }
    ctx.restore()
    return card.node ? 0 : unit(elapsed / 390)
  }

  function drawFinaleTitle(ctx, p) {
    if (!p) return
    const { won, score, bonus } = terminal
    const scale = won ? mix(1.54, 1, spring(p)) : mix(.93, 1, p)
    const alpha = unit(p * 5)
    if (won) finishLight.backdrop(ctx, W / 2, FINALE_Y, scale, alpha * .97)
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(W / 2, FINALE_Y)
    ctx.scale(scale, scale)
    const title = won ? '金玉满堂' : '时辰已到'
    ctx.font = `900 40px ${SERIF}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 7
    ctx.strokeStyle = '#14150b'
    ctx.strokeText(title, 0, 0)
    const gold = gradient(ctx, 0, -22, 0, 23, [[0, '#fff7cf'], [.3, '#ffe7a4'], [.48, '#d8a351'], [.61, '#f8d483'], [1, '#d99b44']])
    text(ctx, title, 0, 0, { size: 40, color: gold, font: SERIF, weight: 900 })
    text(ctx, won ? `第 ${terminal.level} 关 · 清台` : `还剩 ${terminal.pairs} 对`, 0, 35, { size: 15, color: '#fff0c5' })
    if (won) text(ctx, `${Math.round((score + bonus) * easeOut(p))} 分`, 0, 65, { size: 19 })
    ctx.restore()
  }

  function boardTransform(ctx) {
    ctx.translate(boardLeft(), boardTop())
    ctx.scale(boardScale(), boardScale())
  }

  function paintLandscapeBase(now, view) {
    const steady = []
    dynamicTiles.length = 0
    for (let r = 0; r < state.rows; r++) for (let c = 0; c < state.cols; c++) {
      const kind = state.grid[r][c]
      if (kind < 0) continue
      const animated = animatedCell(r, c, now)
      if (animated) dynamicTiles.push([kind, r, c])
      else steady.push([kind, r, c])
    }
    const key = `${shell.layerVersion}/${artVersion}/${state.level}/${state.mode}/${steady}`
    if (key === staticKey) return
    staticKey = key
    shell.paintStatic((ctx) => {
      scene.draw(ctx, now, false, view.width)
      landscapePanels(ctx, view.width, state, TOWARD[state.gravity], view.pixelRatio)
      ctx.save()
      boardTransform(ctx)
      drawBoardFrame(ctx)
      for (const [kind, r, c] of steady) paintTile(ctx, kind, ...layout.origin(r, c))
      ctx.restore()
    })
  }

  shell.clearForeground = (ctx, view) => {
    // 动画只在牌桌和两块读数区变化，不去清空全屏透明层。
    const radius = wideVeilPainted ? WIDE_VEIL_RADIUS * boardScale() + 8 : W * boardScale() / 2 + 22
    ctx.clearRect(view.width / 2 - radius, 0, radius * 2, view.height)
    wideVeilPainted = false
    clearLandscapeHud(ctx, view.width)
  }

  shell.renderAmbient = (ctx, now, view, version) => {
    if (!scene || terminal?.node) {
      for (const box of ambientDirty.splice(0)) ctx.clearRect(...box)
      return Boolean(terminal?.node && terminal.won)
    }
    if (ambientVersion !== version) {
      ambientVersion = version
      ambientDirty.length = 0
      ctx.clearRect(0, 0, view.width, view.height)
    }
    scene.ambient(ctx, now, view.width, ambientDirty)
    return false
  }

  shell.render = (ctx, now, ambient, view) => {
    for (const [key, slide] of slides) if (now >= slide.at + slide.duration) slides.delete(key)
    if (collapse && now >= collapse.at + SHUFFLE) collapse = null
    if (hint && now >= hint.at + 2000) hint = null
    syncArt(view)
    const beamDensity = view.cacheRatio * boardScale()
    if (terminal?.won && finishLight?.density !== beamDensity) {
      finishLight?.destroy()
      finishLight = finaleLight(beamDensity)
    }
    if (terminal?.won && finishLight?.pending) finishLight.prepare()
    else if (paintTile.prepare()) artVersion++
    if (portrait()) scene.draw(ctx, now, ambient && !terminal?.node, view.width)
    else paintLandscapeBase(now, view)
    ctx.save()
    boardTransform(ctx)
    const calm = shell.reduced()
    const age = terminal ? now - terminal.at : 0
    const prelude = !calm && terminal?.won && !terminal.node && age < WIN_PAUSE
    const captionFade = prelude ? unit((WIN_PAUSE - age) / 100) : 1
    const shakeAge = terminal?.won && !terminal.node && !calm ? age - WIN_IMPACT : -1
    ctx.save()
    if (shakeAge >= 0 && shakeAge < 190) {
      const amplitude = 3.4 * (1 - shakeAge / 190) ** 2
      ctx.translate(Math.sin(shakeAge / 10) * amplitude, Math.cos(shakeAge / 15) * amplitude * .55)
    }
    if (portrait()) drawBoard(ctx, now)
    else for (const [kind, r, c] of dynamicTiles) {
      const pose = tilePose(r, c, now)
      if (pose.alpha > 0) paintTile(ctx, pose.back ? -1 : kind, pose.x, pose.y, pose)
    }
    if (!terminal && occupied(cursor)) {
      const { x, y, scale } = tilePose(cursor.r, cursor.c, now)
      const { tw, th } = layout
      ctx.save()
      ctx.translate(x + tw / 2, y + th / 2)
      ctx.scale(scale, scale)
      const box = [-tw / 2 - 1, -th / 2 - 1, tw + 2, th + 2]
      ctx.lineWidth = 3.8
      ctx.strokeStyle = '#122c3d'
      ctx.strokeRect(...box)
      ctx.lineWidth = 1.8
      ctx.strokeStyle = '#bdf5ff'
      ctx.strokeRect(...box)
      ctx.restore()
    }
    const matching = (!terminal || prelude) && drawMatches(ctx, now, captionFade)
    if (terminal && !prelude && matches.length) discardMatches()
    const title = drawFinaleBase(ctx, now, age, prelude, calm, ambient)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, TABLE_TOP, W, H - TABLE_TOP)
    ctx.clip()
    ctx.globalAlpha = captionFade
    const particles = shell.fx.draw(ctx, now)
    ctx.restore()
    drawFinaleTitle(ctx, title)
    ctx.restore()
    if (portrait()) {
      drawHud(ctx, state, now, calm || !isPlaying(), calm ? state.score : Math.round(scoreRoll.value(now)))
      if (!terminal || prelude) drawCombo(ctx, now, captionFade)
    }
    ctx.restore()
    if (!portrait()) {
      const latest = matches.at(-1)
      landscapeHud(ctx, view.width, state, now, calm || !isPlaying(), calm ? state.score : Math.round(scoreRoll.value(now)),
        (!terminal || prelude) && latest?.combo > 1 ? latest.combo : 0, captionFade, shell.sideNotice(now))
    }
    const tilesPending = paintTile.pending() || (terminal?.won && finishLight?.pending)
    if (shell.cardOpen) return particles || tilesPending
    if (calm) return slides.size > 0 || tilesPending
    return Boolean(tilesPending || matching || terminal || particles || slides.size || collapse || hint ||
      now < intro + INTRO || (pick && now < pick.at + 155) || (pressed && now < pressed.until) ||
      (error && now < error.at + 240) || scoreRoll.moving(now) || (isPlaying() && state.left < 15))
  }

  const api = {
    get board() { return state.mode === 'move' ? 'mahjong-move' : 'mahjong' },
    restart() { begin(state.level, state.seed) },
    hint() { useProp('hint') },
    shuffle() { useProp('shuffle') },
    destroy() {
      alive = false
      terminal = null
      window.clearInterval(clock)
      offImage?.()
      offBird?.()
      paintTile?.destroy()
      scene?.destroy()
      finishLight?.destroy()
      frame?.style.removeProperty('--mahjong-board-top')
      shell.destroy()
    },
  }
  Object.defineProperties(api, {
    state: { get: () => state },
    fx: { get: () => ({ ...shell.stats(), matches: matches.length }) },
    playMode: { get: () => progress.mode },
    view: { get: () => ({
      layout: shell.view.layout, pixelRatio: shell.view.pixelRatio,
      tileCss: layout.tw * boardScale() * shell.view.cssScale, tileCache: paintTile.stats(),
    }) },
  })
  Object.assign(api, {
    mode: switchMode,
    choose,
    pair: () => findPair(state),
    locate(r, c) {
      const { x, y } = tilePose(r, c, performance.now())
      return shell.page(boardLeft() + (x + layout.tw / 2) * boardScale(), boardTop() + (y + layout.th * .45) * boardScale())
    },
    locateSwitch(id) {
      const { x, y, w, h } = (portrait() ? SWITCH : wideSwitch(shell.view.width))[id]
      return shell.page(x + w / 2, y + h / 2)
    },
    goto(level, seed) { begin(level, seed) },
  })
  begin(progress[progress.mode].level)
  return api
}
