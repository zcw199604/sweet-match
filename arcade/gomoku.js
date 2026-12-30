// 五子棋：玉石木盘的新画面。画面部分来自 AnonChat（只收发「局面快照」），
// 底部的 mountGomoku 把本站的人机、同屏双人、悔棋和联机都转成同一种快照喂给它。
import * as core from '../gomoku-core.js'
import { loadImage } from './assets.js'

const art = name => new URL(`./art/scenes/${name}.webp`, import.meta.url).href
const sceneUrl = art('gomoku'), boardUrl = art('gomoku-board'), wideSceneUrl = art('gomoku-wide')

const SIZE = 15
const sideName = side => side === 1 ? '黑方' : '白方'

function element(tag, className, text) {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function svgNode(tag, attributes = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value))
  return node
}

function boardLines() {
  const svg = svgNode('svg', { class: 'jade-lines', viewBox: '0 0 15 15', 'aria-hidden': 'true' })
  const lines = svgNode('g', { class: 'jade-linework' })
  for (let i = 1; i < 14; i++) {
    const point = i + .5
    lines.append(svgNode('line', { x1: .5, y1: point, x2: 14.5, y2: point }))
    lines.append(svgNode('line', { x1: point, y1: .5, x2: point, y2: 14.5 }))
  }
  lines.append(svgNode('rect', { x: .5, y: .5, width: 14, height: 14, class: 'jade-line-border' }))
  svg.append(lines)
  for (const [x, y] of [[3.5, 3.5], [11.5, 3.5], [7.5, 7.5], [3.5, 11.5], [11.5, 11.5]]) {
    svg.append(svgNode('circle', { cx: x, cy: y, r: .11, class: 'jade-star' }))
  }
  return svg
}

function corners() {
  return Array.from({ length: 4 }, (_, index) => {
    const svg = svgNode('svg', { class: `jade-corner jade-corner-${index}`, viewBox: '0 0 100 100', 'aria-hidden': 'true' })
    svg.append(svgNode('path', { d: 'M4 70 V4 H70 M10 64 V10 H64 M17 55 V17 H55 M17 43 H36 V30 H26 V36 H31 M43 17 V36 H30 M5 83 Q20 80 20 65 Q32 72 41 63 Q49 55 42 48 Q36 43 30 48 Q25 53 30 57', fill: 'none' }))
    svg.append(svgNode('circle', { cx: 13, cy: 13, r: 3 }))
    return svg
  })
}

function winningLine(state) {
  if (state.status !== 'won' || state.last?.to == null) return []
  const at = state.last.to
  const row = Math.floor(at / SIZE), col = at % SIZE
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const line = [at]
    for (const sign of [-1, 1]) {
      let r = row + dr * sign, c = col + dc * sign
      while (r >= 0 && r < SIZE && c >= 0 && c < SIZE && state.board[r * SIZE + c]?.side === state.winner) {
        if (sign < 0) line.unshift(r * SIZE + c)
        else line.push(r * SIZE + c)
        r += dr * sign
        c += dc * sign
      }
    }
    if (line.length >= 5) return line
  }
  return []
}

function mountView(wrap, context) {
  let snapshot = context.snapshot
  let reconnecting = context.status === 'reconnecting'
  let visible = true, alive = true
  let lastActivity = Date.now()
  let fxTimer = 0, ambientTimer = 0
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const stats = { drops: 0, wins: 0, removals: 0, resets: 0 }
  const root = element('section', 'arcade-gomoku-next')
  const arena = element('div', 'jade-arena')
  const players = element('div', 'jade-players')
  const sides = [1, 2].map(side => {
    const box = element('div', 'jade-player')
    const token = element('i', `jade-token jade-token-${side}`)
    token.setAttribute('aria-hidden', 'true')
    const label = element('span', 'jade-player-label')
    const identity = element('span', 'jade-player-identity')
    const sideLabel = element('span', 'jade-player-side')
    const count = element('span', 'jade-player-count')
    const plaqueStatus = element('span', 'jade-plaque-status')
    plaqueStatus.setAttribute('aria-hidden', 'true')
    const seal = element('span', 'jade-victory-seal', '胜')
    label.append(identity, sideLabel, count)
    seal.hidden = true
    box.append(token, label, plaqueStatus, seal)
    players.append(box)
    return { box, identity, sideLabel, count, plaqueStatus, seal }
  })
  const status = element('p', 'jade-status')
  status.setAttribute('role', 'status')
  status.setAttribute('aria-live', 'polite')
  const frame = element('div', 'jade-frame')
  const board = element('div', 'jade-board gomoku-board')
  board.setAttribute('role', 'group')
  board.setAttribute('aria-label', '五子棋，15行15列')
  const effects = element('div', 'jade-effects')
  effects.setAttribute('aria-hidden', 'true')
  const grid = element('div', 'jade-grid')
  const cells = Array.from({ length: SIZE * SIZE }, (_, at) => {
    const cell = element('button', 'jade-cell')
    cell.type = 'button'
    cell.dataset.cell = at
    cell.addEventListener('click', () => click(at))
    grid.append(cell)
    return cell
  })
  board.append(boardLines(), grid, effects)
  frame.append(board, ...corners())
  arena.append(players, status, frame)
  root.append(arena)
  wrap.replaceChildren(root)

  const cancelImages = [
    loadImage(sceneUrl, image => {
      root.style.setProperty('--jade-scene', `url("${image.src}")`)
      root.closest('#game-stage')?.style.setProperty('--jade-scene', `url("${image.src}")`)
    }),
    loadImage(boardUrl, image => root.style.setProperty('--jade-wood', `url("${image.src}")`)),
  ]
  let wideCancel = null
  let resizeFrame = 0
  const stage = root.closest('#game-stage')
  const onlineFrame = root.closest('#game')
  const standalone = true
  function layout() {
    cancelAnimationFrame(resizeFrame)
    resizeFrame = requestAnimationFrame(() => {
      if (!alive) return
      const width = root.clientWidth
      const full = standalone && document.body.classList.contains('game-full')
      const wide = width >= (full ? 520 : 760) && width / Math.max(1, root.clientHeight) >= 1.2
      root.classList.toggle('jade-wide', wide)
      root.dataset.scene = wide ? 'wide' : 'portrait'
      if (wide && !wideCancel) {
        wideCancel = loadImage(wideSceneUrl, image => {
          root.style.setProperty('--jade-scene-wide', `url("${image.src}")`)
          stage?.style.setProperty('--jade-scene-wide', `url("${image.src}")`)
        })
      } else if (!wide && wideCancel) {
        wideCancel()
        wideCancel = null
        root.style.removeProperty('--jade-scene-wide')
        stage?.style.removeProperty('--jade-scene-wide')
      }
      let usableHeight, usableWidth
      if (full) {
        // 全屏容器已扣掉房间栏和退出按钮，别用棋盘当前顶边再扣一次。
        const hud = wide ? 0 : players.offsetHeight + status.offsetHeight + 9
        usableHeight = Math.max(0, arena.clientHeight - hud) * (window.innerHeight <= 600 || window.innerWidth <= 600 ? .98 : .92)
        const gap = 2 * Math.min(42, Math.max(12, window.innerWidth * .02))
        usableWidth = Math.max(0, (arena.clientWidth || width) - (wide ? (width < 760 ? 216 : 300) + gap : 0))
      } else {
        const frameRect = frame.getBoundingClientRect()
        const tail = Math.max(0, root.getBoundingClientRect().bottom - frameRect.bottom)
        usableHeight = Math.max(150, window.innerHeight - frameRect.top - tail - 34)
        const wideGap = Math.min(84, window.innerWidth * .04)
        usableWidth = Math.max(180, width - (wide ? width * .05 + 300 + wideGap : 0))
      }
      const edge = Math.min(usableWidth, usableHeight)
      root.style.setProperty('--jade-frame-max', `${edge}px`)
      if (onlineFrame instanceof HTMLElement && standalone && !full && window.innerWidth >= 760 && window.innerHeight > 600) {
        // 用高度限宽，避免缩窄后的棋盘反过来卡住外层宽度。
        onlineFrame.style.maxWidth = `${usableHeight * 1.75}px`
      } else if (onlineFrame instanceof HTMLElement) onlineFrame.style.removeProperty('max-width')
    })
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : null
  observer?.observe(root)
  const fullObserver = new MutationObserver(layout)
  if (standalone) fullObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] })
  window.addEventListener('resize', layout)
  stage?.classList.toggle('jade-gomoku-stage', true)
  layout()

  function ambient() {
    clearTimeout(ambientTimer)
    const active = visible && !document.hidden && !reduced?.matches && Date.now() - lastActivity < 30000
    root.toggleAttribute('data-ambient', active)
    if (active) ambientTimer = window.setTimeout(ambient, Math.max(1, 30000 - (Date.now() - lastActivity)))
  }
  function activity() {
    lastActivity = Date.now()
    ambient()
  }
  function clearEffects() {
    clearTimeout(fxTimer)
    delete root.dataset.fx
    root.classList.remove('jade-impact', 'jade-celebrating')
    status.classList.remove('jade-status-flash')
    effects.replaceChildren()
    grid.querySelectorAll('.jade-enter, .jade-win').forEach(node => node.classList.remove('jade-enter', 'jade-win'))
  }
  function cleanupLater(ms) {
    clearTimeout(fxTimer)
    fxTimer = window.setTimeout(clearEffects, ms)
  }
  const names = () => context.names ?? (snapshot.seat === 0 ? ['你', '对手'] : ['对手', '你'])
  function blocked() {
    return !alive || snapshot.result.over || snapshot.view.status !== 'playing' || snapshot.view.turn !== snapshot.seat + 1
  }
  function effectPoint(at, className) {
    const node = element('span', className)
    node.style.left = `${(at % SIZE + .5) * 100 / SIZE}%`
    node.style.top = `${(Math.floor(at / SIZE) + .5) * 100 / SIZE}%`
    effects.append(node)
    return node
  }
  function sparks(at, className = 'jade-spark', delay = 0) {
    for (let i = 0; i < 8; i++) {
      const particle = effectPoint(at, className)
      const angle = Math.PI * 2 * i / 8
      particle.style.setProperty('--dx', `${Math.cos(angle) * (16 + i % 3 * 5)}px`)
      particle.style.setProperty('--dy', `${Math.sin(angle) * (16 + i % 3 * 5)}px`)
      particle.style.animationDelay = `${delay}ms`
    }
  }
  function drop(at, opponent, quiet = false) {
    stats.drops++
    root.dataset.fx = 'drop'
    cells[at].firstElementChild?.classList.add('jade-enter')
    if (!reduced?.matches) {
      if (!quiet) root.classList.add('jade-impact')
      effectPoint(at, opponent ? 'jade-ring jade-ring-rival' : 'jade-ring')
      if (!quiet) sparks(at)
    }
    cleanupLater(opponent ? 800 : 650)
  }
  function win(line) {
    stats.wins++
    root.dataset.fx = 'win'
    if (reduced?.matches) { cleanupLater(100); return }
    const winner = snapshot.result.winner === snapshot.seat
    root.classList.add('jade-celebrating')
    const lastAt = snapshot.view.last.to
    const lastIndex = line.indexOf(lastAt)
    const start = Math.min(Math.max(0, lastIndex - 4), line.length - 5)
    line = line.slice(start, start + 5)
    line.forEach((at, index) => {
      const stone = cells[at].firstElementChild
      stone?.classList.add('jade-win')
      stone?.style.setProperty('--win-delay', `${index * 135}ms`)
    })
    const first = line[0], last = line[line.length - 1]
    const dr = Math.floor(last / SIZE) - Math.floor(first / SIZE)
    const dc = last % SIZE - first % SIZE
    const beam = effectPoint(first, 'jade-beam')
    beam.style.width = `${Math.hypot(dr, dc) * 100 / SIZE}%`
    beam.style.transform = `translateY(-50%) rotate(${Math.atan2(dr, dc)}rad)`
    beam.append(element('span', 'jade-beam-head'))
    const burst = effectPoint(last, 'jade-win-burst')
    burst.style.animationDelay = '540ms'
    if (winner) sparks(last, 'jade-spark jade-burst-spark', 540)
    const title = element('span', `jade-victory-title ${winner ? 'jade-victory-winner' : 'jade-victory-loser'}`, winner ? '五连珠' : '惜败')
    const rows = line.map(at => Math.floor(at / SIZE))
    title.style.top = Math.min(...rows) >= SIZE - 1 - Math.max(...rows) ? '10%' : '90%'
    effects.append(title)
    status.classList.add('jade-status-flash')
    clearTimeout(fxTimer)
    fxTimer = window.setTimeout(() => {
      effects.replaceChildren()
      root.classList.remove('jade-impact')
      delete root.dataset.fx
    }, 1800)
  }
  function removeStone(at, stone, wave) {
    stats.removals++
    const ghost = effectPoint(at, `jade-ghost ${reduced?.matches ? 'jade-ghost-fade' : wave ? 'jade-ghost-wave' : 'jade-ghost-undo'}`)
    ghost.append(stone.cloneNode(true))
    ghost.style.setProperty('--wave-delay', `${(Math.floor(at / SIZE) + at % SIZE) * 15}ms`)
  }
  function render(previous, animate, roundReset = false) {
    const state = snapshot.view
    const was = previous?.view
    const changes = []
    let removed = 0
    for (let at = 0; at < cells.length; at++) {
      const oldSide = was?.board[at]?.side
      const newSide = state.board[at]?.side
      if (oldSide !== newSide) {
        changes.push({ at, oldSide, newSide })
        if (oldSide && !newSide) removed++
      }
    }
    const isReset = roundReset && removed > 0 && !state.board.some(Boolean)
    if (isReset) stats.resets++
    for (const { at, oldSide, newSide } of changes) {
      const cell = cells[at]
      const oldStone = cell.firstElementChild
      if (oldStone && oldSide !== newSide) {
        if ((animate || isReset) && oldSide && !newSide) removeStone(at, oldStone, isReset)
        oldStone.remove()
      }
      if (newSide) {
        const stone = element('span', `jade-stone jade-stone-${newSide}`)
        stone.setAttribute('aria-hidden', 'true')
        cell.append(stone)
      }
    }
    const isBlocked = blocked()
    for (let at = 0; at < cells.length; at++) {
      const cell = cells[at], piece = state.board[at]
      cell.disabled = isBlocked
      cell.classList.toggle('jade-last', state.last?.to === at && Boolean(piece))
      cell.setAttribute('aria-pressed', 'false')
      cell.setAttribute('aria-label', `${Math.floor(at / SIZE) + 1}行${at % SIZE + 1}列，${piece ? sideName(piece.side) + '棋子' : '空位'}`)
    }
    root.dataset.turn = String(state.turn)
    root.classList.toggle('jade-can-play', !isBlocked)
    sides.forEach(({ box, identity, sideLabel, count, plaqueStatus, seal }, i) => {
      const current = state.status === 'playing' && !snapshot.result.over && state.turn === i + 1
      const winner = snapshot.result.over && snapshot.result.winner === i
      box.classList.toggle('jade-current', current)
      box.classList.toggle('jade-winner', winner)
      seal.hidden = !winner
      identity.textContent = names()[i]
      sideLabel.textContent = sideName(i + 1)
      count.textContent = `${state.board.filter(piece => piece?.side === i + 1).length} 子`
      plaqueStatus.textContent = snapshot.result.over
        ? winner ? '胜' : state.status === 'draw' ? '和棋' : snapshot.result.winner === null ? '' : '惜败'
        : current ? context.hotseat ? '请走棋' : i === snapshot.seat ? '轮到你' : '思考中' : ''
    })
    let text = state.status === 'won' ? `${sideName(state.winner)}获胜！` : state.status === 'draw' ? '本局和棋' : `${sideName(state.turn)} · 请走棋`
    if (context.hotseat) { /* 同屏双人没有「你」和「对手」之分 */ }
    else if (state.status === 'won') text += snapshot.result.winner === snapshot.seat || state.winner === snapshot.seat + 1 ? ' · 你赢了！' : ' · 你输了'
    else if (snapshot.result.over && state.status === 'playing') text = snapshot.result.winner === snapshot.seat ? '对手已离开 · 你获胜！' : '你已离开本局 · 对手获胜'
    else if (state.status === 'playing') text = !isBlocked ? '轮到你 · 请走棋' : `${names()[1 - snapshot.seat]}思考中…`
    status.textContent = text
    layout()
    context.setHud(`五子棋 · ${text} · ${state.moves} 手`)
    if (animate || isReset) {
      const added = changes.filter(change => !change.oldSide && change.newSide)
      if (added.length === 1 && removed === 0) {
        const line = winningLine(state)
        drop(added[0].at, added[0].newSide !== snapshot.seat + 1, line.length > 0 && snapshot.result.winner !== snapshot.seat)
        if (line.length) win(line)
      } else if (removed) {
        root.dataset.fx = isReset ? 'reset' : 'undo'
        cleanupLater(reduced?.matches ? 100 : 850)
      }
    }
  }
  function click(at) {
    activity()
    if (blocked()) return
    if (snapshot.view.board[at]) {
      if (!reduced?.matches) {
        const cell = cells[at]
        cell.classList.remove('jade-illegal')
        void cell.offsetWidth
        cell.classList.add('jade-illegal')
      }
      return
    }
    context.send({ to: at })
  }
  const offState = context.on('state', next => {
    const previous = snapshot
    const changedSeat = !context.hotseat && next.seat !== previous.seat
    const changedRound = next.round !== previous.round
    const abandoned = next.result.over && ['forfeit', 'abandoned'].includes(next.result.reason)
    const animate = !reconnecting && !changedSeat && !changedRound && next.version === previous.version + 1 && !abandoned
    const reset = !reconnecting && !changedSeat && next.round === previous.round + 1 && next.version === previous.version + 1 && !abandoned
    if (next.version !== previous.version || changedSeat || changedRound || reconnecting || abandoned) clearEffects()
    snapshot = next
    reconnecting = false
    render(previous, animate, reset)
  })
  const offStatus = context.on('status', value => {
    if (value === 'reconnecting') {
      reconnecting = true
      clearEffects()
    }
  })
  root.addEventListener('pointerdown', activity)
  root.addEventListener('keydown', activity)
  document.addEventListener('visibilitychange', ambient)
  const motionChanged = () => { clearEffects(); ambient() }
  reduced?.addEventListener?.('change', motionChanged)
  render(null, false)
  ambient()

  return {
    debug: {
      locate: (row, col) => {
        const rect = cells[row * SIZE + col]?.getBoundingClientRect()
        return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null
      },
      stats: () => ({ ...stats, effect: root.dataset.fx ?? null, ambient: root.hasAttribute('data-ambient') }),
    },
    setVisible(value) { visible = value; if (value) activity(); else ambient() },
    destroy() {
      alive = false
      offState()
      offStatus()
      cancelImages.forEach(cancel => cancel())
      wideCancel?.()
      observer?.disconnect()
      fullObserver.disconnect()
      window.removeEventListener('resize', layout)
      cancelAnimationFrame(resizeFrame)
      stage?.classList.remove('jade-gomoku-stage')
      stage?.style.removeProperty('--jade-scene')
      stage?.style.removeProperty('--jade-scene-wide')
      root.closest('#game')?.style.removeProperty('max-width')
      clearEffects()
      clearTimeout(ambientTimer)
      document.removeEventListener('visibilitychange', ambient)
      reduced?.removeEventListener?.('change', motionChanged)
      root.remove()
    },
  }
}

const HUMAN = 0, THINK_MS = 420
const button = (action, text) => {
  const node = element('button', 'classic-button', text)
  node.type = 'button'
  node.dataset.action = action
  return node
}

/** 本地对局：把 core 的状态包装成画面要的快照。换模式、悔棋、重开都只是推一张新快照。 */
function localGame(hotseat) {
  const listeners = new Set()
  let state = core.createState(), history = [], version = 0, round = 0, timer = 0, alive = true
  const over = () => state.status !== 'playing'
  const snapshot = () => ({
    view: state, version, round,
    // 同屏双人：谁走就是谁的座位；分出胜负后留在赢家那边，画面按「五连珠」庆祝。
    seat: !hotseat ? HUMAN : state.status === 'won' ? state.winner - 1 : state.turn - 1,
    result: { over: over(), winner: state.status === 'won' ? state.winner - 1 : null },
  })
  function push() {
    version++
    for (const listener of listeners) listener(snapshot())
    clearTimeout(timer)
    if (alive && !hotseat && !over() && state.turn === 2) {
      timer = setTimeout(() => { const move = core.chooseAiMove(state); if (move) play(move) }, THINK_MS)
    }
  }
  function play(move) {
    const result = core.applyMove(state, move)
    if (!result.ok) return
    history.push(state)
    state = result.state
    push()
  }
  return {
    context: {
      hotseat, status: 'live', names: hotseat ? ['玩家 1', '玩家 2'] : ['你', '电脑'], send: play,
      get snapshot() { return snapshot() },
      on(type, listener) { if (type === 'state') listeners.add(listener); return () => listeners.delete(listener) },
    },
    get state() { return state },
    get canUndo() { return history.length > 0 },
    onChange(listener) { listeners.add(listener) },
    undo() {
      if (!history.length) return
      state = history.pop()
      if (!hotseat) while (state.turn !== 1 && history.length) state = history.pop()
      push()
    },
    reset() { state = core.createState(); history = []; round++; push() },
    destroy() { alive = false; clearTimeout(timer); listeners.clear() },
  }
}

function onlineContext(online) {
  const snapshot = payload => ({ view: payload.view, seat: payload.seat, version: payload.version, round: payload.round ?? 0, result: payload.result ?? { over: false, winner: null } })
  return {
    get status() { return online.status },
    get snapshot() { return snapshot(online.state) },
    send: move => online.send(move),
    on: (type, listener) => online.on(type, type === 'state' ? payload => listener(snapshot(payload)) : listener),
  }
}

export function mountGomoku(wrap, { onHud = () => {}, online = null } = {}) {
  const root = element('section', 'classic-game gomoku-game'), host = element('div', 'gomoku-host')
  let game = null, view = null
  if (online) {
    root.append(host)
    wrap.replaceChildren(root)
    view = mountView(host, Object.create(onlineContext(online), { setHud: { value: onHud } }))
    return { restart() {}, destroy() { view.destroy(); root.remove() }, get state() { return online.view }, ...view.debug }
  }
  const tools = element('div', 'classic-tools board-tools'), label = element('label', '', '对弈 '), select = element('select', '')
  select.dataset.action = 'mode'
  select.append(new Option('人机（黑方）', 'ai'), new Option('同屏双人', 'local'))
  label.append(select)
  const undo = button('undo', '↶ 悔棋')
  tools.append(label, undo)
  root.append(tools, host)
  wrap.replaceChildren(root)
  function start() {
    view?.destroy()
    game?.destroy()
    game = localGame(select.value === 'local')
    const sync = () => { undo.disabled = !game.canUndo }
    game.onChange(sync)
    sync()
    view = mountView(host, Object.create(game.context, { setHud: { value: onHud } }))
  }
  select.addEventListener('change', start)
  undo.addEventListener('click', () => game.undo())
  start()
  return {
    restart: () => game.reset(),
    destroy() { view.destroy(); game.destroy(); root.remove() },
    get state() { return game.state },
    locate: (row, col) => view.debug.locate(row, col),
    stats: () => view.debug.stats(),
  }
}
