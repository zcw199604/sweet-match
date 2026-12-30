import { box, DIFFS, isWrong, noteBit, PEERS } from '../sudoku-core.js'
import { roundRect, snapLine, text } from './kit.js'
import { unit } from './fx.js'

export const WHITE = '#f2f6ff'
export const MUTED = '#b0c5e8'
export const ICE = '#8bf5ff'
export const WRONG = '#ffa1b2'
export const COLORS = ['', '#ff9aab', '#ffc391', '#ffeb91', '#c8ef92', '#8df5b8', '#83f8f6', '#9fc7ff', '#cbb5ff', '#ffadeb']
const MONO = '"DM Mono", ui-monospace, monospace'

export function gradient(ctx, x, y, xx, yy, stops) {
  const paint = ctx.createLinearGradient(x, y, xx, yy)
  for (const [at, color] of stops) paint.addColorStop(at, color)
  return paint
}

export function glass(ctx, x, y, w, h, radius, fill, stroke, line = 1) {
  roundRect(ctx, x, y, w, h, radius)
  if (fill) { ctx.fillStyle = fill; ctx.fill() }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke() }
}

export function star(ctx, x, y, r, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x - r, y)
  ctx.lineTo(x - r * .21, y - r * .21)
  ctx.lineTo(x, y - r)
  ctx.lineTo(x + r * .21, y - r * .21)
  ctx.lineTo(x + r, y)
  ctx.lineTo(x + r * .21, y + r * .21)
  ctx.lineTo(x, y + r)
  ctx.lineTo(x - r * .21, y + r * .21)
  ctx.closePath()
  ctx.fill()
}

// 贴图保持原像素，边缘软化后与整幅矢量星空衔接。
export function prepareScene(image, wide) {
  const iw = image.naturalWidth, h = image.naturalHeight
  const slices = wide ? [[0, Math.ceil(iw * .53)], [Math.floor(iw * .47), iw]] : [[0, iw]]
  return slices.map(([from, to]) => {
    const sprite = document.createElement('canvas')
    const w = sprite.width = to - from
    sprite.height = h
    const ctx = sprite.getContext('2d')
    ctx.drawImage(image, from, 0, w, h, 0, 0, w, h)
    ctx.globalCompositeOperation = 'destination-in'
    for (const [xx, yy] of [[w, 0], [0, h]]) {
      ctx.fillStyle = gradient(ctx, 0, 0, xx, yy, [[0, '#0000'], [.15, '#000'], [.85, '#000'], [1, '#0000']])
      ctx.fillRect(0, 0, w, h)
    }
    return sprite
  })
}

function scene(ctx, { width: w, height: h, pixelRatio: ratio }, g, pieces) {
  ctx.fillStyle = gradient(ctx, 0, 0, w, h, [[0, '#121235'], [.48, '#080f24'], [1, '#151131']])
  ctx.fillRect(0, 0, w, h)
  for (const [x, y, color] of [[w * .13, h * .22, '#493599'], [w * .86, h * .76, '#164b80']]) {
    const r = Math.min(w, h) * .65
    const nebula = ctx.createRadialGradient(x, y, 0, x, y, r)
    nebula.addColorStop(0, color + '94')
    nebula.addColorStop(.48, color + '46')
    nebula.addColorStop(1, color + '00')
    ctx.fillStyle = nebula
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // 横版把两侧星云移出棋盘，避免大屏上原图被九宫完全遮住。
  ctx.globalAlpha = .72
  for (const [i, sprite] of pieces.entries()) {
    const scale = Math.min(1 / ratio, w * (g.wide ? .49 : 1) / sprite.width, h / sprite.height)
    const sw = sprite.width * scale, sh = sprite.height * scale
    const cx = g.wide ? (i === 0 ? g.board.x * .57 : w - g.board.x * .57) : w / 2
    const y = (h - sh) * (g.wide ? (i === 0 ? .16 : .84) : .5)
    ctx.drawImage(sprite, cx - sw / 2, y, sw, sh)
  }
  ctx.globalAlpha = 1
  ctx.strokeStyle = '#91adfe28'
  ctx.lineWidth = 1 / ratio
  for (let k = 0; k < 3; k++) {
    ctx.beginPath()
    ctx.ellipse(w * .5, h * .49, w * (.33 + .069 * k), h * (.16 + k * .09), -.35, 0, Math.PI * 2)
    ctx.stroke()
  }
  for (let k = 1; k <= 220; k++) {
    const x = (((k * 97.374) % 101) / 101) * w
    const y = (((k * 39.773) % 103) / 103) * h
    ctx.fillStyle = k % 5 ? '#bedaff60' : '#d0c6ff85'
    if (k % 31 === 0) star(ctx, x, y, 3, '#bfddff94')
    else ctx.fillRect(x, y, k % 5 ? .9 : 1.4, k % 5 ? .9 : 1.4)
  }
}

function cabinet(ctx, { x, y, w, h }, fine, ratio) {
  glass(ctx, x - 3, y + 5, w + 6, h + 2, 15, '#03071dc4')
  glass(ctx, x, y, w, h, 13,
    gradient(ctx, x, y, x + w, y + h, [[0, '#182446f5'], [.5, '#101835f7'], [1, '#161535f5']]), '#6482b9c7')
  glass(ctx, x + 3, y + 3, w - 6, h - 6, 10, null, '#a4caff30', 1 / ratio)
  if (fine) {
    const shine = gradient(ctx, x, y, x + w, y, [[0, '#8af1ff08'], [.48, '#b7eaff85'], [1, '#b7eaff08']])
    glass(ctx, x + 12, y + 2, w - 24, 2, 1, shine)
    for (const px of [x + 7, x + w - 7]) star(ctx, px, y + h - 8, 2, '#9aade7a0')
  }
}

function boardFrame(ctx, { x, y, w }, fine, ratio) {
  for (const [extension, fill] of [[10, '#4163bf22'], [7, '#181d49c9'], [4, '#080e25']]) {
    glass(ctx, x - extension, y - extension, w + 2 * extension, w + 2 * extension, extension + 6, fill, '#88b4ff45')
  }
  const panel = gradient(ctx, x, y, x + w * .7, y + w,
    [[0, '#101d38f6'], [.25, '#0a1028ee'], [.72, '#0e1328f4'], [1, '#151838f4']])
  glass(ctx, x, y, w, w, 3, panel, '#8abef0')
  const step = w / 9
  for (let k = 0; k < 9; k++) {
    if ((Math.floor(k / 3) + k % 3) % 2) {
      ctx.fillStyle = '#8b77ef12'
      ctx.fillRect(x + k % 3 * step * 3, y + Math.floor(k / 3) * step * 3, step * 3, step * 3)
    }
  }
  for (const [skip, weight, color] of [[false, 1 / ratio, '#6686bb69'], [true, 7, '#588ef333'],
    [true, 4, '#6abeff4d'], [true, 1.7, '#9deaffcf']]) {
    ctx.strokeStyle = color
    ctx.lineWidth = weight
    ctx.beginPath()
    for (let k = 1; k < 9; k++) {
      if ((k % 3 === 0) !== skip) continue
      const gx = snapLine(x + k * step, ratio), gy = snapLine(y + k * step, ratio)
      ctx.moveTo(gx, y); ctx.lineTo(gx, y + w)
      ctx.moveTo(x, gy); ctx.lineTo(x + w, gy)
    }
    ctx.stroke()
  }
  if (fine) {
    for (let r = 1; r <= 2; r++) for (let c = 1; c <= 2; c++) {
      star(ctx, x + c * w / 3, y + r * w / 3, 5, '#c1f4ffc4')
    }
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x0 = x + (sx < 0 ? w : 0) - sx * 5, y0 = y + (sy < 0 ? w : 0) - sy * 5
      ctx.beginPath()
      ctx.moveTo(x0, y0 + sy * 23); ctx.lineTo(x0, y0); ctx.lineTo(x0 + sx * 23, y0)
      ctx.strokeStyle = '#a6dcff'
      ctx.lineWidth = 1.4
      ctx.stroke()
    }
  }
}

export function paintStatic(ctx, view, g, pieces) {
  const ratio = view.pixelRatio, fine = g.step * ratio >= 70
  scene(ctx, view, g, pieces)
  cabinet(ctx, g.info, fine, ratio)
  cabinet(ctx, g.pad, fine, ratio)
  boardFrame(ctx, g.board, fine, ratio)
}

function glyphStyle(size, color, weight = 700) {
  return { size, color, font: MONO, weight }
}

export function glyphs(step, ratio) {
  const hasDetail = step * ratio >= 70
  const cache = new Map()
  function digit(ctx, value, kind, x, y, scale = 1) {
    const key = kind + value
    let sprite = cache.get(key)
    if (!sprite) {
      const image = document.createElement('canvas')
      image.width = image.height = Math.ceil(step * ratio)
      const density = image.width / step
      const stamp = image.getContext('2d')
      stamp.scale(density, density)
      const center = step / 2, size = step * .65
      const color = kind === 'given' ? WHITE : kind === 'wrong' ? WRONG : COLORS[value]
      if (kind !== 'given') {
        stamp.shadowColor = color
        stamp.shadowBlur = (hasDetail ? 4.3 : 2.6) * density
        text(stamp, value, center, center, glyphStyle(size, color, 900))
        stamp.shadowBlur = 0
      }
      text(stamp, value, center, center, glyphStyle(size, hasDetail && kind === 'entry'
        ? gradient(stamp, 0, step * .24, 0, step * .77, [[0, '#f7fbff'], [.28, color], [1, color]])
        : color, 900))
      sprite = image
      cache.set(key, image)
    }
    const w = step * scale
    ctx.drawImage(sprite, x - w / 2, y - w / 2, w, w)
  }
  return {
    digit, grade: hasDetail ? 'fine' : 'compact',
    destroy() { for (const image of cache.values()) image.width = image.height = 0; cache.clear() },
  }
}

export function highlights(ctx, g, state, selected, focus) {
  const lit = selected < 0 ? focus : state.cells[selected]
  const peers = PEERS[selected]
  for (const [i, { x, y, w }] of g.cells.entries()) {
    if (state.given[i]) {
      glass(ctx, x + 2, y + 2, w - 4, w - 4, 3, '#263550', '#6e89b149', .7)
      ctx.fillStyle = '#a0bbec8c'
      ctx.fillRect(x + 4, y + 4, w * .14, 1)
    }
    if (peers?.includes(i)) {
      glass(ctx, x + 2, y + 2, w - 4, w - 4, 3, state.given[i] ? '#547c962c' : '#18324b')
    }
    if (i !== selected && lit && lit === state.cells[i] && !isWrong(state, i)) {
      glass(ctx, x + 2.5, y + 2.5, w - 5, w - 5, 4, '#39294f', '#d3a3ffad', 1.3)
      ctx.fillStyle = '#e1c5ff'
      ctx.fillRect(x + w * .36, y + w - 5, w * .28, 1)
    }
    if (i === selected) {
      glass(ctx, x + 2, y + 2, w - 4, w - 4, 4, '#244663', '#7ef8ff4d', 5)
      glass(ctx, x + 2, y + 2, w - 4, w - 4, 4, null, '#9cf8ff', 1.8)
    }
    if (isWrong(state, i)) glass(ctx, x + 4, y + 4, w - 8, w - 8, 4, '#4d223b', '#ff829ab8')
  }
}

export function cellContent(ctx, g, state, glyph, index, { alpha = 1, shift = 0, lift = 0, scale = 1 } = {}) {
  if (alpha <= 0) return
  const { x, y, w } = g.cells[index]
  const value = state.cells[index]
  if (alpha !== 1) ctx.globalAlpha = alpha
  if (value) {
    glyph.digit(ctx, value, state.given[index] ? 'given' : isWrong(state, index) ? 'wrong' : 'entry',
      x + w / 2 + shift, y + w / 2 - lift, scale)
  } else if (state.notes[index]) {
    for (let d = 1; d <= 9; d++) {
      if (state.notes[index] & noteBit(d)) {
        const px = x + w * (.21 + (d - 1) % 3 * .29)
        const py = y + w * (.215 + Math.floor((d - 1) / 3) * .285)
        text(ctx, d, px, py, glyphStyle(w * .275, COLORS[d]))
      }
    }
  }
  if (alpha !== 1) ctx.globalAlpha = 1
}

function key(ctx, b, color, active, dim, pressed) {
  const { x, w, h } = b
  const y = b.y + (pressed ? 2 : 0)
  glass(ctx, x + 1.5, b.y + 3, w - 3, h - 4, 7, '#060c25')
  const surface = gradient(ctx, x, y, x + w * .22, y + h, dim
    ? [[0, '#19213c'], [1, '#10152c']]
    : [[0, active ? '#35527b' : '#253454'], [.27, '#202b50'], [1, '#10172f']])
  glass(ctx, x + 1.5, y + 1, w - 3, h - 5, 7, surface, dim ? '#45506d' : color + (active ? 'ef' : '8c'), active ? 1.6 : .85)
  if (!dim) {
    glass(ctx, x + w * .19, y + 4.3, w * .62, 2, 1,
      gradient(ctx, x, y, x + w, y, [[0, color + '17'], [.46, color + '7e'], [1, color + '1a']]))
    if (active) glass(ctx, x + w / 2 - 6, y + h - 8, 12, 2, 1, color)
  }
  return y - b.y
}

function toolIcon(ctx, id, x, y, scale, color) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.lineWidth = 1.85
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  if (id === 'undo') {
    ctx.moveTo(-5, -3)
    ctx.bezierCurveTo(2, -6.7, 8, -4.5, 7.5, .9)
    ctx.bezierCurveTo(7.3, 4.4, 4.5, 6, .9, 6)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(-8.5, -2.7)
    ctx.lineTo(-2.7, -7.7)
    ctx.lineTo(-2.3, 1.8)
    ctx.closePath()
    ctx.fill()
  } else if (id === 'erase') {
    ctx.moveTo(-8, 0); ctx.lineTo(-3.5, -5.6); ctx.lineTo(6.7, -5.6)
    ctx.quadraticCurveTo(8.3, -5.6, 8.3, -4)
    ctx.lineTo(8.3, 4)
    ctx.quadraticCurveTo(8.3, 5.6, 6.7, 5.6)
    ctx.lineTo(-3.5, 5.6); ctx.closePath()
    ctx.moveTo(-.6, -2); ctx.lineTo(3.6, 2)
    ctx.moveTo(-.6, 2); ctx.lineTo(3.6, -2)
    ctx.stroke()
  } else if (id === 'note') {
    ctx.moveTo(-7.2, 7.1); ctx.lineTo(-6, 2.1); ctx.lineTo(3.2, -7.1)
    ctx.quadraticCurveTo(4.3, -8.2, 5.4, -7.1)
    ctx.lineTo(7.1, -5.4)
    ctx.quadraticCurveTo(8.2, -4.3, 7.1, -3.2)
    ctx.lineTo(-2.1, 6); ctx.closePath()
    ctx.moveTo(1.2, -5.1); ctx.lineTo(5.2, -1.1)
    ctx.stroke()
  } else {
    ctx.moveTo(0, -7.2); ctx.lineTo(2, -2); ctx.lineTo(7.2, 0)
    ctx.lineTo(2, 2); ctx.lineTo(0, 7.2); ctx.lineTo(-2, 2)
    ctx.lineTo(-7.2, 0); ctx.lineTo(-2, -2); ctx.closePath()
    ctx.stroke()
  }
  ctx.restore()
}

function checkMark(ctx, x, y, size) {
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(x - size * .48, y)
  ctx.lineTo(x - size * .14, y + size * .32)
  ctx.lineTo(x + size * .51, y - size * .40)
  ctx.strokeStyle = '#8a98b1'
  ctx.lineWidth = size * .17
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
}

export function mmss(ms) {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function hud(ctx, g, state, { time, count, left, selected, focus, note, press, notice }) {
  const { info: a, pad: b, wide, compact } = g
  const x = a.x + a.w / 2
  const lit = selected < 0 ? focus : state.cells[selected]
  const long = time >= 6000000
  if (wide) {
    star(ctx, x, a.y + 24, 9, ICE)
    text(ctx, '星 图 数 独', x, a.y + 52, { color: WHITE, size: 15, weight: 900 })
    text(ctx, '本局用时', x, a.y + 138, { size: 11, color: MUTED })
    text(ctx, mmss(time), x, a.y + 165, glyphStyle(long ? 20 : 27, ICE))
    text(ctx, `错误 ${state.mistakes} / 3`, x, a.y + 207, { size: 13, color: state.mistakes ? WRONG : WHITE })
    text(ctx, `待填 ${left} 格`, x, a.y + 235, { size: 13, color: MUTED })
    text(ctx, `已用提示 ${state.hints}`, x, a.y + 263, { size: 11, color: MUTED })
    text(ctx, '星图控制台', b.x + b.w / 2, b.y + 21, { size: 13, color: ICE, weight: 900 })
    text(ctx, note ? '笔记模式' : '填数模式', b.x + b.w / 2, b.y + 40,
      { size: 11, color: note ? '#ffdc9b' : MUTED })
  } else if (!notice) {
    const y = a.y + (compact ? 17 : 22)
    text(ctx, `待填 ${left} 格`, a.x + 13, y, { align: 'left', size: 12, color: MUTED })
    text(ctx, mmss(time), x, y, glyphStyle(long ? 19 : compact ? 21 : 24, ICE))
    text(ctx, `错误 ${state.mistakes}/3`, a.x + a.w - 13, y, {
      align: 'right', size: 12, color: state.mistakes ? WRONG : MUTED,
    })
  }
  for (const item of g.diffs) {
    const active = state.diff === item.id
    const off = key(ctx, item, ICE, active, false, press === item)
    text(ctx, DIFFS[item.id].label, item.x + item.w / 2, item.y + item.h * .45 + off,
      { size: wide ? Math.min(13, item.w * .36) : 13, color: active ? ICE : WHITE })
  }
  for (const button of g.tools) {
    const active = button.id === 'note' && note
    const dim = button.id === 'undo' && !state.history.length
    const off = key(ctx, button, active ? '#ffcc8e' : '#99b6fa', active, dim, press === button)
    const bx = button.x + button.w / 2, cy = button.y + (button.h - 3) / 2 + off
    const scale = button.h / 45
    toolIcon(ctx, button.id, bx, cy - 6.5 * scale, scale, active ? '#ffdc9b' : dim ? '#97a6c3' : MUTED)
    text(ctx, active ? '笔记·开' : button.label, bx, cy + 9.5 * scale, { size: 11 * scale, color: dim ? MUTED : WHITE })
  }
  for (const button of g.digits) {
    const d = button.id, rest = 9 - count[d]
    const off = key(ctx, button, COLORS[d], lit === d, !rest, press === button)
    const bx = button.x + button.w / 2
    text(ctx, d, bx, button.y + button.h * .36 + off, glyphStyle(compact ? 20 : 22, rest ? COLORS[d] : '#8a98b1', 900))
    const badgeY = button.y + button.h * .70 + off
    if (rest) text(ctx, `×${rest}`, bx, badgeY, glyphStyle(11, WHITE))
    else checkMark(ctx, bx, badgeY, 10)
  }
  if (!notice) return
  const w = wide ? Math.min(a.w + 8, 178) : Math.min(320, notice.length * 13 + 21)
  const tx = x
  const ty = wide ? a.y + a.h + 10 : a.y + (compact ? 4 : 8)
  const th = compact ? 25 : 28
  glass(ctx, tx - w / 2, ty, w, th, 8, '#0b142af8', '#a6caee')
  text(ctx, notice, tx, ty + th / 2, { size: Math.min(12, (w - 10) / notice.length), color: WHITE })
}

export function ambientStars(ctx, now, view, g, dirty) {
  for (const r of dirty.splice(0)) ctx.clearRect(...r)
  for (let i = 0; i < 14; i++) {
    const { width: w, height: h } = view
    const x = g.wide ? w / 2 + (i % 2 ? -1 : 1) * (g.board.w / 2 + 8 + (i % 4) * 3)
      : i % 2 ? 6 : w - 6
    const y = 12 + i * ((h - 24) / 14)
    const r = 2.5 + unit(.5 + .5 * Math.sin(now / 930 + i * 2)) * 2.4
    ctx.globalAlpha = .18 + .5 * (.5 + .5 * Math.sin(now / 690 + i * 1.2))
    star(ctx, x, y, r, i % 3 ? ICE : '#c6a7ff')
    dirty.push([x - 6, y - 6, 12, 12])
  }
  ctx.globalAlpha = 1
}

export const palaceStart = (i) => Math.floor(box(i) / 3) * 27 + box(i) % 3 * 3
