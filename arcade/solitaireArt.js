import { RANKS, isRed } from '../solitaire-core.js'
const blackUrl = new URL('./art/sprites/courts-black.webp', import.meta.url).href
const redUrl = new URL('./art/sprites/courts-red.webp', import.meta.url).href
import { drawCover, loadImage } from './assets.js'
import { roundRect, text } from './kit.js'
import { cardId } from './solitaireSave.js'

const SERIF = '"Songti SC", "Noto Serif CJK SC", Georgia, serif'
const GOLD = '#ffe0a0'
const IVORY = '#fff4d7'
const TAU = Math.PI * 2
const inks = ['#152321', '#a62939', '#152321', '#a62939']
const CELL = 384
// 去掉图集透明留白，让半身像的底边贴齐中线。
const courtBounds = {
  red: [[27, 16, 357, 368], [33, 16, 351, 368], [24, 16, 360, 368]],
  black: [[16, 20, 368, 365], [27, 16, 357, 369], [16, 22, 368, 362]],
}

export function loadCourts(accept) {
  const cancel = Object.entries({ red: redUrl, black: blackUrl }).map(([color, url]) => loadImage(url, (image) => {
    if (image.naturalWidth === 2 * CELL && image.naturalHeight === 2 * CELL) accept(color, image)
  }))
  return () => cancel.forEach((stop) => stop())
}

function gradient(ctx, x, y, xx, yy, stops) {
  const g = ctx.createLinearGradient(x, y, xx, yy)
  stops.forEach(([at, color]) => g.addColorStop(at, color))
  return g
}
const foil = (ctx, y, h) => gradient(ctx, 0, y, 0, y + h,
  [[0, '#fff5cb'], [.32, '#fff0ae'], [.49, '#c18a48'], [.65, '#ffd88a'], [1, '#bf8241']])

function shape(ctx, points) {
  ctx.beginPath()
  ctx.moveTo(...points[0])
  for (const p of points.slice(1)) ctx.lineTo(...p)
  ctx.closePath()
}

export function pip(ctx, suit, x, y, r, color, flip = false) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(flip ? -r : r, flip ? -r : r)
  ctx.beginPath()
  if (suit === 1) {
    ctx.moveTo(0, .93); ctx.bezierCurveTo(-.36, .6, -1.06, .1, -.95, -.41)
    ctx.bezierCurveTo(-.86, -.99, -.30, -.94, 0, -.51)
    ctx.bezierCurveTo(.3, -.94, .86, -.99, .95, -.41)
    ctx.bezierCurveTo(1.06, .1, .36, .6, 0, .93)
  } else if (suit === 3) {
    ctx.moveTo(0, -1); ctx.lineTo(.8, 0); ctx.lineTo(0, 1); ctx.lineTo(-.8, 0)
  } else if (suit === 0) {
    ctx.moveTo(0, -.98)
    ctx.bezierCurveTo(-.38, -.46, -1.14, -.06, -.91, .43)
    ctx.quadraticCurveTo(-.65, .87, -.12, .48)
    ctx.lineTo(-.36, .95); ctx.lineTo(.36, .95); ctx.lineTo(.12, .48)
    ctx.quadraticCurveTo(.65, .87, .91, .43)
    ctx.bezierCurveTo(1.14, -.06, .38, -.46, 0, -.98)
  } else {
    ctx.moveTo(-.26, -.11)
    ctx.bezierCurveTo(-.8, -1.12, .8, -1.12, .26, -.11)
    ctx.bezierCurveTo(1.09, -.6, 1.3, .99, .12, .48)
    ctx.lineTo(.37, .95); ctx.lineTo(-.37, .95); ctx.lineTo(-.12, .48)
    ctx.bezierCurveTo(-1.3, .99, -1.09, -.6, -.26, -.11)
  }
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

function fan(ctx, x, y, r, rays, color) {
  ctx.save()
  ctx.translate(x, y)
  ctx.strokeStyle = color
  ctx.beginPath()
  for (let i = 0; i <= rays; i++) {
    const a = Math.PI * (.06 + .88 * i / rays)
    ctx.moveTo(-Math.cos(a) * r * .19, -Math.sin(a) * r * .19)
    ctx.lineTo(-Math.cos(a) * r, -Math.sin(a) * r)
  }
  ctx.moveTo(Math.cos(Math.PI * 1.06) * r, Math.sin(Math.PI * 1.06) * r)
  ctx.arc(0, 0, r, Math.PI * 1.06, Math.PI * 1.94)
  ctx.stroke()
  ctx.restore()
}

function plate(ctx, { x, y, w, h }, fill, edge, radius = 9) {
  roundRect(ctx, x, y, w, h, radius)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.strokeStyle = edge
  ctx.stroke()
}

function court(ctx, rank, suit, detail) {
  const robe = isRed({ suit }) ? '#922736' : '#16463e'
  ctx.save()
  roundRect(ctx, 27, 26, 46, 82, 2)
  ctx.clip()
  ctx.fillStyle = '#e4c48f'
  ctx.fillRect(27, 26, 46, 82)
  for (let side = 0; side < 2; side++) {
    ctx.save()
    ctx.translate(50, 67)
    ctx.rotate(side * Math.PI)
    shape(ctx, [[-23, -41], [23, -41], [23, -13], [-23, 2]])
    ctx.fillStyle = '#f5deb0'; ctx.fill()
    ctx.lineWidth = .75
    fan(ctx, 3, -10, 24, detail ? 15 : 8, '#b48d558c')
    shape(ctx, [[-22, 2], [-21, -8], [-14, -15], [-6, -20], [8, -19], [20, -11], [23, -7], [23, -1]])
    ctx.fillStyle = robe; ctx.fill()
    shape(ctx, [[-9, -22], [-10, -32], [3, -35], [9, -30], [10, -27], [6, -25], [6, -21], [3, -19], [4, -14], [-6, -14]])
    ctx.fillStyle = '#34291d'; ctx.fill()
    const crown = rank === 13 ? [[-12,-30],[-14,-40],[-8,-36],[-3,-41],[2,-36],[9,-40],[8,-31]]
      : rank === 12 ? [[-12,-31],[-13,-36],[-9,-35],[-3,-41],[3,-35],[8,-36],[8,-31]]
        : [[-12,-31],[-14,-35],[-6,-40],[4,-38],[10,-33],[7,-31]]
    shape(ctx, crown)
    ctx.fillStyle = foil(ctx, -41, 12); ctx.fill()
    shape(ctx, [[-14,-15],[-4,-10],[1,-5],[9,-10],[14,-15],[17,-12],[1,0],[-18,-12]])
    ctx.fillStyle = '#f3d594'; ctx.fill()
    pip(ctx, suit, -15, -24, 3.5, robe)
    if (detail) {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#e5bd72'
        ctx.fillRect(-17 + 3.3 * i, -7 + i * 1.8, 1, 6)
        ctx.fillRect(16 - 3.3 * i, -6 + i * 1.6, 1, 6)
      }
    }
    ctx.restore()
  }
  ctx.restore()
  roundRect(ctx, 27, 26, 46, 82, 2)
  ctx.strokeStyle = '#b08a51'; ctx.lineWidth = 1.2; ctx.stroke()
}

function picturedCourt(ctx, image, color, rank, compact) {
  const i = rank - 11
  const [left, top, right, bottom] = courtBounds[color][i]
  const frame = { x: 17, y: 26, w: 66, h: 82 }
  ctx.lineWidth = 1.3
  plate(ctx, frame, gradient(ctx, 17, 26, 83, 108,
    [[0, '#f7e9c6'], [.48, '#e4c38e'], [1, '#f7e9c6']]), '#a37a42', 2.5)
  ctx.save()
  roundRect(ctx, 18, 27, 64, 80, 2)
  ctx.clip()
  const sw = right - left
  const sh = compact ? (bottom - top) * .79 : bottom - top
  const h = compact ? 77 : 39
  const w = Math.min(64, h * sw / sh)
  const draw = () => ctx.drawImage(image, (i % 2) * CELL + left, Math.floor(i / 2) * CELL + top, sw, sh, 50 - w / 2, 67 - h, w, h)
  if (compact) {
    ctx.translate(0, 39)
    draw()
  } else {
    draw()
    ctx.save()
    ctx.translate(100, 134)
    ctx.rotate(Math.PI)
    draw()
    ctx.restore()
    ctx.fillStyle = '#7b522b'
    ctx.fillRect(18, 65.8, 64, 2.4)
    ctx.fillStyle = foil(ctx, 66.3, 1.4)
    ctx.fillRect(18, 66.3, 64, 1.4)
  }
  ctx.restore()
}

const rows = {
  2: [34, 100], 3: [34, 67, 100], 4: [34, 100], 5: [34, 100], 6: [34, 67, 100],
  7: [34, 67, 100], 8: [34, 67, 100], 9: [32, 55, 79, 102], 10: [32, 55, 79, 102],
}

function face(ctx, card, detail, courts, compact) {
  const { suit, rank } = card
  const ink = inks[suit]
  const border = foil(ctx, 1, 132)
  const face = gradient(ctx, 0, 0, 100, 134, [[0, '#fffdf1'], [.55, '#fff6dd'], [1, '#e8cca3']])
  ctx.lineWidth = 1.7
  plate(ctx, { x: 1, y: 1, w: 98, h: 132 }, face, '#906b37', 8)
  ctx.lineWidth = 1.15
  plate(ctx, { x: 3.4, y: 3.4, w: 93.2, h: 126.4 }, face, border, 6)
  if (detail) {
    roundRect(ctx, 6, 6, 88, 122, 4)
    ctx.lineWidth = .62; ctx.strokeStyle = '#b08a4f9c'; ctx.stroke()
  }
  if (rank === 1) {
    ctx.lineWidth = detail ? .7 : 1.25
    fan(ctx, 50, 65, 30, detail ? 21 : 12, '#c2a36b')
    ctx.save(); ctx.translate(100, 134); ctx.rotate(Math.PI)
    fan(ctx, 50, 65, 30, detail ? 21 : 12, '#c2a36b')
    ctx.restore()
    pip(ctx, suit, 50, 67, 21, ink)
  } else if (rank > 10) {
    const color = isRed(card) ? 'red' : 'black'
    if (courts[color]) picturedCourt(ctx, courts[color], color, rank, compact)
    else court(ctx, rank, suit, detail)
  }
  else {
    for (const y of rows[rank]) {
      for (const x of rank <= 3 ? [50] : [34, 66]) pip(ctx, suit, x, y, 8, ink, y > 67)
    }
    for (const y of rank === 5 || rank === 9 ? [67] : rank === 7 ? [50] : rank === 8 ? [50, 84] : rank === 10 ? [44, 90] : []) {
      pip(ctx, suit, 50, y, 7.5, ink, y > 67)
    }
  }
  for (let i = 0; i < 2; i++) {
    ctx.save()
    if (i) { ctx.translate(100, 134); ctx.rotate(Math.PI) }
    text(ctx, RANKS[rank], 8, 13, { align: 'left', size: 23, font: 'Georgia, serif', weight: 900, color: ink })
    pip(ctx, suit, 85, 13, 8.5, ink)
    ctx.restore()
  }
}

function back(ctx, detail) {
  ctx.lineWidth = 1.7
  plate(ctx, { x: 1, y: 1, w: 98, h: 132 }, gradient(ctx, 0, 3, 100, 130,
    [[0, '#235a47'], [.53, '#102c27'], [1, '#215444']]), '#e9c384', 8)
  roundRect(ctx, 6, 6, 88, 122, 5)
  ctx.strokeStyle = '#bb9353'; ctx.lineWidth = 1; ctx.stroke()
  for (let i = 0; i < 2; i++) {
    ctx.save()
    if (i) { ctx.translate(100, 134); ctx.rotate(Math.PI) }
    for (const r of detail ? [22, 30, 35] : [25, 35]) fan(ctx, 50, 64, r, detail ? 17 : 11, foil(ctx, 27, 38))
    ctx.restore()
  }
  shape(ctx, [[50,53],[64,67],[50,81],[36,67]])
  ctx.fillStyle = foil(ctx, 53, 27); ctx.fill()
  pip(ctx, 0, 50, 67, 7, '#174133')
}

export function cardPainter() {
  const sprites = new Map()
  const courts = {}
  let px = 0
  let compact = false
  return {
    set(w, ratio) {
      const physical = w * ratio
      const next = Math.ceil(physical / 24) * 24
      const tiny = physical < 40
      if (next !== px || tiny !== compact) { sprites.clear(); px = next; compact = tiny }
    },
    setCourt(color, image) {
      courts[color] = image
      for (let suit = 0; suit < 4; suit++) {
        if (isRed({ suit }) !== (color === 'red')) continue
        for (let rank = 11; rank <= 13; rank++) sprites.delete(cardId({ suit, rank }))
      }
    },
    draw(ctx, card, x, y, w, h, flip = 1) {
      const key = card.up ? cardId(card) : 0
      let img = sprites.get(key)
      if (!img) {
        img = document.createElement('canvas')
        img.width = px
        img.height = Math.ceil(px * 1.34)
        const c = img.getContext('2d')
        c.scale(px / 100, img.height / 134)
        if (card.up) face(c, card, px >= 96, courts, compact)
        else back(c, px >= 96)
        sprites.set(key, img)
      }
      const drawW = w * Math.max(.035, flip)
      ctx.drawImage(img, x + (w - drawW) / 2, y, drawW, h)
    },
    get size() { return px },
    clear() { sprites.clear() },
  }
}

function mat(ctx, box) {
  ctx.lineWidth = 1
  const { x, y, w, h } = box
  plate(ctx, box, gradient(ctx, x, y, x + w, y + h, [[0, '#294639'], [.32, '#102c25'], [1, '#0b211c']]), '#c8a05e', 9)
  roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 6)
  ctx.strokeStyle = '#bb914c85'; ctx.stroke()
}

export function paintSolitaireScene(ctx, g, image, ratio) {
  const { w, h, board, cw } = g
  const velvet = ctx.createRadialGradient(w / 2, h * .45, 0, w / 2, h * .45, Math.max(w, h) * .67)
  velvet.addColorStop(0, '#28725b'); velvet.addColorStop(.58, '#154338'); velvet.addColorStop(1, '#061915')
  ctx.fillStyle = velvet
  ctx.fillRect(0, 0, w, h)
  if (image?.naturalWidth) {
    ctx.globalAlpha = .9
    drawCover(ctx, image, w, h)
    ctx.globalAlpha = 1
  } else {
    ctx.lineWidth = 1 / ratio
    for (let i = 0; i < 4; i++) {
      ctx.save()
      ctx.translate(i % 2 ? w : 0, i > 1 ? 0 : h)
      ctx.scale(i % 2 ? -1 : 1, i > 1 ? -1 : 1)
      for (const r of [h * .18, h * .26, h * .29, h * .32]) fan(ctx, 0, 0, r, 18, '#e0b06654')
      ctx.restore()
    }
  }
  ctx.lineWidth = 1 / ratio
  const margin = g.wide ? 8 : 3
  roundRect(ctx, margin, margin, w - 2 * margin, h - 2 * margin, 12)
  ctx.strokeStyle = '#ffd48c72'; ctx.stroke()
  const feltHeight = board.h + (g.wide ? 20 : 35)
  plate(ctx, { x: board.x - 4, y: board.y - (g.wide ? 12 : 4), w: board.w + 8, h: feltHeight },
    gradient(ctx, 0, board.y, 0, board.y + feltHeight, [[0, '#092c25d9'], [1, '#164336e6']]), '#ad905968', 9)
  for (const box of [g.stock, g.waste, ...g.found, ...g.columns]) {
    plate(ctx, box, '#09291e9c', '#c6a16c8f', cw * .085)
    roundRect(ctx, box.x + 3, box.y + 3, box.w - 6, box.h - 6, cw * .06)
    ctx.strokeStyle = '#bf9c5735'; ctx.stroke()
  }
  for (const [label, boxes] of [['K', g.columns], ['A', g.found], ['翻牌', [g.waste]]]) {
    for (const b of boxes) text(ctx, label, b.x + b.w / 2, b.y + b.h / 2, { size: cw * .24, color: '#ebcb8587', font: SERIF })
  }
  mat(ctx, g.info)
  if (g.pad) mat(ctx, g.pad)
}

export function outline(ctx, box, color = '#ffe6a4', dashed = false) {
  if (!box) return
  ctx.lineWidth = dashed ? 2 : 2.6
  roundRect(ctx, box.x - 1, box.y - 1, box.w + 2, box.h + 2, 6)
  ctx.strokeStyle = '#09261e'; ctx.stroke()
  roundRect(ctx, box.x + 1, box.y + 1, box.w - 2, box.h - 2, 5)
  ctx.strokeStyle = color
  if (dashed) ctx.setLineDash([5, 3])
  ctx.stroke()
  if (dashed) ctx.setLineDash([])
}

function icon(ctx, id, x, y, color) {
  ctx.save()
  ctx.translate(x, y)
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.lineWidth = 1.7; ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  if (id === 'undo' || id === 'recycle') {
    ctx.moveTo(-5, -3); ctx.bezierCurveTo(2, -6.7, 8, -4.5, 7.5, .9)
    ctx.bezierCurveTo(7.3, 4.4, 4.5, 6, .9, 6); ctx.stroke()
    shape(ctx, [[-8.5,-2.7],[-2.7,-7.7],[-2.3,1.8]]); ctx.fill()
  } else if (id === 'hint') {
    shape(ctx, [[0,-7.2],[2,-2],[7.2,0],[2,2],[0,7.2],[-2,2],[-7.2,0],[-2,-2]])
    ctx.stroke()
  } else {
    ctx.moveTo(-7, 3); ctx.lineTo(-7, 7); ctx.lineTo(7, 7); ctx.lineTo(7, 3)
    ctx.moveTo(0, -8); ctx.lineTo(0, 3); ctx.moveTo(-4, -1); ctx.lineTo(0, 3); ctx.lineTo(4, -1)
    ctx.stroke()
  }
  ctx.restore()
}

export function paintSolitaireHud(ctx, g, { clock, moves, collected, mode, canUndo, canAuto, auto, won }) {
  const { x, y, w, h } = g.info
  const cx = x + w / 2
  const label = (t, xx, yy, size = 13, color = IVORY, font) => text(ctx, t, xx, yy, { size, color, font })
  if (g.wide) {
    label('纸牌接龙', cx, y + 28, 22, GOLD, SERIF)
    label(mode, cx, y + 57, 14)
    label('用 时', cx, y + 86, 12, GOLD)
    label(clock, cx, y + 113, clock.length > 6 ? 22 : 29, IVORY, '"DM Mono", monospace')
    label(`${moves} 步  ·  ${collected}/52 张`, cx, y + 147)
    for (const [i, t] of ['红黑交替，由大接小', '同花色从 A 收到 K', '空列只能放 K'].entries()) label(t, cx, y + 178 + 19 * i, 12)
    label('牌桌操作', g.pad.x + g.pad.w / 2, g.pad.y + 28, 17, GOLD, SERIF)
  } else {
    label(mode, x + w * .14, y + h / 2, 13, GOLD)
    label(clock, cx, y + h / 2, 15, IVORY, '"DM Mono", monospace')
    label(`${moves} 步`, x + w * .85, y + h / 2, 13)
  }
  for (const b of g.controls) {
    const disabled = won || (b.id === 'undo' && !canUndo) || (b.id === 'auto' && !canAuto && !auto)
    const primary = !disabled && b.id === 'auto'
    ctx.lineWidth = 1
    const fill = disabled ? '#122b24' : primary ? foil(ctx, b.y, b.h)
      : gradient(ctx, 0, b.y, 0, b.y + b.h, [[0, '#345145'], [1, '#142b23']])
    plate(ctx, b, fill, disabled ? '#908059' : '#dfbf81', 7)
    const title = b.id === 'undo' ? '撤销' : b.id === 'hint' ? '提示' : auto ? '停止收牌' : '自动收牌'
    const color = disabled ? '#c4b898' : primary ? '#211a10' : IVORY
    const mid = b.x + b.w / 2, by = b.y + b.h / 2
    const labelWidth = title.length * 13
    const groupLeft = mid - (18 + 6 + labelWidth) / 2
    icon(ctx, b.id, groupLeft + 9, by, color)
    label(title, groupLeft + 24 + labelWidth / 2, by, 13, color)
  }
}

export function paintNotice(ctx, g, message, alpha) {
  const b = g.notice, x = b.x + b.w / 2, y = b.y + b.h / 2
  if (g.wide && alpha < 1) {
    ctx.save()
    ctx.globalAlpha = 1 - alpha
    text(ctx, 'Z 撤销  H 提示  A 收牌', x, y, { color: IVORY, size: Math.min(11, (b.w - 10) / 11.5) })
    ctx.restore()
  }
  if (!message || !alpha) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.lineWidth = 1
  plate(ctx, b, '#071e18', '#d3ac6d', 6)
  text(ctx, message, x, y, { size: Math.min(14, (b.w - 14) / message.length), color: '#fff4d7' })
  ctx.restore()
}

export function recycleMark(ctx, box, canRecycle) {
  if (canRecycle) icon(ctx, 'recycle', box.x + box.w / 2, box.y + box.h / 2, GOLD)
  else text(ctx, '牌堆', box.x + box.w / 2, box.y + box.h / 2, { color: '#e2c78f', size: box.w * .24 })
}

export function paintWinTitle(ctx, g, age) {
  const size = Math.min(g.board.w * .21, g.h * .145)
  const x = g.w / 2, y = g.h * .49
  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha = Math.min(1, age / 130)
  ctx.fillStyle = '#071e1ad4'
  ctx.fillRect(-g.w / 2, -y, g.w, g.h)
  ctx.lineWidth = 1.3
  const gold = foil(ctx, -size, size * 2)
  fan(ctx, 0, size * .16, size * 1.48, 23, '#a8804b86')
  for (const [i, f] of [.98, .86, .76].entries()) {
    shape(ctx, [[-2.09*size, -size*f*.68], [2.09*size,-size*f*.68],[2.40*size,0],[2.09*size,size*f*.68],[-2.09*size,size*f*.68],[-2.40*size,0]])
    if (i === 0) { ctx.fillStyle = '#0c2a22'; ctx.fill() }
    ctx.strokeStyle = gold; ctx.stroke()
  }
  ctx.font = `900 ${size}px ${SERIF}`
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'
  for (const [i, glyph] of [...'满堂彩'].entries()) {
    const xx = (i - 1) * size * 1.07
    ctx.strokeStyle = '#27180e'; ctx.lineWidth = size * .12
    ctx.strokeText(glyph, xx, 3)
    ctx.strokeStyle = '#fff0be'; ctx.lineWidth = size * .023
    ctx.strokeText(glyph, xx, 0)
    ctx.fillStyle = foil(ctx, -size * .47, size * .98)
    ctx.fillText(glyph, xx, 0)
  }
  pip(ctx, 3, -size * 1.91, 0, size * .14, GOLD)
  pip(ctx, 3, size * 1.91, 0, size * .14, GOLD)
  text(ctx, '五 十 二 张 · 全 部 收 齐', 0, size * .90, { size: size * .24, color: IVORY })
  ctx.restore()
}

export function ambientFoil(ctx, g, now, dirty) {
  for (const [x, y, w, h] of dirty) ctx.clearRect(x, y, w, h)
  dirty.length = 0
  // 只擦两枚边缘金饰所在的小矩形。
  for (let i = 0; i < 2; i++) {
    const x = i ? g.w - 17 : 17, y = g.wide ? 24 : g.h - 53
    const r = 5 + Math.sin(now / 480 + i * 2) * 2
    ctx.globalAlpha = .24 + .16 * Math.sin(now / 680 + i)
    pip(ctx, 3, x, y, r, GOLD)
    dirty.push([x - 10, y - 10, 20, 20])
  }
  ctx.globalAlpha = 1
}
