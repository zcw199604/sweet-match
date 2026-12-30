import { easeOut, mix, spring, unit } from './fx.js'
import { COLORS, glass, gradient, ICE, palaceStart, star, WHITE } from './sudokuArt.js'
import { text } from './kit.js'
import { col, row } from '../sudoku-core.js'

const TAU = Math.PI * 2
export const INTRO = 620
const PALACES_END = 400
const FLIGHT_END = 670
const CROWN_END = 845
const TITLE_START = 900
export const WIN = TITLE_START + 700
export const LOSE = 420
export const MOVE_MS = { entry: 290, hint: 380, erase: 320, wrong: 240, fade: 100, units: 440 }
const center = ({ x, y, w }) => [x + w / 2, y + w / 2]

export function cellMotion(kind, age) {
  const p = unit(age / MOVE_MS[kind])
  if (kind === 'wrong') return { shake: Math.sin(p * TAU * 3) * (1 - p) }
  if (kind === 'entry') return { alpha: unit((p - .11) * 4.9), scale: .51 + .49 * spring(unit(p * 1.42)) }
  if (kind === 'hint') return { alpha: unit((p - .25) * 3), scale: .9 + .1 * spring(unit(p * 1.4)) }
  if (kind === 'fade') return { alpha: p }
  return {}
}

function ring(ctx, x, y, radius, p, color) {
  if (p <= 0 || p >= 1) return
  ctx.globalAlpha = (1 - p) * .7
  ctx.beginPath()
  ctx.arc(x, y, radius * mix(.25, 1, easeOut(p)), 0, TAU)
  ctx.strokeStyle = color
  ctx.lineWidth = 3 - p * 2
  ctx.stroke()
  ctx.globalAlpha = 1
}

function dust(ctx, x, y, s, p, color, outward) {
  if (p >= 1) return
  ctx.globalAlpha = outward ? (1 - p) ** 1.35 : unit(p * 12) * (1 - p)
  for (let j = 0; j < 18; j++) {
    const angle = j * 2.39996
    const r = s * (j % 4 * .14 + .22) * (outward ? easeOut(p) : 1 - easeOut(p))
    const dx = x + Math.cos(angle) * r, dy = y + Math.sin(angle) * r
    if (j % 3) {
      ctx.fillStyle = j % 2 ? color : WHITE
      ctx.fillRect(dx, dy, s * .033, s * .033)
    } else star(ctx, dx, dy, s * .065, color)
  }
  ctx.globalAlpha = 1
}

export function paintMove(ctx, g, motion, age, glyph) {
  const { index, kind, digit } = motion
  const [x, y] = center(g.cells[index])
  const s = g.step
  const p = unit(age / MOVE_MS[kind])
  const color = COLORS[digit] || ICE
  if (kind === 'entry') {
    dust(ctx, x, y, s, unit(p * 1.35), color, false)
    ring(ctx, x, y, s * .83, unit((p - .22) * 1.28), color)
  } else if (kind === 'erase') {
    dust(ctx, x, y, s, p, color, true)
    if (digit && p < .42) {
      ctx.globalAlpha = 1 - p / .42
      glyph.digit(ctx, digit, 'wrong', x, y, 1 - p * .55)
      ctx.globalAlpha = 1
    }
  } else if (kind === 'hint') {
    const travel = easeOut(unit(p * 1.67))
    const hy = y - s * 1.22 * (1 - travel)
    ctx.globalAlpha = 1 - p
    ctx.fillStyle = gradient(ctx, x, hy - s * .42, x, hy, [[0, '#bcabff00'], [1, '#d6ebff']])
    ctx.fillRect(x - 1.6, hy - s * .42, 3.2, s * .42)
    star(ctx, x, hy, s * (.13 + p * .1), WHITE)
    ctx.globalAlpha = 1
    if (p > .27) dust(ctx, x, y, s * .9, unit((p - .27) / .73), '#d2c2ff', true)
    ring(ctx, x, y, s * .63, unit((p - .35) / .65), '#cfc8ff')
  }
}

const seq = (n) => Array.from({ length: 9 }, (_, i) => n(i))
export function completeUnits(state, index) {
  const r = row(index), c = col(index), start = palaceStart(index)
  return [
    { axis: 'row', cells: seq((i) => r * 9 + i) },
    { axis: 'col', cells: seq((i) => i * 9 + c) },
    { axis: 'box', cells: seq((i) => start + Math.floor(i / 3) * 9 + i % 3) },
  ].filter(({ cells }) => cells.every((i) => state.cells[i] === Number(state.solution[i])))
}

export function sweep(ctx, g, units, age) {
  const sweepTime = unit(age / MOVE_MS.units)
  if (sweepTime >= 1) return
  const step = g.step
  for (const { cells, axis } of units) {
    const first = g.cells[cells[0]]
    const last = g.cells[cells[8]]
    const cross = axis === 'col', square = axis === 'box'
    const x = first.x, y = first.y, w = last.x - x + step, h = last.y - y + step
    const progress = easeOut(unit(sweepTime * 1.43))
    const line = (cross ? y : x) + (cross ? h : w) * progress
    const ramp = step * (square ? 1.4 : 1.9)
    const color = square ? '#d5bbff' : cross ? '#8ae8ff' : '#a5ffdb'
    ctx.save()
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
    ctx.globalAlpha = (1 - sweepTime) * .78
    ctx.fillStyle = gradient(ctx, cross ? x : line - ramp, cross ? line - ramp : y,
      cross ? x : line + ramp * .25, cross ? line + ramp * .25 : y,
      [[0, color + '00'], [.57, color + '39'], [.81, color + 'dc'], [1, color + '00']])
    if (cross) ctx.fillRect(x, line - ramp, w, ramp * 1.25)
    else ctx.fillRect(line - ramp, y, ramp * 1.25, h)
    for (const [k, i] of cells.entries()) {
      const p = unit((sweepTime - (square ? (k % 3) * .15 + Math.floor(k / 3) * .055 : k * .065)) / .30)
      if (p === 0 || p === 1) continue
      ctx.globalAlpha = Math.sin(p * Math.PI) * (1 - sweepTime) * .46
      const a = g.cells[i]
      glass(ctx, a.x + 3, a.y + 3, step - 6, step - 6, 3, color, WHITE)
    }
    ctx.restore()
  }
}

export function introPose(index, age, step) {
  const delay = Math.hypot(row(index) - 4, col(index) - 4) * 62
  const p = unit((age - delay) / 230)
  return { alpha: unit(p * 1.65), lift: step * .12 * (1 - easeOut(p)), scale: .84 + .16 * spring(p) }
}

// 沿皇冠外轮廓依次连线，底边闭合，中间不穿线。
const crown = [
  [.20, .34], [.36, .46], [.50, .28], [.64, .46], [.80, .34], [.70, .62], [.30, .62],
]
const mainStars = [17, 29, 11, 51, 34, 68, 62]
const boxOrder = [0, 1, 2, 5, 8, 7, 6, 3, 4]
const edges = crown.map(([x, y], i) => {
  const [xx, yy] = crown[(i + 1) % crown.length]
  return { x, y, xx, yy, length: Math.hypot(xx - x, yy - y) }
})
const perimeter = edges.reduce((sum, edge) => sum + edge.length, 0)
const destinations = (() => {
  // 固定散布让重绘、缩放和不同帧率看到同一张星图。
  let seed = 27183
  const next = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  return Array.from({ length: 81 }, (_, i) => {
    const main = mainStars.indexOf(i)
    if (main >= 0) return { x: crown[main][0], y: crown[main][1], main: true }
    let x, y
    do {
      x = .044 + .912 * next()
      y = .045 + .91 * next()
    } while ((y > .72 && y < .87 && x > .20 && x < .80) ||
      crown.some(([cx, cy]) => Math.hypot(cx - x, cy - y) < .035))
    return { x, y, radius: .0016 + next() ** 2 * .0054, alpha: .26 + next() * .44, delay: next() * 57 }
  })
})()

function palaceLights(ctx, b, step, age) {
  for (const [order, palace] of boxOrder.entries()) {
    const p = unit((age - order * 30) / 150)
    if (p <= 0) continue
    const x = b.x + palace % 3 * step * 3, y = b.y + Math.floor(palace / 3) * step * 3
    const pulse = Math.sin(p * Math.PI)
    ctx.globalAlpha = pulse * .21 + p * .06
    glass(ctx, x + 2, y + 2, step * 3 - 4, step * 3 - 4, 6, null, '#69aeff', step * .13)
    ctx.globalAlpha = pulse * .9 + p * .24
    glass(ctx, x + 2, y + 2, step * 3 - 4, step * 3 - 4, 6, null, '#bbf7ff', 1.8)
  }
  ctx.globalAlpha = 1
}

export function finale(ctx, g, state, glyph, age) {
  const { board: b, step } = g
  if (age < PALACES_END) {
    palaceLights(ctx, b, step, age)
    return
  }
  const flight = age - PALACES_END
  ctx.fillStyle = gradient(ctx, b.x, b.y, b.x + b.w, b.y + b.w,
    [[0, '#111334'], [.48, '#090f25'], [1, '#22204a']])
  ctx.fillRect(b.x, b.y, b.w, b.w)

  const flash = age >= CROWN_END ? Math.sin(Math.PI * unit((age - CROWN_END) / (TITLE_START - CROWN_END))) : 0
  for (const [i, target] of destinations.entries()) {
    const [sx, sy] = center(g.cells[i])
    const t = easeOut(unit((flight - (target.delay ?? 0)) / (FLIGHT_END - PALACES_END - 57)))
    const x = mix(sx, b.x + b.w * target.x, t)
    const y = mix(sy, b.y + b.w * target.y, t) - Math.sin(Math.PI * t) * step * .55
    if (t < 1) {
      ctx.globalAlpha = 1 - unit((t - .37) / .63)
      glyph.digit(ctx, state.cells[i], state.given[i] ? 'given' : 'entry', x, y, mix(1, .34, t))
    }
    if (target.main) continue
    const radius = target.radius * b.w
    ctx.globalAlpha = unit((t - .24) / .76) * target.alpha
    if (target.radius > .0057) star(ctx, x, y, radius * 1.45, COLORS[state.cells[i]])
    else {
      ctx.fillStyle = COLORS[state.cells[i]]
      ctx.fillRect(x - radius / 2, y - radius / 2, radius, radius)
    }
  }

  let remaining = unit((age - FLIGHT_END) / (CROWN_END - FLIGHT_END)) * perimeter
  for (const { x, y, xx, yy, length } of edges) {
    if (remaining <= 0) break
    const p = unit(remaining / length)
    ctx.beginPath()
    ctx.moveTo(b.x + b.w * x, b.y + b.w * y)
    ctx.lineTo(b.x + b.w * mix(x, xx, p), b.y + b.w * mix(y, yy, p))
    ctx.strokeStyle = '#699aff'
    ctx.globalAlpha = .36 + flash * .36
    ctx.lineWidth = step * (.11 + flash * .09)
    ctx.stroke()
    ctx.strokeStyle = '#c8efff'
    ctx.globalAlpha = .91
    ctx.lineWidth = step * (.038 + flash * .025)
    ctx.stroke()
    remaining -= length
  }

  for (const [i, index] of mainStars.entries()) {
    const t = easeOut(unit(flight / (FLIGHT_END - PALACES_END - 57)))
    const [sx, sy] = center(g.cells[index])
    const [xx, yy] = crown[i]
    const x = mix(sx, b.x + b.w * xx, t)
    const y = mix(sy, b.y + b.w * yy, t) - Math.sin(Math.PI * t) * step * .55
    ctx.globalAlpha = unit((t - .3) / .7) * (.35 + flash * .45)
    star(ctx, x, y, step * (.18 + flash * .17), '#729cff')
    ctx.globalAlpha = unit((t - .3) / .7)
    star(ctx, x, y, step * (i % 2 === 0 ? .13 : .10) * (1 + flash * .5), WHITE)
  }

  if (age >= TITLE_START) {
    ctx.globalAlpha = unit((age - TITLE_START) / 55)
    text(ctx, '星图完成', b.x + b.w / 2, b.y + b.w * .79, { size: step * .95, color: WHITE, weight: 900 })
  }
  ctx.globalAlpha = 1
}
