import { roundRect, text } from './kit.js'
import { drawCover } from './assets.js'
import { easeOut, mix, spring, unit } from './fx.js'

export const INK = '#36521c'
const TAU = Math.PI * 2
const FONT = '"Yuanti SC", "Hiragino Maru Gothic ProN", "Microsoft YaHei", system-ui, sans-serif'

function fade(ctx, x, y, dx, dy, ...colors) {
  const g = ctx.createLinearGradient(x, y, dx, dy)
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c))
  return g
}

export function box(ctx, x, y, w, h, r, fill, stroke, line = 1) {
  roundRect(ctx, x, y, w, h, r)
  ctx.fillStyle = fill; ctx.fill()
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke() }
}

function oval(ctx, x, y, rx, ry, fill, rotation = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rotation, 0, TAU)
  ctx.fillStyle = fill; ctx.fill()
}

function leaf(ctx, x, y, s, angle, fill, vein) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle)
  ctx.beginPath()
  ctx.moveTo(-s * .5, 0)
  ctx.quadraticCurveTo(-s * .1, -s * .5, s * .5, -.04 * s)
  ctx.quadraticCurveTo(s * .03, s * .48, -s * .5, 0)
  ctx.fillStyle = fill; ctx.fill()
  if (vein) {
    ctx.beginPath(); ctx.moveTo(-s * .4, 0); ctx.quadraticCurveTo(0, s * .07, s * .36, -s * .02)
    ctx.strokeStyle = vein; ctx.lineWidth = Math.max(.45, s * .027); ctx.stroke()
  }
  ctx.restore()
}

function flower(ctx, x, y, s) {
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5
    oval(ctx, x + Math.cos(a) * s * .31, y + Math.sin(a) * s * .26, s * .26, s * .15, '#fffade', a)
  }
  oval(ctx, x, y, s * .18, s * .16, '#e7a336')
}

export function star(ctx, x, y, r, color, stroke, angle = -Math.PI / 2) {
  if (r < .1) return
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = angle + i * Math.PI / 5, q = r * (i % 2 ? .44 : 1)
    const px = x + Math.cos(a) * q, py = y + Math.sin(a) * q
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill()
  if (stroke) { ctx.lineWidth = Math.max(.75, r * .13); ctx.lineJoin = 'round'; ctx.strokeStyle = stroke; ctx.stroke() }
}

function grove(ctx, w, h) {
  ctx.fillStyle = fade(ctx, 0, 0, 0, h, '#e2efaa', '#bbd77a', '#a9c86c', '#6f9c45')
  ctx.fillRect(0, 0, w, h)
  const glow = ctx.createRadialGradient(w * .44, h * .09, 10, w * .44, h * .09, h * .72)
  glow.addColorStop(0, '#fffee8b5'); glow.addColorStop(1, '#fffbe300')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 48; i++) {
    const y = h * (.33 + (i * .733 % 1) * .66)
    oval(ctx, (i * .6129 % 1) * w, y, 5 + (i % 8) * 7, 1.2 + (i % 5), i % 2 ? '#edeb963d' : '#6e9f5130', -.04)
  }
  for (const side of [-1, 1]) {
    ctx.save()
    if (side > 0) { ctx.translate(w, 0); ctx.scale(-1, 1) }
    for (let i = 0; i < 6; i++) {
      const x = (i * 53 % 104), y = h * (.41 + (i * 7 % 11) / 29), thick = 8 + (i % 4) * 6
      ctx.beginPath(); ctx.moveTo(x - 12, 0); ctx.quadraticCurveTo(x + 8, y * .68, x - 8, y)
      ctx.lineTo(x + thick, y + 5); ctx.quadraticCurveTo(x + thick * .4, y * .49, x + thick + 14, 0)
      ctx.fillStyle = fade(ctx, x - 10, 0, x + thick + 18, 0, '#65754a', '#939250', '#526b3d')
      ctx.globalAlpha = i ? .21 : .74; ctx.fill(); ctx.globalAlpha = 1
      if (!i) for (let j = 0; j < 4; j++) {
        ctx.beginPath(); ctx.moveTo(j * 5, 0); ctx.bezierCurveTo(j * 2 + 17, 80, j * 3 + 1, y * .76, j * 2 - 4, y - j * 12)
        ctx.strokeStyle = j % 2 ? '#c4b57167' : '#50664591'; ctx.lineWidth = 1.4; ctx.stroke()
      }
    }
    for (let i = 0; i < 92; i++) {
      const xx = i * 51.73 % Math.min(w * .27, 250), yy = i * 79.33 % (h * .26)
      const fill = ['#90b552', '#b0cb61', '#759f41', '#557c38', '#bcd570'][i % 5]
      leaf(ctx, xx, i < 55 ? yy * (1 - xx / (w * .46)) - 16 : h - yy + 8, 10 + i % 9 * 5, i * 1.76, fill, '#e7eb9e6b')
    }
    for (let i = 0; i < 10; i++) flower(ctx, 5 + (i * 39 % Math.min(140, w * .2)), h - (i * 17 % 100) - 5, 5 + i % 4 * 2)
    ctx.restore()
  }
}

export function scene(ctx, view, image) {
  const { width: w, height: h } = view
  if (image?.naturalWidth && image.naturalHeight) {
    ctx.imageSmoothingQuality = 'high'
    drawCover(ctx, image, w, h)
  } else grove(ctx, w, h)
}

export function mat(ctx, g, ratio) {
  const { x, y, w, h } = g.board
  const r = g.wide ? 22 : 14
  box(ctx, x - 2, y + 4, w + 4, h, r, '#4d632d61')
  ctx.save()
  roundRect(ctx, x, y, w, h, r); ctx.clip()
  ctx.fillStyle = '#f8e9c9'; ctx.fillRect(x, y, w, h)
  const s = g.wide ? 22 : 14
  ctx.fillStyle = '#c7765a2a'
  for (let i = x; i < x + w; i += s * 2) ctx.fillRect(i, y, s, h)
  for (let j = y; j < y + h; j += s * 2) ctx.fillRect(x, j, w, s)
  if (ratio * s > 17) {
    ctx.fillStyle = '#806e5440'
    for (let i = x + 2; i < x + w; i += s) ctx.fillRect(i, y, .55, h)
    ctx.fillStyle = '#ffffe385'
    for (let j = y + 2; j < y + h; j += s) ctx.fillRect(x, j, w, .65)
  }
  ctx.fillStyle = fade(ctx, x, y, x + w, y + h, '#fffce58a', '#fff6db1a', '#76472c25')
  ctx.fillRect(x, y, w, h)
  ctx.restore()
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, r - 4)
  ctx.setLineDash([2.8, 3]); ctx.strokeStyle = '#a96453a0'; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([])
}

const COLORS = [
  ['#ffe5aa', '#e97b70', '#82432f'], ['#f6bf65', '#995133', '#66321a'],
  ['#fff6df', '#ff9063', '#9b4e37'], ['#e1f18e', '#8bb64f', '#46662e'],
  ['#ffb4ce', '#e57b9c', '#99446a'], ['#f8d389', '#d69448', '#83502c'],
  ['#fffbed', '#f9bb46', '#9a672b'], ['#ffef86', '#eeb843', '#908138'],
  ['#ffe28c', '#e6963e', '#834a28'], ['#b799e6', '#7c539c', '#503164'],
  ['#fff392', '#facd4e', '#a77930'], ['#ff9d87', '#d75261', '#91364c'],
  ['#fffdf0', '#dcd9b8', '#586548'], ['#b3b6f1', '#686bc0', '#434988'],
  ['#ffd27e', '#ed8b42', '#984f26'], ['#deea9b', '#93ab50', '#5c6f34'],
]

// 同一组配色和食物轮廓用于解码前后，保持牌面容易辨认。
function food(ctx, type, fine) {
  const [light, base, edge] = COLORS[type]
  const fill = fade(ctx, 0, -34, 0, 32, light, base)
  const outline = () => { ctx.strokeStyle = edge; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke() }
  const curve = (...coords) => ctx.bezierCurveTo(...coords)
  oval(ctx, 0, 30, 31, 6.5, '#573a2660')
  if ([1, 5].includes(type)) {
    oval(ctx, 0, 3, 30, 28, fill); outline()
    if (type === 1) { oval(ctx, 0, 1, 21, 19, '#925034'); oval(ctx, 0, 1, 9, 8, '#fff0d5'); outline() }
    for (let i = 0; i < (fine ? 13 : 7); i++) {
      const a = i * 2.399, r = type === 1 ? 14 + i % 4 : 10 + i % 5 * 2.6
      oval(ctx, Math.cos(a) * r, Math.sin(a) * r + 2, type === 1 ? 2.4 : 3.6, 2.2,
        type === 1 ? ['#ffb8b1', '#fff598', '#afe69e'][i % 3] : '#825238', a)
    }
  } else if ([3, 7, 9, 14].includes(type)) {
    ctx.save(); ctx.rotate(type === 3 ? .2 : -.36)
    ctx.beginPath(); ctx.moveTo(0, -31)
    curve(-16, -36, -19, -8, -25, 6); curve(-43, 45, 42, 45, 25, 6)
    curve(20, -8, 14, -34, 0, -31); ctx.closePath()
    ctx.fillStyle = fill; ctx.fill(); outline()
    if (type === 3) {
      oval(ctx, 0, 11, 15, 16, '#d5e784')
      oval(ctx, 0, 13, 10.5, 12, fade(ctx, -4, 4, 9, 24, '#d09a56', '#885331'))
    } else if (type === 7) {
      for (let j = 0; j < 6; j++) for (let i = -1; i <= 1; i++) oval(ctx, i * (6 + j), j * 8 - 19, 4.5, 3.4, '#fff091', .06)
      leaf(ctx, -14, 13, 38, -1, '#8da64e', '#d9eb85'); leaf(ctx, 15, 17, 33, -2, '#799642')
    } else {
      leaf(ctx, -1, -29, 26, -.3, '#7e9f42', '#c6db77')
      leaf(ctx, -5, -29, 20, -1.4, '#769743')
      if (type === 14) for (let i = 0; i < 3; i++) oval(ctx, i % 2 * 16 - 8, i * 11 - 7, 6, 1.3, '#b25f33')
    }
    ctx.restore()
  } else if ([6, 11, 13].includes(type)) {
    if (type === 11) {
      ctx.beginPath(); ctx.moveTo(-16, 4); ctx.quadraticCurveTo(-12, -16, 3, -27); ctx.quadraticCurveTo(23, -9, 17, 13)
      ctx.strokeStyle = '#537039'; ctx.lineWidth = 3; ctx.stroke()
      leaf(ctx, 13, -23, 27, .27, '#94b449', '#dce98e')
    }
    const berries = type === 6 ? [[0, 1, 23, 30]] : type === 11 ? [[-15, 12, 15, 16], [16, 15, 15, 16]]
      : [[-15, 10, 16, 18], [9, -12, 17, 17], [16, 14, 17, 16]]
    for (const [x, y, rx, ry] of berries) {
      oval(ctx, x, y, rx, ry, fill, .08); outline()
      oval(ctx, x - rx * .28, y - ry * .32, rx * .28, ry * .18, '#fffbe891', -.48)
    }
    if (type === 6) oval(ctx, 1, 9, 12.5, 13, '#ffc449')
    if (type === 13) star(ctx, 14, -20, 7, '#555585', '#555585')
  } else if ([4, 10, 12].includes(type)) {
    ctx.beginPath()
    if (type === 4) { ctx.moveTo(-19, 0); ctx.lineTo(2, 35); ctx.lineTo(21, 0); ctx.closePath(); ctx.fillStyle = '#df9a55' }
    else { ctx.moveTo(-31, 19); ctx.quadraticCurveTo(-28, 6, -7, -20); ctx.quadraticCurveTo(1, -34, 10, -22)
      ctx.quadraticCurveTo(27, 2, 31, 17); ctx.quadraticCurveTo(32, 30, 11, 31); ctx.lineTo(-15, 31); ctx.quadraticCurveTo(-34, 29, -31, 19); ctx.fillStyle = fill }
    ctx.fill(); outline()
    if (type === 4) { oval(ctx, 0, -10, 26, 22, fill); outline(); oval(ctx, -9, -19, 10, 4, '#fff2f291', -.47) }
    if (type === 12) box(ctx, -11, 9, 22, 21, 4, '#54734f', '#40583d', 2)
    if (type === 10) for (const [x, y, r] of [[-15, 16, 6], [7, -5, 5], [18, 15, 5], [1, 22, 3.5]]) oval(ctx, x, y, r, r * .68, '#e2af50')
  } else {
    box(ctx, -31, -12, 62, 40, type === 0 ? 7 : 13, fill, edge, 2.8)
    box(ctx, -30, 4, 60, type === 8 ? 9 : 6, 3, type === 8 ? '#7b9b41' : '#fffce6')
    if (type === 2) {
      box(ctx, -10, -9, 20, 36, 3, '#4b6951')
      oval(ctx, 0, -8, 30, 12, '#f58a59')
      for (let i = -2; i <= 2; i++) oval(ctx, i * 10, -9, 2, 7.7, '#ffe0ba', -.48)
    } else if (type === 8) {
      oval(ctx, 0, -11, 31, 15, '#f4bc65'); outline()
      for (let i = 0; i < 7; i++) oval(ctx, (i * 13 % 40) - 19, -13 - (i * 7 % 8), 2.2, 1.1, '#fff3b6', -.43)
    } else if (type === 0) {
      oval(ctx, 0, -14, 30, 11, '#fff3dc')
      oval(ctx, 1, -23, 12, 8.5, '#d95351', -.4)
      leaf(ctx, -3, -30, 12, -.3, '#8ca744')
      for (let i = 0; i < 5; i++) oval(ctx, i * 4 - 7, -25 + i % 3 * 3, .9, 1.4, '#ffdd94')
    } else {
      oval(ctx, 0, -13, 30, 9, '#b9cb67'); leaf(ctx, 2, -17, 37, -.39, '#71963d', '#d3e498')
    }
  }
  if (fine) oval(ctx, -10, -10, 12, 2, '#fff9da65', -.49)
}

export function tilePainter(size, ratio, atlases) {
  const px = Math.max(1, Math.ceil(size * ratio * 1.32))
  const cells = new Map()
  const fine = size * ratio >= 75
  function create(type, tone) {
    const image = document.createElement('canvas')
    image.width = image.height = px
    const ctx = image.getContext('2d')
    ctx.scale(px / 100, px / 100)
    const dim = tone === 'covered', back = tone === 'back'
    for (const [spread, color] of [[0, '#51462812'], [1.7, '#5146281f'], [3.1, '#51462829']]) {
      box(ctx, 4 + spread, 14 + spread * .57, 92 - spread * 2, 83 - spread, 16, color)
    }
    box(ctx, 5, 10, 90, 83, 15, fade(ctx, 8, 0, 90, 96, '#f9d392', '#b87e49', '#e6b779'), '#98724c', 1.4)
    const glaze = back ? ['#d2df9c', '#a7c575', '#829e57']
      : dim ? ['#f0e1c7', '#e7d4b5', '#c7ac85'] : ['#fffef0', '#fff3d9', '#ead5ab']
    box(ctx, 5, 4, 90, 81, 15, fade(ctx, 12, 4, 86, 85, ...glaze), back ? '#668246' : '#bc9364', 1.4)
    box(ctx, 8.6, 7.5, 82.8, 72.4, 12, '#fffbe628', '#fffcebd5', 1.25)
    if (fine) {
      roundRect(ctx, 11.3, 10.5, 77.4, 66, 11)
      ctx.strokeStyle = '#f0d7a8'; ctx.lineWidth = .8; ctx.stroke()
      oval(ctx, 22, 12, 9, 1.5, '#fffdf4d2', -.18)
    }
    if (back) {
      leaf(ctx, 42, 42, 29, .62, '#739653', '#dfedb1')
      leaf(ctx, 58, 40, 27, -.59, '#8aa95a', '#ddefa7')
    } else {
      ctx.save()
      if (dim) ctx.filter = 'saturate(70%)'
      const atlas = atlases[Math.floor(type / 4)]
      const i = type % 4
      const width = Math.min(77, 320 * 100 / px)
      if (atlas) {
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(atlas, i % 2 * 320, Math.floor(i / 2) * 320, 320, 320, 50 - width / 2, 44 - width / 2, width, width)
      } else {
        ctx.translate(50, 42)
        food(ctx, type, fine)
      }
      ctx.restore()
    }
    if (dim || back) box(ctx, 5, 4, 90, 81, 15, dim ? '#90663928' : '#44633c26')
    return image
  }
  return {
    draw(ctx, type, rect, tone = 'free') {
      const key = tone === 'back' ? 'back' : type + '/' + tone
      let image = cells.get(key)
      if (!image) { image = create(type, tone); cells.set(key, image) }
      ctx.drawImage(image, rect.x, rect.y, rect.w, rect.h)
    },
    destroy() { for (const image of cells.values()) image.width = image.height = 0 },
    get pixels() { return px },
  }
}

function wicker(ctx, x, y, w, h, radius, dark = false) {
  const warm = dark ? ['#f5ac78', '#bb6848', '#894438'] : ['#f3ce87', '#c48a45', '#9e6437']
  box(ctx, x, y + 4, w, h, radius, '#593e2d5c')
  box(ctx, x, y, w, h, radius, fade(ctx, x, y, x, y + h, ...warm), '#825539', 1.25)
  ctx.save()
  roundRect(ctx, x + 2, y + 2, w - 4, h - 4, radius - 2); ctx.clip()
  const s = h < 60 ? 4.6 : 6.2
  for (let j = y + 2; j < y + h; j += s) {
    const row = Math.round((j - y - 2) / s)
    const thread = fade(ctx, 0, j, 0, j + s, '#f7d68e84', '#70422766')
    for (let i = x - s * (row % 2); i < x + w; i += s * 2) {
      box(ctx, i, j, s * 1.92, s * .9, s * .45, thread)
      ctx.fillStyle = '#fff1b94a'; ctx.fillRect(i + 1.5, j + 1, s, .7)
    }
  }
  ctx.restore()
  roundRect(ctx, x + 3, y + 3, w - 6, h - 6, radius - 2)
  ctx.strokeStyle = '#fff0b599'; ctx.lineWidth = 1.25; ctx.stroke()
}

export function trayArt(ctx, g, urgent) {
  const { x, y, w, h } = g.tray
  wicker(ctx, x, y, w, h, 14, urgent)
  for (let i = 0; i < 7; i++) {
    const t = g.slotAt(i)
    box(ctx, t.x + 1, t.y + 2, t.w - 2, t.h - 1, 8, urgent ? '#662c345e' : '#67412178', '#ffebae7a', .9)
    oval(ctx, t.x + t.w / 2, t.y + t.h * .54, 2.7, 2, '#ffe2aa86')
  }
}

function panel(ctx, p) {
  const { x, y, w, h } = p
  box(ctx, x - 1, y + 3, w + 2, h + 1, 14, '#4e5d2e53')
  box(ctx, x, y, w, h, 13, fade(ctx, x, y, x + w, y + h, '#fffbee', '#f9f0cd', '#e9dca8'), '#8d9558')
  roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 10)
  ctx.strokeStyle = '#fffaf0'; ctx.lineWidth = 1; ctx.stroke()
}

export function labelArt(ctx, label, x, y, size) {
  ctx.save()
  ctx.font = `900 ${size}px ${FONT}`
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  for (const [width, color, offset] of [[.26, '#29472266', .10], [.22, '#b4cf54', -.015], [.16, '#577e29', 0], [.105, '#355724', .048], [.041, '#ac713f', .028]]) {
    ctx.lineWidth = size * width; ctx.strokeStyle = color; ctx.strokeText(label, x, y + size * offset)
  }
  text(ctx, label, x, y, { size, font: FONT, weight: 900,
    color: fade(ctx, x, y - size * .45, x, y + size * .5, '#fffce6', '#fff5ce', '#f7c785') })
  ctx.restore()
}

export function panels(ctx, g) {
  panel(ctx, g.left); panel(ctx, g.right)
  if (!g.wide) return
  const { left: a, right: b } = g
  const x = a.x + a.w / 2
  leaf(ctx, x - 39, a.y + 34, 28, .39, '#97ae46', '#d9e390')
  leaf(ctx, x + 39, a.y + 34, 28, -.39, '#97ae46', '#d9e390')
  labelArt(ctx, '叠叠消', x, a.y + 37, 23)
  text(ctx, '林 间 野 餐', x, a.y + 64, { size: 11, color: INK })
  text(ctx, '野餐工具', b.x + b.w / 2, b.y + 24, { size: 18, color: INK, weight: 900 })
}

function icon(ctx, id, x, y, color) {
  ctx.save(); ctx.translate(x, y)
  ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = 1.75; ctx.strokeStyle = ctx.fillStyle = color
  ctx.beginPath()
  if (id === 'undo') {
    ctx.moveTo(-5, -3); ctx.bezierCurveTo(2, -6.7, 8, -4.5, 7.5, .9); ctx.bezierCurveTo(7.3, 4.4, 4.5, 6, .9, 6); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(-8.5, -2.7); ctx.lineTo(-2.7, -7.7); ctx.lineTo(-2.3, 1.8); ctx.closePath(); ctx.fill()
  } else if (id === 'out') {
    ctx.moveTo(-7, 1); ctx.lineTo(-7, 6); ctx.lineTo(7, 6); ctx.lineTo(7, 1)
    ctx.moveTo(0, 2); ctx.lineTo(0, -7); ctx.moveTo(-4, -3); ctx.lineTo(0, -7); ctx.lineTo(4, -3); ctx.stroke()
  } else if (id === 'shuffle') {
    ctx.moveTo(-8, -5); ctx.bezierCurveTo(-1, -5, 0, 5, 6, 5)
    ctx.moveTo(3, 2); ctx.lineTo(7, 5); ctx.lineTo(3, 8)
    ctx.moveTo(-8, 5); ctx.bezierCurveTo(-1, 5, 0, -5, 6, -5)
    ctx.moveTo(3, -8); ctx.lineTo(7, -5); ctx.lineTo(3, -2); ctx.stroke()
  } else {
    ctx.moveTo(0, -7.2); ctx.lineTo(2, -2); ctx.lineTo(7.2, 0); ctx.lineTo(2, 2)
    ctx.lineTo(0, 7.2); ctx.lineTo(-2, 2); ctx.lineTo(-7.2, 0); ctx.lineTo(-2, -2); ctx.closePath(); ctx.stroke()
  }
  ctx.restore()
}

export function hud(ctx, g, state, left, enabled, pressed, clock, notice) {
  const a = g.left, x = a.x + a.w / 2, y = a.y + (g.wide ? 99 : a.h / 2 - 2)
  const count = state.tiles.length
  const progress = state.tiles.filter((t) => t.where === 'gone').length / count
  const barW = a.w - (g.wide ? 36 : 20), barY = g.wide ? a.y + 168 : a.y + a.h - 8
  text(ctx, `第 ${state.level} 关`, g.wide ? x : a.x + a.w * .18, y - (g.wide ? 0 : 2),
    { color: INK, size: g.wide ? 20 : 13, weight: 900 })
  text(ctx, `剩 ${left} 张`, g.wide ? x : a.x + a.w * .48, y + (g.wide ? 30 : -2),
    { color: INK, size: g.wide ? 16 : 13 })
  text(ctx, clock, g.wide ? x : a.x + a.w * .81, g.wide ? a.y + 195 : y - 2,
    { color: INK, size: 13, font: 'ui-monospace, monospace' })
  if (g.wide) text(ctx, `已消 ${Math.round(progress * 100)}%`, x, a.y + 153, { color: INK, size: 12 })
  box(ctx, x - barW / 2, barY, barW, g.wide ? 8 : 4, 5, '#a49c6571')
  if (progress) box(ctx, x - barW / 2, barY, barW * progress, g.wide ? 8 : 4, 5, '#6b902e')
  for (const t of g.tools) {
    const active = enabled(t.id), down = pressed === t.id
    const yy = t.y + (down ? 2 : 0), cx = t.x + t.w / 2
    if (!down) box(ctx, t.x + 1, yy + 2, t.w - 2, t.h - 2, 8, '#b3a36f')
    box(ctx, t.x, yy, t.w, t.h - 2, 8, active ? fade(ctx, 0, yy, 0, yy + t.h, '#ffffee', '#f5e4ae') : '#e8e5cf',
      active ? '#9b955b' : '#a9a58d')
    const ink = active ? INK : '#645e4c'
    const mid = yy + (t.h - 2) / 2
    icon(ctx, t.id, cx - 18, mid, ink)
    text(ctx, t.label, cx + 6, mid, { size: 12, color: ink })
    if (t.id !== 'hint') {
      const count = state.props[t.id], bx = t.x + t.w - 10, by = yy + 8
      oval(ctx, bx, by, 7, 7, count ? '#55752d' : '#7a6e57')
      text(ctx, count, bx, by, { size: 9, color: '#fffbea', weight: 800 })
    }
  }
  if (g.wide) {
    const cx = g.right.x + g.right.w / 2, y = g.right.y + 177
    text(ctx, notice || '方向选牌 · 空格拿牌', cx, y, { size: 10.5, color: INK })
    text(ctx, '道具键', cx - 37, y + 18, { size: 10.5, color: INK })
    for (let i = 0; i < g.tools.length; i++) {
      const kx = cx - 16 + i * 17
      box(ctx, kx, y + 11, 14, 14, 3, '#fff9e2', '#a09a60')
      text(ctx, i + 1, kx + 7, y + 18, { size: 9.5, color: INK })
    }
  }
}

export function basket(ctx, x, y, s, open, front = false) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s)
  if (!front) {
    oval(ctx, 0, 42, 88, 14, '#3e4b2e66')
    ctx.beginPath(); ctx.moveTo(-57, 6); ctx.bezierCurveTo(-72, -89, 72, -89, 57, 6)
    ctx.lineWidth = 10; ctx.strokeStyle = '#94612f'; ctx.stroke()
    ctx.lineWidth = 5; ctx.strokeStyle = '#e6af59'; ctx.stroke()
    oval(ctx, 0, 2, 77, 22, '#8e5935')
    oval(ctx, 0, 3, 69, 17, '#5b4029')
  } else {
    ctx.save(); roundRect(ctx, -77, -1, 154, 45, 22); ctx.clip()
    wicker(ctx, -77, -10, 154, 54, 22); ctx.restore()
    ctx.save(); ctx.translate(0, -4 - open * 30); ctx.rotate(-open * .24)
    wicker(ctx, -78, -11, 156, 20 - open * 3, 8)
    ctx.restore()
    flower(ctx, 52, 20, 14)
  }
  ctx.restore()
}

export function victoryTitle(ctx, g, age) {
  const p = unit((age - 760) / 210), s = Math.min(g.board.w * .147, g.board.h * .193)
  ctx.save()
  ctx.translate(g.w / 2, g.board.y + g.board.h * .48)
  const pop = .85 + .15 * spring(p)
  ctx.scale(pop, pop)
  ctx.globalAlpha = unit(p * 7)
  for (const side of [-1, 1]) {
    const x = side * s * 2.69
    leaf(ctx, x, s * .19, s * .61, side * -.44, '#9dbd44', '#e6ef9d')
    leaf(ctx, x, -s * .02, s * .51, side * .53, '#6f9c3c', '#e4eb9b')
    star(ctx, side * s * 2.49, -s * .55, s * .14, '#fff2aa', '#9b712f')
    flower(ctx, side * s * 2.42, s * .61, s * .17)
  }
  labelArt(ctx, '野餐开动！', 0, 0, s)
  ctx.restore()
}

export function sunlight(ctx, g, now, dirty) {
  for (const r of dirty.splice(0)) ctx.clearRect(...r)
  for (let i = 0; i < 10; i++) {
    const t = (now / (2700 + i * 240) + i * .179) % 1, a = Math.sin(t * Math.PI)
    const x = mix(g.board.x, g.board.x + g.board.w, .03 + (i * .617 % 1) * .94) + a * 8
    const y = g.board.y + (i % 2 ? g.board.h : 0) + (i % 2 ? 2 : -4) - t * 5
    ctx.globalAlpha = a * .62
    oval(ctx, x, y, 2 + i % 4, 1.5 + a, '#fff8b8', .38)
    dirty.push([x - 6, y - 5, 12, 10])
  }
  ctx.globalAlpha = 1
}

export function trayShake(age, repeat = false) {
  const p = unit(age / (repeat ? 460 : 400))
  return (1 - easeOut(p)) * Math.sin(p * Math.PI * 5) * 3.7
}
