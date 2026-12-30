import { CROSS, EMPTY, FILL, LEVELS } from '../nonogram-core.js'
import { drawCover } from './assets.js'
import { easeOut, spring, unit } from './fx.js'
import { roundRect, snapLine, text } from './kit.js'
import { gridSize, mid, numberSlot, rowIndex } from './nonogramLayout.js'

const INK = '#193f61'
const SOFT = '#49647b'
const MINT = '#147468'
const FACE = '"PingFang SC", "Microsoft YaHei", system-ui, sans-serif'
const MONO = 'ui-monospace, monospace'
const CLUES = 'Manrope, system-ui, sans-serif'
const PALETTES = [
  ['#ffb39c', '#fa7466', '#db4d55', '#a63f51'],
  ['#ffb9ae', '#fa8692', '#d85a79', '#ac4260'],
  ['#ffec91', '#ffd36e', '#dba03a', '#90662b'],
  ['#a0f0dd', '#59d6ba', '#2ea995', '#287c7d'],
  ['#a4e7ff', '#6dcbed', '#3f9acb', '#33789e'],
  ['#d9d1ff', '#a99ae8', '#826bc5', '#654daa'],
]

function shade(ctx, x, y, u, v, ...colors) {
  const brush = ctx.createLinearGradient(x, y, u, v)
  colors.forEach((color, i) => brush.addColorStop(i / (colors.length - 1), color))
  return brush
}

function pill(ctx, x, y, w, h, r, fill, stroke, line = 1) {
  roundRect(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke() }
}

function path(ctx, points, color, width) {
  ctx.beginPath()
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
  ctx.lineWidth = width
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = color
  ctx.stroke()
}

function label(ctx, value, x, y, size = 14, color = INK, weight = 800, font = FACE) {
  text(ctx, value, x, y, { size, color, weight, font })
}

function panel(ctx, { x, y, w, h }, r = 15, bright = false) {
  pill(ctx, x - 1, y + 3, w + 2, h + 1, r, '#1b668845')
  pill(ctx, x, y, w, h, r, shade(ctx, x, y, x + w, y + h, '#ffffff', bright ? '#fffdf9' : '#eafbf5'), '#507d9b', 1.6)
  roundRect(ctx, x + 3, y + 3, w - 6, h - 6, r - 3)
  ctx.lineWidth = 1
  ctx.strokeStyle = bright ? '#b7deeb' : '#ffffff'
  ctx.stroke()
}

function tilePaint(ctx, s, tone, detailed, flush = false) {
  const [light, face, base, line] = PALETTES[tone]
  const p = s * (flush ? .017 : .065)
  const w = s - p * 2, depth = s * (flush ? .065 : .12), r = s * (flush ? .095 : .17)
  pill(ctx, p, p + s * .025, w, w, r, '#25486530')
  pill(ctx, p, p, w, w, r, shade(ctx, 0, 0, s, s, light, base), line, Math.max(.7, s * .019))
  pill(ctx, p + s * .031, p + s * .027, w - s * .061, w - depth, r * .78,
    shade(ctx, 0, p, s * .24, p + w, light, face, face))
  path(ctx, [[p + s * .125, p + s * .135], [p + s * .25, p + s * .079], [p + w - s * .17, p + s * .079]], '#fff8e5b0', s * .037)
  if (detailed) {
    path(ctx, [[p + s * .09, p + s * .23], [p + s * .09, p + w * .55]], '#fff9e5aa', s * .025)
    path(ctx, [[p + w * .54, p + w - s * .067], [p + w * .79, p + w - s * .067]], '#ffffff40', s * .021)
  }
}

function graphite(ctx, s) {
  const q = s * .195, c = s / 2
  path(ctx, [[c - q - 1, c - q], [c - q * .09, c + q * .15], [c + q, c + q]], '#74818e', Math.max(1.15, s * .051))
  path(ctx, [[c + q * .9, c - q], [c + q * .14, c - q * .28], [c - q, c + q * .9]], '#697988', Math.max(1.1, s * .046))
  if (s >= 22) path(ctx, [[c - q, c - q * .7], [c + q, c + q * 1.18]], '#87949d90', s * .014)
}

export function tileCache(step, ratio) {
  const pixels = Math.max(1, Math.ceil(step * ratio * 1.06))
  const faces = Array.from({ length: 13 }, (_, index) => {
    const sheet = document.createElement('canvas')
    sheet.width = sheet.height = pixels
    const ctx = sheet.getContext('2d')
    ctx.scale(pixels / step, pixels / step)
    if (index === 12) graphite(ctx, step)
    else tilePaint(ctx, step, index % 6, pixels >= 48, index >= 6)
    return sheet
  })
  return {
    draw(ctx, kind, x, y, w = step, h = step) { ctx.drawImage(faces[kind], x - w / 2, y - h / 2, w, h) },
    dispose() { for (const sheet of faces) sheet.width = sheet.height = 0 },
  }
}

export function themeOf({ seed, size }) {
  const tint = [0, 0, 0, 1, 2, 3]
  const reveal = [0, 2, 3, 4, 5, 1]
  const phase = (seed >>> 3) % tint.length
  return Array.from({ length: size * size }, (_, i) => {
    const r = rowIndex(i, size), c = i % size
    const region = Math.floor(r * 2.6 / size) * 2 + Math.floor(c * 2.6 / size)
    const band = Math.floor((r + c * .78) * 3.4 / size)
    return [tint[(region + phase) % tint.length], 6 + reveal[(band + phase) % reveal.length]]
  })
}

function spark(ctx, x, y, s, color) {
  ctx.beginPath()
  ctx.moveTo(x, y - s); ctx.lineTo(x + s * .24, y - s * .22)
  ctx.lineTo(x + s * .73, y); ctx.lineTo(x + s * .24, y + s * .22)
  ctx.lineTo(x, y + s); ctx.lineTo(x - s * .24, y + s * .22)
  ctx.lineTo(x - s * .73, y); ctx.lineTo(x - s * .24, y - s * .22)
  ctx.closePath(); ctx.fillStyle = color; ctx.fill()
}

function pencil(ctx, x, y, size, angle) {
  ctx.save()
  ctx.translate(x, y); ctx.rotate(angle); ctx.scale(size, size)
  const body = shade(ctx, 0, -.22, 0, .22, '#fff085', '#ffc951', '#e79d3e')
  pill(ctx, -.8, -.2, 1.61, .4, .11, body, '#8b642f', .017)
  pill(ctx, -.83, -.2, .23, .4, .10, shade(ctx, 0, -.2, 0, .2, '#ffc0c5', '#f17887'), '#9f5f66', .018)
  pill(ctx, -.61, -.2, .14, .4, .025, shade(ctx, 0, -.2, 0, .2, '#f9fbfc', '#a6c4ce'))
  ctx.beginPath(); ctx.moveTo(.71, -.2); ctx.lineTo(1.18, 0); ctx.lineTo(.71, .2); ctx.closePath()
  ctx.fillStyle = '#ffe3ae'; ctx.fill()
  ctx.beginPath(); ctx.moveTo(1.02, -.07); ctx.lineTo(1.18, 0); ctx.lineTo(1.02, .07); ctx.closePath()
  ctx.fillStyle = INK; ctx.fill()
  ctx.restore()
}

function fallback(ctx, { width: w, height: h, layout }) {
  ctx.fillStyle = shade(ctx, 0, 0, w * .11, h, '#60cef3', '#aaf0fa', '#b9fbe0')
  ctx.fillRect(0, 0, w, h)
  const s = Math.max(17, h / 25)
  for (let r = 0; r * s < h; r++) for (let c = r % 2; c * s < w; c += 2) {
    ctx.fillStyle = (r + c * 7) % 3 ? '#ffffff17' : '#4bbdd017'
    ctx.fillRect(c * s, r * s, s, s)
  }
  const wide = layout === 'landscape'
  pencil(ctx, w - (wide ? 21 : 30), wide ? h * .21 : 23, wide ? 63 : 42, 2.48)
  pencil(ctx, wide ? 29 : 14, h - (wide ? 56 : 13), wide ? 56 : 34, -.62)
  for (const [x, y, tone, angle] of [[18, 22, 0, -.28], [50, 16, 2, .22], [78, 28, 3, -.16],
    [w - 12, h - 31, 2, .15], [w - 37, h - 16, 0, -.21], [w - 70, h - 14, 3, .24]]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.translate(-13, -13)
    tilePaint(ctx, wide ? 32 : 25, tone, true)
    ctx.restore()
  }
  for (const [x, y] of [[28, h * .28], [w - 20, h * .72], [w - 58, h - 49], [57, 43]]) spark(ctx, x, y, 8, '#fffde6')
}

export function scene(ctx, view, image) {
  if (image) drawCover(ctx, image, view.width, view.height)
  else fallback(ctx, view)
}

export function basePanels(ctx, lay) {
  panel(ctx, lay.board, 15, true)
  panel(ctx, lay.left, lay.wide ? 17 : 11)
  panel(ctx, lay.right, lay.wide ? 17 : 12)
}

export function grid(ctx, lay, game, done, active, ratio) {
  const { gx, gy, cell, n, font } = lay, size = gridSize(lay)
  const row = rowIndex(active, n), col = active % n
  ctx.fillStyle = '#f5fbff'
  ctx.fillRect(gx, gy, size, size)
  ctx.fillStyle = '#eaf6fa'
  for (let r = 0; r < n; r += 5) for (let c = (r / 5 % 2) * 5; c < n; c += 10) {
    ctx.fillRect(gx + c * cell, gy + r * cell, cell * 5, cell * 5)
  }
  if (active >= 0) {
    ctx.fillStyle = '#a2e7e4a0'
    ctx.fillRect(lay.board.x + 5, gy + row * cell, size + gx - lay.board.x - 5, cell)
    ctx.fillRect(gx + col * cell, lay.board.y + 5, cell, size + gy - lay.board.y - 5)
  }
  for (let i = 0; i <= n; i++) {
    const bold = i % 5 === 0
    const x = snapLine(gx + cell * i, ratio), y = snapLine(gy + cell * i, ratio)
    ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x, gy + size)
    ctx.moveTo(gx, y); ctx.lineTo(gx + size, y)
    ctx.strokeStyle = bold ? '#6789a4' : '#b0c9d9'
    ctx.lineWidth = bold ? Math.max(1.35, cell * .041) : Math.max(.72, cell * .019)
    ctx.stroke()
  }
  for (let i = 0; i < n; i++) {
    const y = gy + (i + .5) * cell, x = gx + (i + .5) * cell
    const r = game.rows[i].length ? game.rows[i] : [0]
    const c = game.cols[i].length ? game.cols[i] : [0]
    let offset = font * 1.18
    for (let j = r.length - 1; j >= 0; j--) {
      const slot = numberSlot(r[j], font)
      label(ctx, r[j], gx - offset - slot / 2, y, font, done.rows[i] ? SOFT : INK, 900, CLUES)
      offset += slot
    }
    for (let j = 0; j < c.length; j++) {
      label(ctx, c[j], x, gy - font * (1.63 + (c.length - 1 - j) * 1.14), font, done.cols[i] ? SOFT : INK, 900, CLUES)
    }
    if (done.rows[i]) tick(ctx, gx - font * .60, y, font)
    if (done.cols[i]) tick(ctx, x, gy - font * .56, font)
  }
}

function tick(ctx, x, y, s) {
  path(ctx, [[x - .29 * s, y], [x - .08 * s, y + .20 * s], [x + .31 * s, y - .22 * s]], MINT, Math.max(1.15, s * .12))
}

function icon(ctx, key, x, y, scale, color) {
  ctx.save()
  ctx.translate(x, y); ctx.scale(scale, scale)
  ctx.lineWidth = 1.8; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = ctx.fillStyle = color
  ctx.beginPath()
  if (key === FILL) {
    roundRect(ctx, -6, -6, 12, 12, 2.7); ctx.fill()
    path(ctx, [[-3.7, 1], [-3.7, -3.7], [2, -3.7]], '#fff', 1.2)
  } else if (key === CROSS) path(ctx, [[-4.8, -4.8], [4.8, 4.8], [0, 0], [4.8, -4.8], [-4.8, 4.8]], color, 1.8)
  else if (key === 'undo') {
    ctx.moveTo(-5, -3); ctx.bezierCurveTo(2, -6.7, 8, -4.5, 7.5, .9); ctx.bezierCurveTo(7.3, 4.4, 4.5, 6, .9, 6); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(-8.5, -2.7); ctx.lineTo(-2.7, -7.7); ctx.lineTo(-2.3, 1.8); ctx.closePath(); ctx.fill()
  } else if (key === EMPTY) {
    ctx.moveTo(-8, 0); ctx.lineTo(-3.5, -5.6); ctx.lineTo(6.7, -5.6); ctx.quadraticCurveTo(8.3, -5.6, 8.3, -4)
    ctx.lineTo(8.3, 4); ctx.quadraticCurveTo(8.3, 5.6, 6.7, 5.6); ctx.lineTo(-3.5, 5.6); ctx.closePath()
    ctx.moveTo(-.6, -2); ctx.lineTo(3.6, 2); ctx.moveTo(-.6, 2); ctx.lineTo(3.6, -2); ctx.stroke()
  } else {
    ctx.moveTo(0, -7.2); ctx.lineTo(2, -2); ctx.lineTo(7.2, 0); ctx.lineTo(2, 2)
    ctx.lineTo(0, 7.2); ctx.lineTo(-2, 2); ctx.lineTo(-7.2, 0); ctx.lineTo(-2, -2); ctx.closePath()
    ctx.stroke()
  }
  ctx.restore()
}

export function hud(ctx, lay, data) {
  const { wide, left: a, right: b, tools } = lay
  const { level, clock, count, tool, canUndo, notice, ready, done, press } = data
  const [cx, cy] = mid(a)
  const caption = `${LEVELS[level].label} · ${lay.n}×${lay.n}`
  const progress = count / (lay.n * 2)
  if (wide) {
    label(ctx, '像 素 题 板', cx, a.y + 30, 19)
    for (const [j, tone] of [0, 0, 2, 3, 4].entries()) {
      ctx.save(); ctx.translate(cx - 35 + 14 * j, a.y + 50 + (j % 2) * 7); tilePaint(ctx, 14, tone, false); ctx.restore()
    }
    label(ctx, caption, cx, a.y + 92, 15)
    label(ctx, clock, cx, a.y + 132, Math.min(25, (a.w - 20) / (clock.length * .62)), INK, 900, MONO)
    label(ctx, `完成线索 ${count}/${lay.n * 2}`, cx, a.y + 175, 13, SOFT)
    const w = a.w - 30
    pill(ctx, a.x + 15, a.y + 196, w, 9, 5, '#d0e9e6')
    if (progress) pill(ctx, a.x + 15, a.y + 196, w * progress, 9, 5, shade(ctx, 0, a.y + 196, 0, a.y + 205, '#68d3bb', '#36a892'))
    label(ctx, ready ? done ? '拼图完成' : '进度随时保存' : '准备题目', cx, a.y + 224, 12, SOFT)
    label(ctx, '绘 图 工 具', b.x + b.w / 2, b.y + 24, 17)
    label(ctx, notice || (done ? '像素画已完成' : tool === FILL ? '涂色模式' : tool === CROSS ? '打叉模式' : '擦除模式'),
      b.x + b.w / 2, b.y + 45, notice && b.w < 153 ? 11 : 12, notice ? '#873748' : SOFT)
    label(ctx, '右键打叉 · 拖动成组', b.x + b.w / 2, b.y + 228, 12, SOFT)
  } else {
    label(ctx, caption, a.x + a.w * .17, cy, 12.6)
    label(ctx, clock, cx, cy, 14, INK, 900, MONO)
    label(ctx, notice || `线索 ${count}/${lay.n * 2}`, a.x + a.w * .82, cy, notice ? 10.8 : 12.3, notice ? '#873748' : SOFT)
  }
  for (const t of tools) {
    const active = t.key === tool
    const enabled = ready && !done && (t.key !== 'undo' || canUndo)
    const [mx, my] = mid(t)
    const dy = press === t.key ? 1.5 : 0
    const y = t.y + dy
    ctx.save()
    ctx.globalAlpha = enabled ? 1 : .66
    pill(ctx, t.x, t.y + 2.4, t.w, t.h, 9, active ? '#a74f5b' : '#7296a6')
    pill(ctx, t.x, y, t.w, t.h, 9, shade(ctx, 0, y, 0, y + t.h,
      ...(active ? ['#fff0e5', '#ffc0b0'] : ['#ffffff', '#dfedf5'])), active ? '#a54b59' : '#7696a9')
    const color = active ? '#7d3346' : INK
    const horizontal = wide && t.w >= 68
    icon(ctx, t.key, mx + (horizontal ? -17 : 0), my + dy - (horizontal ? 0 : 8), wide ? 1 : .94, color)
    label(ctx, t.label, mx + (horizontal ? 9 : 0), my + dy + (horizontal ? 0 : 10), wide ? 13 : 12.5, color)
    ctx.restore()
  }
}

export function marks(ctx, lay, game, colors, tiles, ignore) {
  const { cell } = lay
  game.marks.forEach((v, i) => {
    if (!v || ignore.has(i)) return
    const { x, y } = lay.centre(i)
    tiles.draw(ctx, v === CROSS ? 12 : colors[i][0], x, y, cell, cell)
  })
}

export function animatedMark(ctx, lay, game, tiles, color, i, age, reduced) {
  const { cell } = lay, { x, y } = lay.centre(i), cross = game.marks[i] === CROSS
  const p = unit(age / (reduced ? 100 : 165))
  const size = cell * (reduced ? 1 : .65 + .35 * spring(p))
  ctx.save()
  ctx.globalAlpha *= reduced ? p : .45 + .55 * easeOut(p)
  tiles.draw(ctx, cross ? 12 : color[0], x, y, size, size)
  ctx.restore()
}

export function cursorRing(ctx, lay, i, hinted = false) {
  const s = lay.cell, { x, y } = lay.centre(i)
  roundRect(ctx, x - s * .43, y - s * .43, s * .86, s * .86, s * .16)
  ctx.lineWidth = Math.max(2.7, s * .07); ctx.strokeStyle = '#fffbee'; ctx.stroke()
  if (hinted) ctx.setLineDash([s * .16, s * .10])
  ctx.lineWidth = Math.max(1.1, s * .034); ctx.strokeStyle = hinted ? '#a34a59' : INK; ctx.stroke()
  if (hinted) ctx.setLineDash([])
}

export function dragCount(ctx, lay, count) {
  const box = lay.board
  const width = Math.min(lay.gx - box.x - 12, Math.max(33, lay.cell * .85))
  const h = Math.min(lay.gy - box.y - 12, Math.max(18, lay.font * 1.55))
  const x = (box.x + lay.gx - width) / 2, y = (box.y + lay.gy - h) / 2
  pill(ctx, x, y, width, h, h / 2, INK, '#ffffff', 1)
  label(ctx, `${count} 格`, x + width / 2, y + h / 2, Math.min(h * .55, width * .29), '#fffdf0')
}

export function sweep(ctx, lay, axis, i, age) {
  const size = gridSize(lay), s = lay.cell, t = unit(age / 390)
  const horizontal = axis === 'rows'
  const x = lay.gx + (horizontal ? 0 : i * s), y = lay.gy + (horizontal ? i * s : 0)
  const a = (size + s * 3) * easeOut(t) - s * 1.5
  const px = horizontal ? x + a : x, py = horizontal ? y : y + a
  ctx.save()
  ctx.beginPath(); ctx.rect(x, y, horizontal ? size : s, horizontal ? s : size); ctx.clip()
  ctx.globalAlpha = Math.sin(Math.PI * t) * .91
  ctx.fillStyle = shade(ctx, px - (horizontal ? s : 0), py - (horizontal ? 0 : s), px + (horizontal ? s : 0), py + (horizontal ? 0 : s),
    '#7bdbcf00', '#f8fff8', '#d2f6be00')
  ctx.fillRect(px - (horizontal ? s : 0), py - (horizontal ? 0 : s), horizontal ? 2 * s : s, horizontal ? s : 2 * s)
  ctx.restore()
}

const FLIP_SPREAD = 570, FLIP_TIME = 410
export const PICTURE_AT = 1000

export function finaleArt(ctx, lay, game, tiles, colors, age, crosses) {
  const { n, cell } = lay
  const fade = 1 - unit(age / 230)
  const center = easeOut(unit((age - 90) / 760))
  const [bx, by] = mid(lay.board), half = gridSize(lay) / 2
  const dx = (bx - lay.gx - half) * center, dy = (by - lay.gy - half) * center
  game.marks.forEach((v, i) => {
    const { x, y } = lay.centre(i)
    if (v === FILL) {
      const delay = (i % n + rowIndex(i, n)) * (FLIP_SPREAD / (n * 2 - 2))
      const p = unit((age - delay) / FLIP_TIME)
      const flip = Math.abs(Math.cos(p * Math.PI))
      tiles.draw(ctx, colors[i][p >= .5 ? 1 : 0], x + dx, y + dy - cell * .14 * Math.sin(Math.PI * p), cell, cell * Math.max(.045, flip))
    } else if (crosses[i] === CROSS && fade) {
      ctx.globalAlpha = fade
      tiles.draw(ctx, 12, x, y)
      ctx.globalAlpha = 1
    }
  })
}

const TITLE = '拼好啦！'
const TITLE_COLORS = [0, 2, 3, 4]
const titleSize = (lay) => Math.min(86, lay.board.w * .185)

export function victoryFaces(lay, ratio) {
  const size = titleSize(lay), width = size * 1.21
  const faces = [...TITLE].map((char, i) => {
    const layer = document.createElement('canvas')
    layer.width = layer.height = Math.ceil(width * ratio * 1.02)
    const ctx = layer.getContext('2d')
    ctx.scale(layer.width / width, layer.height / width)
    label(ctx, char, width / 2, width / 2, size, '#fff', 1000)
    ctx.globalCompositeOperation = 'source-atop'
    const step = size * .158
    const [light, face, base] = PALETTES[TITLE_COLORS[i]]
    ctx.fillStyle = shade(ctx, 0, 0, 0, width, light, face, base)
    ctx.fillRect(0, 0, width, width)
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = (c - .15) * step, y = (r - .38) * step
      pill(ctx, x, y, step * .91, step * .91, step * .15,
        (r * 7 + c * 3) % 5 < 2 ? '#ffffff30' : '#fff2d015', '#73375236', step * .036)
      path(ctx, [[x + step * .18, y + step * .19], [x + step * .67, y + step * .19]], '#fff4dc74', step * .067)
    }
    return layer
  })
  return {
    draw(ctx, i) { ctx.drawImage(faces[i], -width / 2, -width / 2, width, width) },
    dispose() { for (const layer of faces) layer.width = layer.height = 0 },
  }
}

export function victory(ctx, lay, time, p, faces) {
  const b = lay.board
  const size = titleSize(lay)
  const [x, y] = mid(b)
  ctx.save()
  ctx.globalAlpha = easeOut(unit(p * 1.5))
  pill(ctx, b.x + 3, b.y + 3, b.w - 6, b.h - 6, 12, '#fffbed38')
  ctx.translate(x, y)
  const grow = .92 + .08 * spring(unit(p))
  ctx.scale(grow, grow)
  const chars = [...TITLE]
  const spacing = size * .91
  for (const [i, ch] of chars.entries()) {
    const tx = (i - 1.5) * spacing
    ctx.save()
    ctx.translate(tx, -size * .29 + (i % 2 ? -1 : 1) * size * .052)
    ctx.rotate((i - 1.5) * .047)
    ctx.font = `1000 ${size}px ${FACE}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
    ctx.lineWidth = size * .212; ctx.strokeStyle = '#fffcee'; ctx.strokeText(ch, 0, size * .046)
    ctx.lineWidth = size * .135; ctx.strokeStyle = '#163c61'; ctx.strokeText(ch, 0, size * .041)
    ctx.fillStyle = PALETTES[TITLE_COLORS[i]][3]; ctx.fillText(ch, 0, size * .047)
    faces.draw(ctx, i)
    ctx.restore()
  }
  for (const [j, dir] of [-1, 1].entries()) {
    spark(ctx, dir * size * 1.64, -size * (.93 - .15 * j), size * .17, '#ffcf61')
    spark(ctx, dir * size * 1.96, size * .38, size * .10, '#db5f66')
  }
  const h = size * .39, w = size * 2.18
  pill(ctx, -w / 2, size * .47, w, h, h / 2, '#fffaf0', '#527b99', 1.4)
  label(ctx, time, 0, size * .47 + h / 2, size * .266, INK, 900, MONO)
  ctx.restore()
}
