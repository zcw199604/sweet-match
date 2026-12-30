import { easeOut, mix, unit } from './fx.js'

export const CASCADE = 2500
export const TITLE_HOLD = 800

export function movePose(flight, now) {
  const p = unit((now - flight.at) / flight.duration)
  const q = easeOut(p)
  const t = flight.flip ? Math.cos(Math.PI * p) : 1
  return {
    x: mix(flight.from.x, flight.to.x, q),
    y: mix(flight.from.y, flight.to.y, q) - Math.sin(p * Math.PI) * flight.lift,
    card: flight.flip && t > 0 ? flight.from.card : flight.to.card,
    flip: Math.abs(t),
    alpha: flight.fade ? q : 1,
  }
}

const FADE_AT = 2220

// 首段从收牌区抛出，后面三段以落点为基准逐次减小反弹高度。
function bounce(g, anchor, left, right, f, i, age) {
  const direction = f < 2 ? -1 : 1
  const t = (age - f * 137 - i * 81) / 1000
  const fall = .73 + (i % 3) * .037
  const rebounds = [.32, .24, .16]
  const duration = fall + .72
  if (t < 0 || t > duration) return null
  const x0 = anchor.x + g.cw / 2
  const y0 = anchor.y + g.ch / 2
  const edge = direction < 0 ? left : right
  const reach = (edge - x0) * (.72 + ((i * 5 + f) % 4) * .086)
  const floor = g.h - Math.hypot(g.cw, g.ch) / 2 - 10 - (i % 3) * g.ch * .12
  let y
  if (t < fall) {
    const p = t / fall
    y = mix(y0, floor, p * p) - g.h * .30 * p * (1 - p)
  } else {
    let rest = t - fall
    let j = 0
    while (j < 2 && rest > rebounds[j]) rest -= rebounds[j++]
    const p = unit(rest / rebounds[j])
    y = floor - g.h * [.16, .075, .034][j] * 4 * p * (1 - p)
  }
  const progress = t / duration
  return { x: x0 + reach * progress, y, angle: direction * (t * (2.2 + i * .25)) }
}

export function cascadePainter() {
  const trail = document.createElement('canvas')
  const ink = trail.getContext('2d')
  const previous = new Array(20)
  let geometry, stamp = -Infinity
  let bounds
  const resetMarks = () => { stamp = -Infinity; previous.fill(null); bounds = null }
  return {
    reset() { geometry = null; resetMarks(); trail.width = trail.height = 0 },
    paint(ctx, g, view, foundations, cardArt, age, low) {
      const span = Math.min(g.w, g.board.w + g.cw * 5)
      const left = (g.w - span) / 2
      const density = view.pixelRatio
      const next = [left, span, g.h, density].join(':')
      if (geometry !== next) {
        geometry = next
        trail.width = Math.ceil(span * density)
        trail.height = Math.ceil(g.h * density)
        const sx = trail.width / span
        ink.setTransform(sx, 0, 0, trail.height / g.h, -left * sx, 0)
        resetMarks()
      }
      const fade = 1 - unit((age - FADE_AT) / (CASCADE - FADE_AT))
      const keep = age < FADE_AT && age - stamp >= (low ? 67 : 34)
      if (keep) stamp = age
      const count = low ? 3 : 5
      const spacing = g.cw * (low ? .6 : .4)
      const inset = Math.hypot(g.cw, g.ch) / 2 + 4
      const radius = inset - 2
      const active = []
      function draw(target, card, { x, y, angle }) {
        target.save()
        target.translate(x, y)
        target.rotate(angle)
        cardArt.draw(target, card, -g.cw / 2, -g.ch / 2, g.cw, g.ch)
        target.restore()
      }
      for (let f = 0; f < 4; f++) {
        const anchor = g.found[f], pile = foundations[f]
        for (let i = 0; i < count; i++) {
          const pose = bounce(g, anchor, left + inset, left + span - inset, f, i, age)
          if (!pose) continue
          const card = pile[12 - i]
          const key = f * 5 + i, p = previous[key]
          if (keep && (!p || (p.x - pose.x) ** 2 + (p.y - pose.y) ** 2 >= spacing ** 2)) {
            draw(ink, card, pose)
            previous[key] = pose
            const { x, y } = pose
            if (!bounds) bounds = [x - radius, y - radius, x + radius, y + radius]
            else {
              bounds[0] = Math.min(bounds[0], x - radius)
              bounds[1] = Math.min(bounds[1], y - radius)
              bounds[2] = Math.max(bounds[2], x + radius)
              bounds[3] = Math.max(bounds[3], y + radius)
            }
          }
          active.push([card, pose])
        }
      }
      ctx.save()
      ctx.globalAlpha = fade
      if (bounds) {
        const sx = trail.width / span, sy = trail.height / g.h
        const x = Math.max(0, Math.floor((bounds[0] - left) * sx))
        const y = Math.max(0, Math.floor(bounds[1] * sy))
        const w = Math.min(trail.width, Math.ceil((bounds[2] - left) * sx)) - x
        const h = Math.min(trail.height, Math.ceil(bounds[3] * sy)) - y
        ctx.drawImage(trail, x, y, w, h, left + x / sx, y / sy, w / sx, h / sy)
      }
      for (const [card, pose] of active) draw(ctx, card, pose)
      for (let f = 0; f < 4; f++) {
        if (age >= f * 137 + (count - 1) * 81) continue
        const anchor = g.found[f], index = Math.min(12, 11 - Math.floor((age - f * 137) / 81))
        cardArt.draw(ctx, foundations[f][index], anchor.x, anchor.y, g.cw, g.ch)
      }
      ctx.restore()
    },
  }
}
