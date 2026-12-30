import { roundRect, snapLine, text } from './kit.js'
import { gradient } from './mahjongArt.js'

const serif = '"Kaiti SC", KaiTi, "Songti SC", "STSong", serif'
const gold = [[0, '#fff1c0'], [.52, '#e9c476'], [1, '#b88237']]
const PANEL = 144
const left = (width) => Math.max(68, (width - 660) / 4)

export function wideSwitch(width) {
  const x = width - left(width) - PANEL + 12
  return { classic: { x, y: 369, w: 60, h: 35 }, move: { x: x + 60, y: 369, w: 60, h: 35 } }
}

function enamel(ctx, x, y, w, h, radius, fill, line, hairline = 1) {
  roundRect(ctx, x, y, w, h, radius)
  ctx.fillStyle = fill
  ctx.fill()
  if (!line) return
  ctx.lineWidth = hairline
  ctx.strokeStyle = line
  ctx.stroke()
}

function cabinet(ctx, x, y, h, ratio) {
  const hair = 1 / ratio
  // 用浅到深的投影边替代大范围画布模糊。
  for (const [spread, color] of [[11, '#020d0812'], [7, '#020d0824'], [3, '#020d0842']]) {
    enamel(ctx, x - spread, y + 5 - spread, PANEL + spread * 2, h + spread * 2, 14 + spread, color)
  }
  enamel(ctx, x, y, PANEL, h, 14, '#0e241b', '#b48548', hair)
  const lacquer = gradient(ctx, x, y, x + PANEL, y + h, [[0, '#324638'], [.28, '#1b372a'], [.64, '#10271f'], [1, '#233a2c']])
  enamel(ctx, x + 3, y + 3, PANEL - 6, h - 6, 12, lacquer, '#d7a35285', hair)
  roundRect(ctx, x + 8, y + 8, PANEL - 16, h - 16, 7)
  ctx.lineWidth = hair
  ctx.strokeStyle = '#ddb77865'
  ctx.stroke()
  for (const dy of [16, h - 16]) {
    text(ctx, '◆', x + PANEL / 2, y + dy, { size: 9, color: '#c9a15c' })
    const line = snapLine(y + dy, ratio)
    ctx.fillStyle = '#c9a15c70'
    ctx.fillRect(x + 19, line, 38, hair)
    ctx.fillRect(x + PANEL - 57, line, 38, hair)
  }
}

export function landscapePanels(ctx, w, state, toward, ratio) {
  const a = left(w), b = w - a - PANEL
  const lx = a + PANEL / 2, rx = b + PANEL / 2
  cabinet(ctx, a, 198, 228, ratio)
  cabinet(ctx, b, 173, 304, ratio)
  enamel(ctx, a + 15, 229, PANEL - 30, 42, 8, gradient(ctx, 0, 229, 0, 271, gold), '#ffedb4', 1 / ratio)
  text(ctx, `第 ${state.level} 关`, lx, 250, { size: 20, font: serif, color: '#291a0e', weight: 900 })
  text(ctx, '本 局 得 分', lx, 298, { size: 12, color: '#e7c489' })
  enamel(ctx, b + 12, 369, 120, 35, 8, '#0b241a', '#b693596e', 1 / ratio)
  for (const [mode, { x, y, w: sw, h }] of Object.entries(wideSwitch(w))) {
    const active = mode === state.mode
    if (active) enamel(ctx, x + 2, y + 2, sw - 4, h - 4, 6, gradient(ctx, 0, y, 0, y + h, gold), '#ffefb9', 1 / ratio)
    text(ctx, mode === 'move' ? '移动' : '经典', x + sw / 2, y + h / 2, { size: 15, color: active ? '#2d200f' : '#fff0d0' })
  }
  text(ctx, toward, rx, 429, { size: 13, color: '#f6dca7' })
}

export function clearLandscapeHud(ctx, width) {
  const a = left(width), b = width - a - PANEL
  ctx.clearRect(a + 7, 308, PANEL - 14, 93)
  ctx.clearRect(b + 7, 211, PANEL - 14, 139)
}

export function landscapeHud(ctx, w, state, now, calm, score, combo, captionFade, notice) {
  const a = left(w), b = w - a - PANEL
  const lx = a + PANEL / 2, rx = b + PANEL / 2
  text(ctx, score.toLocaleString('zh-CN'), lx, 333, { size: 33, color: '#ffe0a0', weight: 800 })
  text(ctx, `待消 ${state.pairs - state.cleared} 对`, lx, 382, { size: 15, color: '#fff0d0' })

  const cy = 260, radius = 39
  const urgent = state.left < 15
  function arc(end, color, size) {
    ctx.beginPath()
    ctx.arc(rx, cy, radius, -Math.PI / 2, end)
    ctx.lineWidth = size
    ctx.lineCap = 'round'
    ctx.strokeStyle = color
    ctx.stroke()
  }
  arc(Math.PI * 1.5, '#10271f', 9)
  ctx.save()
  if (urgent && !calm) ctx.globalAlpha = .82 + .18 * Math.sin(now / 255)
  const end = Math.PI * (2 * state.left / state.time - .5)
  if (state.left > 0) {
    arc(end, urgent ? '#7e2825' : '#95703c', 8)
    arc(end, gradient(ctx, 0, cy - radius, 0, cy + radius, urgent
      ? [[0, '#ffae8a'], [.48, '#f47d68'], [1, '#b73a34']] : gold), 5)
  }
  ctx.restore()
  text(ctx, Math.ceil(state.left), rx, cy - 3, { size: 26, color: urgent ? '#ff9e8e' : '#fff0c6' })
  text(ctx, '秒', rx, cy + 21, { size: 11, color: '#e4c18b' })

  if (notice) {
    for (const [i, line] of notice.entries()) {
      text(ctx, line, rx, 320 + i * 16, { size: 12, color: '#ffdf95' })
    }
    return
  }
  ctx.save()
  ctx.globalAlpha = combo ? captionFade : 1
  const size = combo ? 17 + Math.min(5, combo) * 1.6 : 13
  if (combo >= 5) {
    const halo = ctx.createRadialGradient(rx, 325, 0, rx, 325, 49)
    halo.addColorStop(0, '#ffbd534d')
    halo.addColorStop(1, '#ffbd5300')
    ctx.fillStyle = halo
    ctx.fillRect(b + 13, 304, PANEL - 26, 43)
  }
  text(ctx, combo ? `连击 ×${combo}` : '限 时 清 台', rx, 327, { size, font: serif, color: '#ffdf95', weight: 900 })
  ctx.restore()
}
