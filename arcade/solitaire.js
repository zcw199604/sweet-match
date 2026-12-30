const portraitUrl = new URL('./art/scenes/solitaire.webp', import.meta.url).href
const wideUrl = new URL('./art/scenes/solitaire-wide.webp', import.meta.url).href
import {
  autoStep, bestTarget, canAutoFinish, canMove, cardsAt, deal, drawStock, findHint, isWon, label, moveCards, undo,
} from '../solitaire-core.js'
import { loadImage } from './assets.js'
import { floatText, goldRing, rollingNumber, unit, vibrate } from './fx.js'
import { canvasGame, inRect, store } from './kit.js'
import {
  ambientFoil, cardPainter, loadCourts, outline, paintNotice, paintSolitaireHud, paintSolitaireScene, paintWinTitle, pip, recycleMark,
} from './solitaireArt.js'
import { CASCADE, TITLE_HOLD, cascadePainter, movePose } from './solitaireFx.js'
import { COMPACT, PORTRAIT, WIDE, cardPositions, center, hitSource, hitTarget, solitaireLayout, sourceBox } from './solitaireLayout.js'
import { HINT_MS, cardId, readSolitaire } from './solitaireSave.js'

const SAVE = store('solitaire')
const MODE = { 1: '抽一张', 3: '抽三张' }
const PENDING = '正在提交成绩……'
const OFFLINE = '榜单暂时连不上，成绩没有提交'
const INTRO = 682
const NOTICE_FADE = 320
const textTime = (ms) => {
  const n = Math.floor(ms / 1000)
  const tail = String(n % 60).padStart(2, '0')
  return n < 3600 ? `${String(Math.floor(n / 60)).padStart(2, '0')}:${tail}`
    : `${Math.floor(n / 3600)}:${String(Math.floor(n / 60) % 60).padStart(2, '0')}:${tail}`
}
const scoreTime = (score) => `${textTime(score * 100)}.${Math.floor(score) % 10}`
const topStops = [0, 1, 3, 4, 5, 6]
const topCursor = (i) => i === 0 ? { from: 'stock' } : i === 1 ? { from: 'waste' } : { from: 'found', pile: i - 2 }
const keyboardTool = { z: 'undo', h: 'hint', a: 'auto' }
const toSource = (t, state) => ({ from: t.to, pile: t.pile, index: t.to === 'tab' ? state.tableau[t.pile].length - 1 : undefined })
const cardsLabel = (cards) => cards.length > 1 ? `${label(cards[0])}起的 ${cards.length} 张牌` : label(cards[0])
const targetLabel = (to) => to.to === 'found' ? `第 ${to.pile + 1} 个收牌区` : `第 ${to.pile + 1} 列`

/**
 * @param {HTMLElement} wrap
 * @param {{ onHud?: (text: string) => void, onButtons?: (labels: Record<string, string | null>) => void,
 * onAnnounce?: (text: string) => void, onResult?: (board: string, score: number) => Promise<string> }} [options]
 */
export function mountSolitaire(wrap, { onHud = (_text) => {}, onButtons = (_labels) => {}, onAnnounce = (_text) => {}, onResult } = {}) {
  const frame = wrap.closest('#game')
  let compactWidth = ''
  const shell = canvasGame(wrap, {
    ...PORTRAIT,
    label: '纸牌接龙。方向键选牌，回车或空格拿牌、放牌，F 自动移牌，D 翻牌，Z 撤销，H 提示，A 自动收牌。',
    layers: true,
    portraitLayers: true,
    allowAmbient: () => !terminal && visible(),
    responsive({ full, width, canvas }) {
      if (full && canvas.width && canvas.height) {
        const aspect = canvas.width / canvas.height
        if (aspect >= 1.28) return { ...WIDE, width: WIDE.height * aspect }
        const height = Math.max(COMPACT, PORTRAIT.width / aspect)
        return { ...PORTRAIT, height, width: height * aspect }
      }
      const room = frame?.parentElement?.getBoundingClientRect().width || width
      if (room >= 640) return WIDE
      const height = Math.round(Math.min(PORTRAIT.height, COMPACT + Math.max(0, window.innerHeight - 620) * 1.02))
      return { ...PORTRAIT, height }
    },
    onLayout(view, full) {
      const top = Math.round(wrap.getBoundingClientRect().top + window.scrollY)
      const reserve = view.height === COMPACT ? 6 : Math.min(84, 24 + (view.height - COMPACT) * .27)
      const room = Math.max(240, window.innerHeight - top - reserve)
      const next = !full && view.layout === 'portrait'
        ? `min(100%, ${Math.min(406, Math.floor(room * view.width / view.height))}px)` : ''
      if (next !== compactWidth) { wrap.style.width = next; compactWidth = next }
      if (frame && !full && view.layout === 'landscape') {
        const pos = `${top}px`
        if (frame.style.getPropertyValue('--solitaire-board-top') !== pos) frame.style.setProperty('--solitaire-board-top', pos)
      }
    },
  })
  const { canvas } = shell
  canvas.tabIndex = 0
  canvas.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight Enter Space F D Z H A Escape M')
  const saved = SAVE.get(readSolitaire)
  const best = saved?.best ?? {}
  const games = saved?.games ?? {}
  const cardArt = cardPainter(), cascade = cascadePainter(), roll = rollingNumber()
  const cancelCourts = loadCourts((color, image) => {
    cardArt.setCourt(color, image)
    shell.wake()
  })
  const images = new Map(), imageJobs = new Map()
  const airDirty = []
  let airVersion, layerVersion, g = solitaireLayout(shell.view), positions
  let state, terminal, alive = true, intro = -Infinity
  let elapsed = 0, anchor = null, started = false, clockTimer, second = -1
  let auto = false, autoTimer, noticeTimer, notice, hint, flash
  let press, drag, lastTap, cursor, held
  let flights = [], staticDirty = true, broadFrame = false
  const time = (now = performance.now()) => elapsed + (anchor === null ? 0 : Math.max(0, now - anchor))
  const visible = () => !document.hidden && wrap.isConnected && wrap.offsetParent !== null && !wrap.closest('[hidden], [aria-hidden="true"]')
  const playing = () => alive && !terminal
  const boardId = () => `solitaire-${state.draw}`
  const refresh = () => { positions = cardPositions(g, state) }
  const collected = () => state.foundations.reduce((n, f) => n + f.length, 0)
  const publish = () => onHud(`${MODE[state.draw]} · 用时 ${textTime(time())} · ${state.moves} 步 · 已收 ${collected()} 张`)
  const write = () => {
    const now = performance.now()
    games[state.draw] = {
      game: state, elapsed: Math.round(time(now)), started, auto,
      hintMs: hint ? Math.max(0, Math.round(hint.until - now)) : 0,
      result: terminal ? { score: terminal.score, record: terminal.record } : null,
    }
    SAVE.set({ version: 2, draw: state.draw, games, best })
  }

  function clockTick() {
    if (!visible()) { syncVisibility(); return }
    const next = Math.floor(time() / 1000)
    if (next === second) return
    second = next
    if (next % 5 === 0) write()
    publish()
    shell.wake()
  }

  function stopClock() {
    elapsed = time()
    anchor = null
    window.clearInterval(clockTimer)
    clockTimer = undefined
  }

  function startClock() {
    if (!started || !playing() || !visible() || anchor !== null) return
    anchor = performance.now()
    second = Math.floor(elapsed / 1000)
    clockTimer = window.setInterval(clockTick, 250)
  }

  function say(message, caption = '', duration = 1800) {
    onAnnounce(message)
    window.clearTimeout(noticeTimer)
    notice = caption ? { text: caption, until: performance.now() + duration } : null
    if (notice) {
      const expire = () => shell.wake()
      const until = notice.until
      noticeTimer = window.setTimeout(() => {
        if (shell.reduced() && performance.now() < until) noticeTimer = window.setTimeout(expire, until - performance.now() + 1)
        else expire()
      }, until - performance.now() - (shell.reduced() ? 0 : NOTICE_FADE - 1))
    }
    shell.wake()
  }

  function cancelPress() {
    const id = press?.id
    press = drag = null
    if (id !== undefined && canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id)
  }

  function clearUI() {
    cancelPress()
    window.clearTimeout(autoTimer)
    autoTimer = undefined
    window.clearTimeout(noticeTimer)
    cursor = held = lastTap = hint = flash = null
    notice = null
    flights = []
    shell.fx.reset()
    cascade.reset()
    roll.reset()
  }

  function begin(draw, restore = null) {
    if (!alive) return
    stopClock()
    clearUI()
    shell.closeCard()
    state = restore?.game ?? deal(draw)
    terminal = null
    elapsed = restore?.elapsed ?? 0
    started = restore?.started ?? false
    auto = Boolean(restore?.auto && canAutoFinish(state))
    intro = !restore?.game && !shell.reduced() ? performance.now() : -Infinity
    refresh()
    if (restore?.result) {
      terminal = summary(restore.result.score, restore.result.record, -Infinity, '本局已结算')
      showResult()
    }
    onButtons({ mode: MODE[state.draw] })
    publish()
    onAnnounce(`${MODE[state.draw]} · ${terminal ? '本局已结算' : started ? '已恢复牌局' : '新牌局'}`)
    if (restore?.hintMs) showHint(findHint(state), restore.hintMs)
    startClock()
    write()
    scheduleAuto()
    shell.activity()
  }

  function summary(score, record, at, note) {
    return { at, score, record, draw: state.draw, board: boardId(), moves: state.moves, best: best[state.draw], note }
  }

  function showResult() {
    const result = terminal
    if (!result || result.node) return
    flights = []
    cascade.reset()
    const focusCard = document.activeElement === canvas
    result.node = shell.card({
      title: '满堂彩', result: scoreTime(result.score), tone: 'won', ornament: '◆',
      stamp: result.record ? '新纪录' : '',
      detail: `${MODE[result.draw]} · ${result.moves} 步 · 全部收齐`,
      best: `${MODE[result.draw]}最快：${scoreTime(result.best ?? result.score)}`, note: result.note,
      buttons: [
        { label: '再来一局', primary: true, action: () => begin(result.draw) },
        { label: result.draw === 1 ? '改抽三张' : '改抽一张', action: () => mode() },
      ],
    })
    if (!shell.reduced() && Number.isFinite(result.at)) {
      result.scoreNode = result.node.parentElement.querySelector('.solo-result-score')
      roll.set(result.score, performance.now())
    }
    if (focusCard) result.node.parentElement.querySelector('.solo-primary')?.focus({ preventScroll: true })
    shell.wake()
  }

  function finish(now, touch) {
    if (terminal || !isWon(state)) return
    stopClock()
    cancelPress()
    auto = false
    window.clearTimeout(autoTimer)
    autoTimer = undefined
    elapsed = Math.round(elapsed)
    const score = Math.max(1, Math.round(elapsed / 100))
    const record = !best[state.draw] || score < best[state.draw]
    if (record) best[state.draw] = score
    const result = terminal = summary(score, record, now, onResult ? PENDING : '')
    write()
    publish()
    say(`满堂彩，全部收齐。用时 ${scoreTime(score)}，${state.moves} 步`)
    if (onResult) {
      const receive = (message) => {
        if (!alive || terminal !== result) return
        result.note = message
        if (result.node) result.node.textContent = message
      }
      void Promise.resolve(onResult(result.board, score)).then(receive, () => receive(OFFLINE))
    }
    vibrate(touch, 24)
    if (shell.reduced()) showResult()
    shell.activity()
  }

  function syncVisibility() {
    if (!alive) return
    if (visible()) {
      startClock()
      scheduleAuto()
    } else {
      stopClock()
      cancelPress()
      lastTap = null
      window.clearTimeout(autoTimer)
      autoTimer = undefined
      write()
    }
    shell.wake()
  }

  function afterMove(now, touch) {
    started = true
    startClock()
    hint = held = null
    if (isWon(state)) { finish(now, touch); return }
    publish()
    write()
    shell.activity()
    vibrate(touch, 10)
  }

  function animate(before, now, { dropped, stock = false } = {}) {
    const reduced = shell.reduced()
    const previous = new Map(before.cards.map((b) => [cardId(b.card), b]))
    const dragged = new Map(dropped?.boxes.map((b) => [cardId(b.card), b]))
    flights = []
    for (const to of positions.cards) {
      const id = cardId(to.card)
      const existing = dragged.get(id) ?? previous.get(id)
      const from = existing ?? (stock && to.card.up ? { ...g.stock, card: { ...to.card, up: false } } : null)
      if (!from || (from.x === to.x && from.y === to.y && from.card.up === to.card.up)) continue
      const flip = from.card.up !== to.card.up
      flights.push({
        id, from, to, flip: flip && !reduced, fade: reduced, at: now, duration: reduced ? 100 : flip ? 295 : 235,
        lift: reduced ? 0 : Math.min(g.cw * .44, Math.hypot(from.x - to.x, from.y - to.y) * .2),
      })
    }
  }

  function collectEffect(to, card, now) {
    if (to.to !== 'found' || shell.reduced()) return
    flash = { at: now, ...center(g.found[to.pile]), suit: card.suit }
    shell.fx.sparks(flash.x, flash.y, 17, now)
  }

  function move(from, to, { touch, drop } = {}) {
    if (!playing() || !to) return false
    const before = positions
    const cards = cardsAt(state, from)
    if (!moveCards(state, from, to)) return false
    const now = performance.now()
    refresh()
    animate(before, now, { dropped: drop })
    collectEffect(to, cards[0], now)
    say(`已把${cardsLabel(cards)}移到${targetLabel(to)}`)
    afterMove(now, touch)
    return true
  }

  function flipStock(touch) {
    const before = positions
    const recycling = !state.stock.length
    if (!drawStock(state)) { say('牌堆已空', '牌堆已空'); return }
    const now = performance.now()
    refresh()
    animate(before, now, { stock: true })
    say(recycling ? '已把翻牌放回牌堆' : `翻牌：${label(state.waste.at(-1))}`)
    afterMove(now, touch)
  }

  function cancelAuto() {
    if (!auto) return false
    auto = false
    window.clearTimeout(autoTimer)
    autoTimer = undefined
    write()
    return true
  }

  function scheduleAuto() {
    if (!auto || autoTimer !== undefined || !playing() || !visible()) return
    autoTimer = window.setTimeout(() => {
      autoTimer = undefined
      if (!playing() || !visible()) return
      const before = positions, lengths = state.foundations.map((pile) => pile.length)
      if (!canAutoFinish(state) || !autoStep(state)) {
        cancelAuto()
        say('暂时不能继续自动收牌', '暂不能自动收牌')
        return
      }
      refresh()
      const now = performance.now()
      const pile = state.foundations.findIndex((f, i) => f.length > lengths[i])
      animate(before, now)
      collectEffect({ to: 'found', pile }, state.foundations[pile].at(-1), now)
      afterMove(now, false)
      scheduleAuto()
    }, shell.reduced() ? 30 : 175)
  }

  function tool(id) {
    if (!playing()) return
    shell.activity()
    intro = -Infinity
    hint = held = null
    if (id === 'auto') {
      if (cancelAuto()) { say('已停止自动收牌', '已停止收牌'); return }
      if (!canAutoFinish(state)) { say('牌堆与翻牌区都清空，且牌桌没有暗牌时可以自动收牌', '满足条件才可收牌'); return }
      auto = true
      write()
      say('开始自动收牌', '正在自动收牌')
      scheduleAuto()
      return
    }
    cancelAuto()
    if (id === 'undo') {
      const before = positions
      if (!undo(state)) { say('没有可撤销的操作', '没有可撤销的操作'); return }
      refresh()
      animate(before, performance.now())
      say('已撤销上一步', '已撤销')
      publish()
      write()
      return
    }
    const next = findHint(state)
    if (!started) { started = true; startClock() }
    if (next) showHint(next)
    else say('没有找到可走的牌，可以撤销或新开一局', '没有找到可走的牌')
    write()
  }

  function showHint(next, duration = HINT_MS) {
    if (!next) return
    hint = { ...next, until: performance.now() + duration }
    if (next.draw) say('提示：翻动牌堆', '提示：翻动牌堆', duration)
    else say(`提示：将${cardsLabel(cardsAt(state, next.from))}移到${targetLabel(next.to)}`, '提示：查看金框', duration)
  }

  function mode() {
    const draw = state.draw === 1 ? 3 : 1
    stopClock()
    write()
    const next = games[draw]
    begin(draw, next?.result ? null : next)
  }

  function movingBoxes(d, tilt = 0) {
    const c = Math.cos(tilt), s = Math.sin(tilt)
    return d.original.map((box) => {
      const gap = box.y - d.original[0].y
      return { ...box, x: d.x - d.dx - s * gap, y: d.y - d.dy + c * gap }
    })
  }

  function returnDrag(d) {
    const at = performance.now()
    const reduced = shell.reduced()
    flights = movingBoxes(d).map((from, i) => ({
      id: cardId(from.card), from, to: d.original[i], at, duration: reduced ? 100 : 240, lift: reduced ? 0 : 12, fade: reduced,
    }))
    say('不能放在这里，牌已返回', '不能放在这里')
  }

  function playHit(p) {
    const button = g.controls.find((box) => inRect(p, box))
    if (button) return { button }
    const from = hitSource(g, positions, p)
    if (!from) return null
    if (from.from === 'stock') return { from }
    const cards = cardsAt(state, from)
    return cards.length ? { from, cards } : null
  }

  function touchStart(event) {
    if (event.cancelable && event.touches.length === 1 && playHit(shell.point(event.touches[0]))) {
      event.preventDefault()
    }
  }
  canvas.addEventListener('touchstart', touchStart, { passive: false })

  shell.on('pointerdown', (event) => {
    if (event.isPrimary === false || event.button !== 0 || press || shell.cardOpen) return
    if (terminal) { showResult(); return }
    const p = shell.point(event)
    const hit = playHit(p)
    if (!hit) return
    const { button, from, cards } = hit
    event.preventDefault()
    shell.activity()
    canvas.focus({ preventScroll: true })
    intro = -Infinity
    flights = []
    cursor = held = null
    if (button) { lastTap = null; tool(button.id); return }
    const tap = lastTap && performance.now() - lastTap.at <= 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) <= 12
    if (tap) {
      const { id } = lastTap
      lastTap = null
      const previous = findVisibleSource(id)
      if (previous) {
        const to = bestTarget(state, previous)
        if (to?.to === 'found') move(previous, to, { touch: event.pointerType === 'touch' })
      }
      return
    }
    cancelAuto()
    lastTap = null
    if (from.from === 'stock') { flipStock(event.pointerType === 'touch'); return }
    const original = from.from === 'tab' ? positions.columns[from.pile].slice(from.index) : [sourceBox(g, positions, from)]
    if (original.length !== cards.length || original.some((box) => !box?.card)) return
    press = { id: event.pointerId, from, original, start: p, dx: p.x - original[0].x, dy: p.y - original[0].y }
    try { canvas.setPointerCapture?.(event.pointerId) } catch { /* 合成事件没有可捕获的指针。 */ }
  })

  function findVisibleSource(id) {
    if (positions.waste.length && cardId(positions.waste.at(-1).card) === id) return { from: 'waste' }
    for (let pile = 0; pile < 7; pile++) {
      const index = positions.columns[pile].findIndex((b) => cardId(b.card) === id && b.card.up)
      if (index >= 0) return { from: 'tab', pile, index }
    }
    return null
  }

  shell.on('pointermove', (event) => {
    if (!press || event.pointerId !== press.id) return
    const p = shell.point(event)
    if (!drag && Math.hypot(p.x - press.start.x, p.y - press.start.y) < 5) return
    drag = { ...press, ...p, to: hitTarget(g, p), tilt: shell.reduced() ? 0 : Math.max(-.09, Math.min(.09, (p.x - press.start.x) / 200)) }
    shell.activity()
  })

  shell.on('pointerup', (event) => {
    if (!press || event.pointerId !== press.id) return
    const p = shell.point(event)
    const from = press.from, d = drag && { ...drag, ...p }
    const card = press.original[0].card
    cancelPress()
    const touch = event.pointerType === 'touch'
    if (!d) {
      lastTap = { ...p, id: cardId(card), at: performance.now() }
      if (!move(from, bestTarget(state, from), { touch })) say('这组牌暂时没有可去的位置', '这组牌暂无去处')
      return
    }
    if (!move(from, hitTarget(g, p), { touch, drop: { boxes: movingBoxes(d, d.tilt) } })) returnDrag(d)
  })

  function cancelPointer(event) {
    if (!press || event.pointerId !== press.id) return
    const previous = drag
    cancelPress()
    if (previous) returnDrag(previous)
    shell.wake()
  }
  shell.on('pointercancel', cancelPointer)
  shell.on('lostpointercapture', cancelPointer)

  function tableCursor(pile, index = state.tableau[pile].length - 1) {
    return { from: 'tab', pile, index }
  }

  function shiftCursor(key) {
    if (!cursor) { cursor = topCursor(0); return }
    const { from, pile, index } = cursor
    if (from === 'tab') {
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        cursor = tableCursor(Math.max(0, Math.min(6, pile + (key === 'ArrowLeft' ? -1 : 1))))
      } else if (key === 'ArrowDown') cursor = tableCursor(pile, Math.min(state.tableau[pile].length - 1, index + 1))
      else if (state.tableau[pile][index - 1]?.up) cursor = tableCursor(pile, index - 1)
      else cursor = topCursor(pile < 2 ? pile : pile === 2 ? 1 : pile - 1)
    } else {
      const i = from === 'stock' ? 0 : from === 'waste' ? 1 : pile + 2
      if (key === 'ArrowDown') cursor = tableCursor(topStops[i])
      else if (key !== 'ArrowUp') cursor = topCursor(Math.max(0, Math.min(5, i + (key === 'ArrowLeft' ? -1 : 1))))
    }
  }

  function announceCursor() {
    if (!cursor) return
    if (cursor.from === 'stock') { onAnnounce(`牌堆，剩 ${state.stock.length} 张`); return }
    const cards = cardsAt(state, cursor)
    const what = cursor.from === 'waste' ? '翻牌区' : targetLabel({ to: cursor.from, pile: cursor.pile })
    const to = { to: cursor.from, pile: cursor.pile }
    onAnnounce(`${what}，${cards.length ? cardsLabel(cards) : '空位'}${held && to.to !== 'waste' && canMove(state, held, to) ? '，可以放牌' : ''}`)
  }

  function useCursor(automatic) {
    cursor ??= topCursor(0)
    if (cursor.from === 'stock' && !held) { flipStock(false); return }
    if (held) {
      const to = cursor.from === 'tab' || cursor.from === 'found' ? { to: cursor.from, pile: cursor.pile } : null
      if (move(held, to)) cursor = toSource(to, state)
      else say('不能放在这里，按退出键放回', '不能放在这里')
      return
    }
    if (!cardsAt(state, cursor).length) { announceCursor(); return }
    if (!automatic) {
      held = cursor
      say(`已拿起${cardsLabel(cardsAt(state, held))}，用方向键选择落点`, '选择落点')
      return
    }
    const to = bestTarget(state, cursor)
    if (move(cursor, to)) cursor = toSource(to, state)
    else say('这组牌暂时没有可去的位置', '这组牌暂无去处')
  }

  shell.on('keydown', (event) => {
    if (!visible() || event.altKey || event.ctrlKey || event.metaKey) return
    const active = document.activeElement
    if (active && active !== document.body && active !== canvas) return
    if (shell.cardOpen) return
    const k = event.key.length === 1 ? event.key.toLowerCase() : event.key
    const arrow = k.startsWith('Arrow')
    if (terminal) {
      if (!event.repeat && (k === 'Enter' || k === ' ' || k === 'Escape')) { event.preventDefault(); showResult() }
      return
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' ', 'Escape', 'd', 'm', 'f', 'z', 'h', 'a'].includes(k)) return
    if (k === 'Escape' && !drag && !held && !auto) return
    event.preventDefault()
    if (event.repeat && !arrow) return
    cancelPress()
    lastTap = null
    intro = -Infinity
    shell.activity()
    if (arrow) { shiftCursor(k); announceCursor(); return }
    if (Object.hasOwn(keyboardTool, k)) { tool(keyboardTool[k]); return }
    if (k === 'm') { mode(); return }
    cancelAuto()
    if (k === 'Escape') {
      held = null
      say('已取消拿牌')
    } else if (k === 'd') flipStock(false)
    else useCursor(k === 'f')
  }, window)

  shell.on('visibilitychange', syncVisibility, document)
  const visibilityWatch = typeof MutationObserver === 'function' ? new MutationObserver(syncVisibility) : null
  for (let ancestor = wrap; ancestor; ancestor = ancestor.parentElement) {
    visibilityWatch?.observe(ancestor, { attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'class', 'style'] })
  }

  function scene(view) {
    const layout = view.layout
    if (!imageJobs.has(layout)) {
      imageJobs.set(layout, loadImage(layout === 'landscape' ? wideUrl : portraitUrl, (image) => {
        images.set(layout, image)
        staticDirty = true
        shell.wake()
      }))
    }
    return images.get(layout)
  }

  function targetBox(to, end = false) {
    if (to.to === 'found') return g.found[to.pile]
    if (!end) return positions.columns[to.pile].at(-1) ?? g.columns[to.pile]
    const col = positions.columns[to.pile]
    return col.length ? { ...col.at(-1), y: Math.min(g.tableBottom - g.ch, col.at(-1).y + g.cw * .24) } : g.columns[to.pile]
  }

  function displayCard(ctx, box, { shade = true, tilt = 0, flip = 1, alpha = 1 } = {}) {
    const { x, y, card } = box
    const { cw, ch } = g
    if (shade && flip === 1) {
      ctx.fillStyle = '#020c0966'
      ctx.beginPath(); ctx.roundRect(x + 1, y + 2, cw, ch, cw * .072); ctx.fill()
    }
    if (tilt || alpha < 1) {
      ctx.save()
      ctx.globalAlpha = alpha
      if (tilt) {
        ctx.translate(x + cw / 2, y + ch / 2)
        ctx.rotate(tilt)
        ctx.translate(-x - cw / 2, -y - ch / 2)
      }
    }
    cardArt.draw(ctx, card, x, y, cw, ch, flip)
    if (tilt || alpha < 1) ctx.restore()
  }

  shell.renderAmbient = (ctx, now, view, version) => {
    if (airVersion !== version) {
      airVersion = version
      airDirty.length = 0
    }
    if (!terminal) ambientFoil(ctx, layerVersion === version ? g : solitaireLayout(view), now, airDirty)
    return false
  }

  shell.clearForeground = (ctx) => {
    if (broadFrame) {
      ctx.clearRect(0, 0, g.w, g.h)
      return
    }
    // 手牌、计时与操作栏只污染各自区域；拖牌及瀑布可跨区。
    ctx.clearRect(g.board.x - 8, 0, g.board.w + 16, g.h)
    if (g.wide) {
      ctx.clearRect(g.info.x - 4, g.info.y - 2, g.info.w + 8, g.info.h + 4)
      ctx.clearRect(g.pad.x - 6, g.pad.y - 2, g.pad.w + 12, g.pad.h + 4)
    }
  }

  shell.render = (ctx, now, _ambient, view) => {
    const background = scene(view)
    if (layerVersion !== shell.layerVersion) {
      const next = solitaireLayout(view)
      if (next.w !== g.w || next.h !== g.h || next.wide !== g.wide) {
        g = next
        refresh()
        cancelPress()
        flights = []
      }
      layerVersion = shell.layerVersion
      staticDirty = true
    }
    cardArt.set(g.cw, view.pixelRatio)
    broadFrame = Boolean(drag || flights.length || flash || shell.fx.stats().particles || (terminal && !terminal.node))
    if (staticDirty) {
      shell.paintStatic((back) => paintSolitaireScene(back, g, background, view.pixelRatio))
      staticDirty = false
    }
    paintSolitaireHud(ctx, g, {
      clock: textTime(time(now)), moves: state.moves, collected: collected(), mode: MODE[state.draw], canUndo: state.history.length > 0,
      canAuto: canAutoFinish(state), auto, won: Boolean(terminal),
    })

    if (terminal && !terminal.node) {
      const age = now - terminal.at
      if (shell.reduced() || age >= CASCADE + TITLE_HOLD) showResult()
      else {
        if (age < CASCADE) cascade.paint(ctx, g, view, state.foundations, cardArt, age, shell.fx.stats().degraded)
        else paintWinTitle(ctx, g, age - CASCADE)
        return true
      }
    }
    if (terminal?.scoreNode) terminal.scoreNode.textContent = scoreTime(roll.value(now))
    if (!state.stock.length) recycleMark(ctx, g.stock, state.waste.length > 0)
    const age = now - intro
    const calm = shell.reduced()
    const noticeLeft = notice ? notice.until - now : 0
    const fading = !calm && noticeLeft > 0 && noticeLeft <= NOTICE_FADE + 16
    if (notice && noticeLeft <= 0) notice = null
    const dealing = age < INTRO && !calm
    if (calm && flights.some((f) => !f.fade)) flights = []
    const dragIds = new Set(drag?.original.map((box) => cardId(box.card)))
    const active = flights.length ? new Set(flights.map((f) => f.id)) : null
    if (dealing) {
      for (const b of positions.stock) displayCard(ctx, b)
      for (let i = 0, dealt = 0; i < 7; i++) {
        for (let pile = i; pile < 7; pile++) {
          const b = positions.columns[pile][i]
          if (!b) continue
          const at = dealt++ * 16
          if (age < at) continue
          const pose = movePose({ from: { ...g.stock, card: { ...b.card, up: false } }, to: b,
            duration: 235, at, lift: g.cw * .42, flip: b.card.up }, age)
          displayCard(ctx, { ...b, ...pose }, { flip: pose.flip, tilt: (pile - 3) * .04 * (1 - unit((age - at) / 235)) })
        }
      }
    } else {
      // 顶牌离开收牌区时露出下一张，松手前不改规则状态。
      for (const [pile, box] of positions.found.entries()) {
        if (!box) continue
        const id = cardId(box.card)
        const under = state.foundations[pile].at(-2)
        if (under && (dragIds.has(id) || active?.has(id))) displayCard(ctx, { ...box, card: under })
      }
      for (const b of positions.cards) {
        const id = cardId(b.card)
        if (!active?.has(id) && !dragIds.has(id)) displayCard(ctx, b)
      }
    }
    if (!dealing && flights.length) {
      for (const f of flights) {
        const pose = movePose(f, now)
        if (f.fade) displayCard(ctx, { ...f.to, alpha: pose.alpha }, { shade: false, alpha: pose.alpha })
        else displayCard(ctx, { ...f.to, ...pose }, { flip: pose.flip })
      }
      flights = flights.filter((f) => now < f.at + f.duration)
    }
    if (drag || held) {
      const from = drag?.from ?? held
      const allTargets = [
        ...g.found.map((_, pile) => ({ to: 'found', pile })),
        ...g.columns.map((_, pile) => ({ to: 'tab', pile })),
      ]
      for (const to of allTargets) if (canMove(state, from, to)) outline(ctx, targetBox(to, true), '#a3eab9', true)
      if (drag) {
        const legal = drag.to && canMove(state, from, drag.to)
        if (legal) outline(ctx, targetBox(drag.to, true), '#c5ffcf')
        const boxes = movingBoxes(drag, drag.tilt)
        for (const b of boxes) {
          ctx.fillStyle = '#03120bcc'
          ctx.beginPath(); ctx.roundRect(b.x + 3, b.y + 5, g.cw, g.ch, 6); ctx.fill()
          displayCard(ctx, b, { tilt: drag.tilt })
        }
      } else outline(ctx, sourceBox(g, positions, held), '#fff0b8')
    } else if (press) outline(ctx, sourceBox(g, positions, press.from), '#d8d5ab', true)
    if (hint && now >= hint.until) hint = null
    if (hint) {
      if (hint.draw) outline(ctx, g.stock)
      else {
        outline(ctx, sourceBox(g, positions, hint.from))
        outline(ctx, targetBox(hint.to, true))
      }
    }
    if (cursor && !terminal) outline(ctx, sourceBox(g, positions, cursor), '#a0ebfb', true)
    if (flash && (calm || now - flash.at >= 560)) flash = null
    if (flash) {
      const p = unit((now - flash.at) / 560)
      goldRing(ctx, flash.x, flash.y, p, g.cw * .61)
      ctx.save()
      ctx.globalAlpha = Math.sin(p * Math.PI) * .85
      pip(ctx, flash.suit, flash.x, flash.y, g.cw * (.2 + p * .18), '#fff0a9')
      ctx.restore()
      floatText(ctx, '+1', flash.x, Math.max(43, flash.y + g.ch * .42), p, Math.max(13, g.cw * .24), '#fff2ba')
    }
    const moreFx = shell.fx.draw(ctx, now)
    paintNotice(ctx, g, notice?.text, notice ? (calm ? 1 : unit(noticeLeft / NOTICE_FADE)) : 0)
    return moreFx || dealing || flights.length > 0 || fading || Boolean(flash) || Boolean(terminal?.scoreNode && roll.moving(now))
  }

  begin(saved?.draw ?? 1, games[saved?.draw])

  const api = {
    get board() { return boardId() },
    restart: () => begin(state.draw),
    mode,
    destroy() {
      if (!alive) return
      stopClock()
      write()
      alive = false
      canvas.removeEventListener('touchstart', touchStart)
      clearUI()
      visibilityWatch?.disconnect()
      for (const cancel of imageJobs.values()) cancel()
      cancelCourts()
      cardArt.clear()
      frame?.style.removeProperty('--solitaire-board-top')
      wrap.style.removeProperty('width')
      shell.destroy()
    },
  }
  Object.defineProperties(api, Object.getOwnPropertyDescriptors({
    get state() { return state },
    get elapsed() { return time() },
    get fx() { return { ...shell.stats(), cardPixels: cardArt.size } },
    get view() { return { ...shell.view, geometry: g, regions: [{ x: 0, y: 0, w: g.w, h: g.h, role: 'main' }] } },
    locate(target) {
      const box = typeof target === 'number' ? positions.cards.find((b) => cardId(b.card) === target)
        : typeof target === 'string' ? g.controls.find((b) => b.id === target) ?? g[target]
          : target?.to ? targetBox(target, true) : target?.from ? sourceBox(g, positions, target) : null
      if (box?.w !== undefined) return shell.page(box.x + box.w / 2, box.y + (box.card ? g.cw * .14 : box.h / 2))
      return null
    },
    prepareFinish() {
      begin(state.draw)
      state.stock = []
      state.tableau = Array.from({ length: 7 }, (_, suit) => suit < 4 ? [{ suit, rank: 13, up: true }] : [])
      state.foundations = Array.from({ length: 4 }, (_, suit) => Array.from({ length: 12 }, (_, i) => ({ suit, rank: i + 1, up: true })))
      refresh()
      write()
      intro = -Infinity
      shell.wake()
    },
    finish() {
      if (!playing()) return
      state.stock = []
      state.waste = []
      state.history = []
      state.tableau = Array.from({ length: 7 }, () => [])
      state.foundations = Array.from({ length: 4 }, (_, suit) => Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 1, up: true })))
      intro = -Infinity
      refresh()
      finish(performance.now(), false)
    },
  }))
  return api
}
