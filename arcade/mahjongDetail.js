import { roundRect } from './kit.js'

const bambooRows = [
  [], [[.5,.28],[.5,.72]], [[.25,.72],[.5,.27],[.75,.72]],
  [[.225,.26],[.775,.26],[.225,.74],[.775,.74]],
  [[.24,.23],[.76,.23],[.5,.5],[.24,.77],[.76,.77]],
  [[.29,.19],[.71,.19],[.29,.5],[.71,.5],[.29,.81],[.71,.81]],
  [[.5,.14],[.24,.44],[.5,.44],[.76,.44],[.24,.78],[.5,.78],[.76,.78]],
  [[.15,.33],[.38,.15],[.62,.33],[.85,.15],[.15,.67],[.38,.85],[.62,.67],[.85,.85]],
  [[.19,.19],[.5,.19],[.81,.19],[.19,.5],[.5,.5],[.81,.5],[.19,.81],[.5,.81],[.81,.81]],
]

function shade(ctx, x, y, xx, yy, stops) {
  const g = ctx.createLinearGradient(x, y, xx, yy)
  stops.forEach(([n, color]) => g.addColorStop(n, color))
  return g
}

function dot(ctx, r, color) {
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}

export function rosette(ctx, x, y, r, color, elaborate, fine) {
  ctx.save()
  ctx.translate(x, y + r * .055)
  dot(ctx, r * 1.04, '#fffbed')
  ctx.translate(0, -r * .055)
  dot(ctx, r, shade(ctx, -r, -r, r, r, [[0,'#764b2b'],[.4,'#d3ad6a'],[.79,'#ad803e'],[1,'#f6dfa0']]))
  dot(ctx, r * .86, '#4a4135')
  dot(ctx, r * .78, color)
  const petals = elaborate ? (fine ? 16 : 12) : (fine ? 8 : 6)
  for (let i = 0; i < petals; i++) {
    ctx.save()
    ctx.rotate(i * 2 * Math.PI / petals)
    ctx.beginPath()
    ctx.moveTo(0, -r * .18)
    ctx.quadraticCurveTo(r * .2, -r * .52, 0, -r * .72)
    ctx.quadraticCurveTo(-r * .2, -r * .52, 0, -r * .18)
    ctx.fillStyle = i % 2 ? '#efcf88' : '#fff0c6'
    ctx.fill()
    ctx.restore()
  }
  dot(ctx, r * .28, '#9c6c38')
  dot(ctx, r * .21, '#ffe6a7')
  dot(ctx, r * .106, color)
  if (elaborate && fine) {
    for (let i = 0; i < 24; i++) {
      ctx.rotate(Math.PI / 12)
      ctx.fillStyle = '#fff6d9'
      ctx.fillRect(-r * .02, -r * .965, r * .04, r * .064)
    }
  }
  ctx.restore()
}

export function bambooFace(ctx, n, x, y, w, h, bird, fine) {
  if (!n && bird) {
    const size = Math.min(w * 1.05, h)
    ctx.drawImage(bird.image, 0, 0, bird.cell, bird.cell, x + (w - size) / 2, y + (h - size) / 2, size, size)
    return
  }
  if (!n) {
    ctx.save()
    ctx.translate(x + w / 2, y + h / 2)
    const s = w * .25
    ctx.scale(s, s)
    ctx.fillStyle = '#23694f'
    ctx.beginPath()
    ctx.moveTo(-.2, -.48)
    ctx.bezierCurveTo(-1.5, -.76, -1.68, .66, -.9, 1.2)
    ctx.bezierCurveTo(-.24, 1.28, .55, .39, .35, -.54)
    ctx.bezierCurveTo(.84, -.72, .85, -1.42, .34, -1.5)
    ctx.bezierCurveTo(-.21, -1.6, .12, -1, -.2, -.48)
    ctx.fill()
    for (let i = 0; i < 5; i++) {
      ctx.beginPath()
      ctx.moveTo(-.29, .33)
      ctx.quadraticCurveTo(-1.14 + i * .43, 1.23, -.84 + i * .42, 2)
      ctx.lineWidth = .14
      ctx.strokeStyle = i % 2 ? '#a73531' : '#28694f'
      ctx.stroke()
    }
    ctx.translate(.48, -1.2)
    dot(ctx, .105, '#fff2af')
    dot(ctx, .057, '#222e23')
    ctx.restore()
    return
  }
  const mw = w * (n < 6 ? .12 : .085)
  const mh = h * (n === 3 ? .203 : n < 6 ? .183 : .135)
  for (const [index, [sx, sy]] of bambooRows[n].entries()) {
    const red = (n === 6 || n === 4) && (n === 6 ? index === 0 : index === 2)
    ctx.save()
    ctx.translate(x + sx * w, y + sy * h)
    if (n === 7) ctx.rotate((index % 4 < 2 ? -1 : 1) * (index < 4 ? .23 : -.23))
    const palette = red ? ['#652027','#e4745d','#a73832','#641f25'] : ['#163e35','#8db781','#388061','#173d32']
    ctx.fillStyle = shade(ctx,-mw,0,mw,0,[[0,palette[0]],[.3,palette[1]],[.58,palette[2]],[1,palette[3]]])
    ctx.beginPath()
    ctx.moveTo(-mw * .8, -mh)
    ctx.bezierCurveTo(-mw * 1.17, -mh * .83, -mw * .54, -mh * .44, -mw * .64, 0)
    ctx.bezierCurveTo(-mw * .54, mh * .49, -mw * 1.17, mh * .84, -mw * .79, mh)
    ctx.quadraticCurveTo(0, mh * 1.13, mw * .8, mh)
    ctx.bezierCurveTo(mw * 1.17, mh * .82, mw * .54, mh * .45, mw * .64, 0)
    ctx.bezierCurveTo(mw * .54, -mh * .44, mw * 1.17, -mh * .83, mw * .8, -mh)
    ctx.quadraticCurveTo(0, -mh * .87, -mw * .8, -mh)
    ctx.fill()
    roundRect(ctx, -mw * .84, -mh * .1, mw * 1.68, mh * .22, mh * .12)
    ctx.fillStyle = palette[0]
    ctx.fill()
    if (fine) {
      ctx.fillStyle = '#fff4c768'
      ctx.fillRect(-mw * .54, -mh * .093, mw * .9, mh * .065)
    }
    ctx.restore()
  }
}

export function grain(ctx, w, h, top, rim, jade) {
  ctx.save()
  roundRect(ctx, rim, top + rim, w - 2 * rim, h - 2 * rim, rim * 1.5)
  ctx.clip()
  for (let i = 0; i < (jade ? 32 : 47); i++) {
    const x = ((i * 57.37) % 100) / 100 * w
    const y = top + ((i * 79.71) % 100) / 100 * h
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + w * .11, y + h * .09, x + w * (.14 + i % 6 * .018), y + h * .024)
    ctx.lineWidth = i % 3 ? .34 : .69
    ctx.strokeStyle = jade ? (i % 2 ? '#d1ffd825' : '#05423230') : (i % 2 ? '#9d744614' : '#ffffff3a')
    ctx.stroke()
  }
  ctx.restore()
}

export function fret(ctx, x, y, w, h, line) {
  ctx.save()
  ctx.translate(x, y)
  for (const [px, py, sx, sy] of [[0,0,1,1],[w,0,-1,1],[0,h,1,-1],[w,h,-1,-1]]) {
    ctx.save()
    ctx.translate(px, py)
    ctx.scale(sx, sy)
    const d = Math.min(w, h) * .15
    ctx.beginPath()
    for (const [i, [ix, iy]] of [[0,4],[0,0],[4,0],[4,3],[1,3],[1,1],[3,1],[3,2],[2,2]].entries()) {
      if (i) ctx.lineTo(ix * d / 4, iy * d / 4)
      else ctx.moveTo(ix * d / 4, iy * d / 4)
    }
    ctx.strokeStyle = line
    ctx.lineWidth = Math.max(.45, d * .10)
    ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
}
