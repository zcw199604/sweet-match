import { easeOut, mix, unit } from './fx.js'

const FONT = '"PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif'
const PAPER = ['#ff6382', '#ffd55f', '#69cc8e', '#fbffdb', '#77e3dc']

export function suikaTitle(ctx, label, x, y, width, { scale = 1, alpha = 1, turn = 0 } = {}) {
  const size = width / (label.length * .91)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  ctx.scale(scale, scale)
  ctx.globalAlpha *= alpha
  ctx.font = `900 ${size}px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const ink = ctx.createLinearGradient(0, -size * .48, 0, size * .48)
  ink.addColorStop(0, '#ffc3d7')
  ink.addColorStop(.43, '#ff81a5')
  ink.addColorStop(1, '#ee4770')
  ctx.lineWidth = size * .29
  ctx.strokeStyle = '#fff9e5'
  ctx.strokeText(label, 0, 0, width)
  ctx.lineWidth = size * .16
  ctx.strokeStyle = '#154f36'
  ctx.strokeText(label, 0, 0, width)
  ctx.fillStyle = ink
  ctx.fillText(label, 0, 0, width)
  ctx.restore()
}

export function watermelonShow(ctx, show, p, mid) {
  const travel = easeOut(unit(p * 3.7))
  const x = mix(show.x, mid, travel)
  const y = mix(show.y, show.burst ? 273 : 246, travel)
  const fade = 1 - unit((p - .73) / .27)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(p * .47)
  // 光芒局限在缸上半部，避免压灰整个画面。
  ctx.globalAlpha = Math.sin(Math.PI * p) * .56
  const radius = show.burst ? 150 : 130
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
  light.addColorStop(0, '#ffffdf')
  light.addColorStop(.38, '#ffe080bf')
  light.addColorStop(1, '#ffed8600')
  ctx.fillStyle = light
  ctx.beginPath()
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    const r = i % 2 ? radius : radius * .78
    ctx.moveTo(0, 0)
    ctx.lineTo(Math.cos(a - .12) * r, Math.sin(a - .12) * r)
    ctx.lineTo(Math.cos(a + .15) * r, Math.sin(a + .15) * r)
    ctx.closePath()
  }
  ctx.fill()
  ctx.restore()

  ctx.save()
  for (let i = 0; i < 24; i++) {
    const a = i * 2.39996
    const reach = (76 + i % 6 * 7) * easeOut(p)
    const px = x + Math.cos(a) * reach
    const py = y + Math.sin(a) * reach * .8 + 39 * p * p
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(a + p * 5)
    ctx.globalAlpha = fade * unit(p * 8)
    ctx.fillStyle = PAPER[i % PAPER.length]
    ctx.fillRect(-3, -1.6, 6.5, 2.6 + Math.abs(Math.sin(a + p * 7)) * 2)
    ctx.restore()
  }
  ctx.restore()

  suikaTitle(ctx, show.burst ? '双瓜爆发！' : '大西瓜！', x, y, show.burst ? 224 : 198, {
    scale: mix(.48, 1, travel) + .15 * Math.sin(travel * Math.PI),
    alpha: unit(p * 14) * fade, turn: -.105 - .09 * (1 - travel),
  })
}

export function scorePops(ctx, merges, now, world) {
  const placed = []
  for (const e of merges) {
    const p = (now - e.at - 65) / 620
    if (p < 0 || p >= 1) continue
    const x = Math.min(world.right - 29, Math.max(world.left + 29, e.x))
    const y = Math.max(world.line + 29, e.y - 15 - 46 * easeOut(p))
    const label = placed.find((label) => Math.abs(label.x - x) < 42 && Math.abs(label.y - y) < 25)
    // 同一处连锁时合成一笔飘分，白边不会叠成一团。
    if (label) label.gained += e.gained
    else placed.push({ x, y, p, gained: e.gained })
  }
  for (const { x, y, p, gained } of placed) {
    const entry = unit(p / .24)
    const scale = mix(.56, 1, easeOut(entry)) + Math.sin(Math.PI * entry) * .27
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(scale, scale)
    ctx.globalAlpha = unit(p * 16) * (1 - unit((p - .55) / .45))
    ctx.font = `900 23px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    ctx.strokeStyle = '#fffaf0'
    const label = `+${gained}`
    ctx.strokeText(label, 0, 0)
    const ink = ctx.createLinearGradient(0, -11, 0, 11)
    ink.addColorStop(0, '#ed7314')
    ink.addColorStop(1, '#c73554')
    ctx.fillStyle = ink
    ctx.fillText(label, 0, 0)
    ctx.restore()
  }
}
