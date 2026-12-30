import { drawCover } from './assets.js'
import { mix, unit } from './fx.js'
import { roundRect, text } from './kit.js'
import { masks1 as masksOne } from './art/manifest.js'
import { masks2 as masksTwo } from './art/manifest.js'

export const KAI = '"Kaiti SC", KaiTi, "STKaiti", "Songti SC", SimSun, serif'
export const TITLE = '突出重围'
const GOLD = '#ffe2a0'
const PARCHMENT = '#ffedca'
const TAU = Math.PI * 2
const META = [masksOne, masksTwo]
const ROLES = [
  ['caocao', '曹操', '#8f3424', '#461613', '#e6a555'],
  ['guanyu', '关羽', '#477460', '#142f2a', '#a5c69a'],
  ['zhangfei', '张飞', '#604953', '#251c25', '#b18c7d'],
  ['zhaoyun', '赵云', '#43647b', '#172c43', '#a0bac5'],
  ['machao', '马超', '#885c2a', '#3f2817', '#dfb76e'],
  ['huangzhong', '黄忠', '#8d5140', '#3d241b', '#c89a75'],
  ['general', '将', '#5f5947', '#2d251b', '#bdad79'],
  ['soldier', '兵', '#826240', '#412a19', '#cda16a'],
]

export function rolesFor(blocks) {
  let assigned = 2
  const horizontal = blocks.find((b) => b.kind === 2)?.id
  return blocks.map((b) => ROLES[b.kind === 0 ? 0 : b.kind === 3 ? 7 : b.id === horizontal ? 1 : Math.min(assigned++, 6)])
}

function shade(ctx, x, y, xx, yy, ...colors) {
  const g = ctx.createLinearGradient(x, y, xx, yy)
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
  return g
}

function plate(ctx, x, y, w, h, radius, fill, edge, line = 1) {
  roundRect(ctx, x, y, w, h, radius)
  ctx.fillStyle = fill
  ctx.fill()
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = line; ctx.stroke() }
}

function oval(ctx, x, y, rx, ry, fill) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU)
  ctx.fillStyle = fill
  ctx.fill()
}

function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function cloud(ctx, x, y, breadth, color) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(breadth, breadth)
  ctx.beginPath()
  ctx.moveTo(-.52, .09)
  ctx.bezierCurveTo(-.11, .17, -.35, -.19, -.08, -.11)
  ctx.bezierCurveTo(.05, -.35, .36, -.22, .29, -.04)
  ctx.bezierCurveTo(.22, .11, .02, .014, .12, -.076)
  ctx.bezierCurveTo(.16, -.11, .23, -.1, .24, -.047)
  ctx.moveTo(-.63, .16)
  ctx.bezierCurveTo(-.2, .12, .07, .29, .56, .1)
  ctx.moveTo(-.36, .22)
  ctx.bezierCurveTo(-.12, .2, .29, .35, .43, .23)
  ctx.strokeStyle = color; ctx.lineWidth = .017; ctx.lineCap = 'round'; ctx.stroke()
  ctx.restore()
}

function fallbackScene(ctx, w, h, wide) {
  ctx.fillStyle = shade(ctx, 0, 0, 0, h, '#7a573d', '#b18a5e', '#9a724b', '#4d3529')
  ctx.fillRect(0, 0, w, h)
  const daylight = ctx.createRadialGradient(w * .72, h * .19, 1, w * .72, h * .19, h * .66)
  daylight.addColorStop(0, '#f6bf785c'); daylight.addColorStop(1, '#ffd29300')
  ctx.fillStyle = daylight
  ctx.fillRect(0, 0, w, h)
  const rand = rng(752)
  for (let layer = 0; layer < 4; layer++) {
    ctx.beginPath(); ctx.moveTo(0, h)
    for (let i = 0; i <= 62; i++) {
      const x = w * i / 62, profile = 1 - Math.abs(x / w - .5) * 2
      const peak = .67 + profile * .29 - layer * .125 + (Math.sin(i * .55 + layer) * .06 + rand() * .035) * (1 - profile * .6)
      ctx.lineTo(x, h * peak)
    }
    ctx.lineTo(w, h); ctx.closePath()
    ctx.fillStyle = ['#74472f24', '#6747312f', '#49332832', '#35251e40'][layer]; ctx.fill()
  }
  // 云纹和纸纤维直接在物理像素层绘制。
  for (let i = 0; i < 1100; i++) {
    const x = rand() * w, y = rand() * h
    ctx.fillStyle = i % 2 ? '#fff0bf13' : '#41241318'
    ctx.fillRect(x, y, .3 + rand() * 2.6, .3 + rand() * 1.25)
  }
  for (let n = 0; n < 7; n++) for (const side of [1, -1]) {
    const x = side === 1 ? w * .098 : w * .902
    cloud(ctx, x + side * (n % 3) * 14, h * (.094 + n * .127), 28 + n % 3 * 17, '#dfb37166')
  }
  if (wide) for (const side of [-1, 1]) {
    const x = w * (side === 1 ? .08 : .92), y = h * .25
    ctx.save(); ctx.translate(x, y); ctx.scale(side, 1)
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#483128b0'
      ctx.fillRect(-31 + i * 6, i * 24, 55 + i * 4, 67)
      ctx.beginPath()
      ctx.moveTo(-50 + i * 7, i * 24 + 6); ctx.quadraticCurveTo(-20, i * 24 + 4, -13, i * 24 - 14)
      ctx.lineTo(19, i * 24 - 14); ctx.quadraticCurveTo(27, i * 24 + 1, 45 + i * 5, i * 24 + 6)
      ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#be89505d'; ctx.lineWidth = 1; ctx.stroke()
    }
    ctx.beginPath(); ctx.moveTo(-17, 43); ctx.lineTo(3, 46); ctx.lineTo(1, 102); ctx.lineTo(-17, 89); ctx.closePath()
    ctx.fillStyle = '#803922b0'; ctx.fill(); ctx.restore()
  }
}

function surface(w, h, ratio) {
  const image = document.createElement('canvas')
  image.width = Math.ceil(w * ratio)
  image.height = Math.ceil(h * ratio)
  const ctx = image.getContext('2d')
  ctx.scale(image.width / w, image.height / h)
  return { image, ctx, dispose() { image.width = image.height = 0 } }
}

export function loadScene(url, ready) {
  const image = new Image()
  let active = true
  const cancel = () => {
    active = false
    window.clearTimeout(timeout)
    image.onload = image.onerror = null
  }
  const finish = (value) => {
    if (!active) return
    cancel()
    ready(value)
  }
  const loaded = () => finish(image.naturalWidth && image.naturalHeight ? image : null)
  const failed = () => finish(null)
  const timeout = window.setTimeout(failed, 4500)
  image.onerror = failed
  if (!image.decode) image.onload = loaded
  image.src = url
  if (image.decode) void image.decode().then(loaded, failed)
  return cancel
}

export function paintScene(ctx, { width: w, height: h }, wide, image) {
  if (image === undefined) return
  if (image === null) {
    fallbackScene(ctx, w, h, wide)
    return
  }
  ctx.imageSmoothingQuality = 'high'
  drawCover(ctx, image, w, h)
}

function stone(ctx, x, y, w, h, fine, seed, paving = false) {
  const rand = rng(seed)
  const cap = Math.min(w, h)
  const light = paving ? ['#9a846a', '#9d896f', '#ae9477', '#a28971'] : ['#746457', '#857362', '#6e6054', '#7a695a']
  const face = light[Math.floor(rand() * light.length)]
  plate(ctx, x, y, w, h, cap * .13, '#47372b')
  plate(ctx, x + .5, y + .5, w - 1, h - 1.6, cap * .11,
    shade(ctx, x, y, x + w * .25, y + h, face, paving ? '#746251' : '#4e4137'), '#392c2677', .7)
  ctx.beginPath()
  ctx.moveTo(x + cap * .13, y + h * .14)
  ctx.lineTo(x + w - cap * .13, y + h * .11)
  ctx.strokeStyle = paving ? '#e7c3944a' : '#d9ba8d7c'; ctx.lineWidth = Math.max(.8, cap * .045); ctx.stroke()
  ctx.save()
  roundRect(ctx, x + 1, y + 1, w - 2, h - 2, cap * .11); ctx.clip()
  for (let i = 0; i < (fine ? 17 : 6); i++) {
    ctx.fillStyle = i % 3 ? '#ebc59922' : '#271a1740'
    ctx.fillRect(x + rand() * w, y + rand() * h, cap * (.025 + rand() * .09), cap * (.018 + rand() * .045))
  }
  if (fine && rand() > .53) {
    const d = x + w * (.28 + rand() * .49)
    ctx.beginPath(); ctx.moveTo(d, y)
    ctx.lineTo(d - cap * .13, y + cap * .28); ctx.lineTo(d + cap * .06, y + cap * .42)
    ctx.lineTo(d - cap * .16, y + cap * .77)
    ctx.strokeStyle = '#30231d70'; ctx.lineWidth = .7; ctx.stroke()
  }
  ctx.restore()
}

export function paintWalls(ctx, { board: b, gate, cell }, density) {
  const { x, y, w, h } = b, s = cell, fine = s * density >= 75, wall = s * .198
  plate(ctx, x - wall - 4, y - wall + 1, w + wall * 2 + 8, h + wall * 2 + 9, 8, '#2c201a75')
  plate(ctx, x - wall, y - wall, w + wall * 2, h + wall * 2, 6, '#3a2c26', '#d3ae7466')
  ctx.fillStyle = '#44342c'; ctx.fillRect(x, y, w, h)
  for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
    stone(ctx, x + c * s + .6, y + r * s + .6, s - 1.2, s - 1.2, fine, r * 53 + c * 4219 + 1, true)
    if ((r + c) % 2 === 0) {
      ctx.fillStyle = '#2d201724'
      ctx.fillRect(x + c * s + 6, y + r * s + 5, s - 12, s - 10)
    }
  }
  ctx.fillStyle = shade(ctx, 0, y, 0, y + s * .48, '#24191672', '#24191600')
  ctx.fillRect(x, y, w, s * .48)
  for (let i = 0; i < 12; i++) {
    const unit = h / 12
    for (const side of [-1, 1]) {
      const edge = side === -1 ? x - wall : x + w
      stone(ctx, edge + .5, y + i * unit + .5, wall - 1, unit - 1, fine, 118 + i * 7843 + side)
      ctx.fillStyle = '#ce9b6654'; ctx.fillRect(edge + wall * .56, y + i * unit + 2, .8, unit - 4)
    }
  }
  for (let i = 0; i < 10; i++) {
    const rail = (w + 2 * wall) / 10, u = x - wall + i * rail
    stone(ctx, u + .5, y - wall + 1, rail - 1, wall - 1, fine, i * 2737 + 61)
    if (i % 2 === 0) stone(ctx, u + rail * .13, y - wall - s * .065, rail * .76, s * .105, fine, 831 + i * 541)
  }
  for (const side of [-1, 1]) {
    const xx = side === -1 ? x - wall : gate.x + gate.w
    for (let i = 0; i < 3; i++) stone(ctx, xx + i * (s + wall) / 3 + .5, y + h, (s + wall) / 3 - 1, wall, fine, side + i * 5039)
  }
  // 门洞宽度与曹操一致；金边台阶和下箭头交代出口方向。
  ctx.fillStyle = shade(ctx, gate.x, gate.y, gate.x, gate.y + gate.h, '#160d09', '#6e4730', '#332117')
  ctx.fillRect(gate.x, gate.y, gate.w, gate.h)
  for (let i = 0; i < 3; i++) {
    const yy = gate.y + gate.h * (.58 + i * .18)
    ctx.fillStyle = '#d3a06669'; ctx.fillRect(gate.x + 2, yy, gate.w - 4, 1)
  }
  for (const side of [-1, 1]) {
    const edge = side < 0 ? gate.x - s * .126 : gate.x + gate.w
    for (let i = 0; i < 3; i++) stone(ctx, edge, gate.y - wall * .16 + i * gate.h / 3, s * .126, gate.h / 3 - .7, fine, side + 50 + i * 3073)
    oval(ctx, edge + s * .063, gate.y + 2, 2.4, 2.4, GOLD)
  }
}

export function paintGate(ctx, { gate }, open) {
  const { x, y, w, h } = gate, mid = x + w / 2
  ctx.save()
  ctx.beginPath(); ctx.rect(x, y, w, h + 3); ctx.clip()
  if (open > 0) {
    const flare = ctx.createRadialGradient(mid, y + h * .15, 0, mid, y + h * .15, w * .52)
    flare.addColorStop(0, '#fff1b6'); flare.addColorStop(.28, '#f7bd57ba'); flare.addColorStop(1, '#d5812400')
    ctx.fillStyle = flare
    ctx.globalAlpha = .45 + open * .54
    ctx.beginPath(); ctx.moveTo(mid - w * .28 * open, y)
    ctx.lineTo(mid + w * .28 * open, y); ctx.lineTo(x + w, y + h)
    ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill()
    ctx.globalAlpha = 1
  }
  for (const side of [-1, 1]) {
    const a = (side < 0 ? x : mid) + side * open * w * .46
    const d = w / 2
    plate(ctx, a + .8, y + 1.1, d - 1.6, h * .63, 2,
      shade(ctx, a, y, a + d, y + h * .63, '#8e4a30', '#502a20', '#392017'), '#c08a55')
    for (let n = 1; n < 5; n++) {
      ctx.fillStyle = '#e5b27e43'; ctx.fillRect(a + n * d / 5, y + 3, .75, h * .5)
      oval(ctx, a + n * d / 5 - d / 10, y + 5, 1.25, 1.25, '#e3b16a')
      oval(ctx, a + n * d / 5 - d / 10, y + h * .5, 1.25, 1.25, '#b9874e')
    }
    oval(ctx, a + d * (side < 0 ? .79 : .21), y + h * .31, 3, 3, '#d7a96d')
    oval(ctx, a + d * (side < 0 ? .79 : .21), y + h * .31, 1.65, 1.65, '#503022')
  }
  ctx.beginPath()
  ctx.moveTo(mid - 5.6, y + h * .75); ctx.lineTo(mid, y + h * .9); ctx.lineTo(mid + 5.6, y + h * .75)
  ctx.lineWidth = 2.2; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = GOLD; ctx.stroke()
  ctx.restore()
}

function fallbackMask(ctx, x, y, s, role, fine) {
  const [name, , paint, dark, light] = role
  const beard = name !== 'zhaoyun' && name !== 'soldier'
  const skin = name === 'guanyu' ? '#b64732' : name === 'zhangfei' ? '#c2a986' : '#f3d7aa'
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.lineJoin = 'round'
  oval(ctx, 0, .09, .357, .367, dark)
  for (const side of [-1, 1]) {
    oval(ctx, side * .265, .045, .075, .121, '#cc914a')
    oval(ctx, side * .265, .045, .039, .08, dark)
  }
  ctx.beginPath()
  ctx.moveTo(-.225, -.18); ctx.quadraticCurveTo(0, -.28, .225, -.18)
  ctx.bezierCurveTo(.326, .06, .213, .197, .124, .274)
  ctx.quadraticCurveTo(0, beard ? .51 : .37, -.124, .274)
  ctx.bezierCurveTo(-.213, .197, -.326, .06, -.225, -.18)
  ctx.fillStyle = shade(ctx, -.25, 0, .25, .26, '#8f5836', skin, skin, '#b2784d')
  ctx.fill()
  ctx.strokeStyle = '#321f18'; ctx.lineWidth = .025; ctx.stroke()
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side, 1)
    ctx.beginPath()
    ctx.moveTo(.029, -.025); ctx.quadraticCurveTo(.097, -.133, .244, -.097)
    ctx.quadraticCurveTo(.205, -.062, .129, -.045); ctx.lineTo(.049, .011); ctx.closePath()
    ctx.fillStyle = '#2b1816'; ctx.fill()
    oval(ctx, .124, .021, .078, .03, '#fff2cb')
    oval(ctx, .119, .017, .031, .033, '#2b1a17')
    ctx.beginPath()
    ctx.moveTo(.055, .101); ctx.quadraticCurveTo(.147, .079, .242, .121)
    ctx.lineTo(.177, .175); ctx.quadraticCurveTo(.11, .166, .055, .101); ctx.closePath()
    ctx.fillStyle = name === 'guanyu' ? '#713723' : paint; ctx.fill()
    ctx.restore()
  }
  if (beard) {
    ctx.beginPath(); ctx.moveTo(-.21, .195); ctx.quadraticCurveTo(-.11, .136, 0, .19)
    ctx.quadraticCurveTo(.12, .136, .21, .195); ctx.quadraticCurveTo(.165, .36, 0, .464)
    ctx.quadraticCurveTo(-.165, .36, -.21, .195)
    ctx.fillStyle = '#28201c'; ctx.fill()
    if (fine) {
      ctx.beginPath()
      for (let i = -4; i <= 4; i++) {
        ctx.moveTo(i * .034, .236); ctx.quadraticCurveTo(i * .027, .339, i * .009, .415)
      }
      ctx.strokeStyle = '#ab815648'; ctx.lineWidth = .008; ctx.stroke()
    }
  } else oval(ctx, 0, .218, .063, .018, '#803e2d')
  ctx.beginPath(); ctx.moveTo(-.305, -.142); ctx.quadraticCurveTo(-.255, -.394, 0, -.431)
  ctx.quadraticCurveTo(.255, -.394, .305, -.142); ctx.quadraticCurveTo(0, -.228, -.305, -.142)
  ctx.fillStyle = shade(ctx, -.3, -.43, .24, -.14, dark, paint, dark); ctx.fill()
  ctx.strokeStyle = '#ddae63'; ctx.lineWidth = .028; ctx.stroke()
  oval(ctx, 0, -.333, .061, .067, '#dfac58')
  oval(ctx, 0, -.339, .035, .042, light)
  if (fine) for (let i = -2; i <= 2; i++) oval(ctx, i * .105, -.201 - (2 - Math.abs(i)) * .016, .014, .013, '#f9d392')
  ctx.restore()
}

function mask(ctx, x, y, dim, role, artworks, density, fine) {
  const i = META.findIndex(({ names }) => names.includes(role[0]))
  const entry = META[i], atlas = artworks[i]
  if (!atlas) { fallbackMask(ctx, x, y, dim, role, fine); return }
  const k = entry.names.indexOf(role[0]), size = entry.cell
  // 保持图集原始像素；特别大的曹操用雕刻底饰补足边缘。
  const z = Math.min(dim, size / density)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(atlas, (k % entry.cols) * size, Math.floor(k / entry.cols) * size, size, size, x - z / 2, y - z / 2, z, z)
}

function engraving(ctx, x, y, w, h, s, fine, seed) {
  const random = rng(seed)
  ctx.save()
  roundRect(ctx, x, y, w, h, s * .078); ctx.clip()
  for (let i = 0; i < (fine ? 47 : 23); i++) {
    const yy = y + random() * h, spread = s * (.025 + random() * .11)
    ctx.beginPath()
    ctx.moveTo(x - s * .13, yy)
    ctx.bezierCurveTo(x + w * .21, yy - spread, x + w * .47, yy + spread, x + w * .63, yy + spread * .3)
    ctx.quadraticCurveTo(x + w * .81, yy - spread * .36, x + w + s * .12, yy + spread * .39)
    ctx.strokeStyle = i % 3 === 0 ? '#ffd99a24' : '#24110838'; ctx.lineWidth = s * (.003 + random() * .009); ctx.stroke()
  }
  ctx.restore()
}

function foilName(ctx, word, x, y, s) {
  ctx.font = `900 ${s}px ${KAI}`
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(1.1, s * .105)
  ctx.strokeStyle = '#2c170f'; ctx.strokeText(word, x, y + .78)
  ctx.strokeStyle = '#6a3a20'; ctx.lineWidth = Math.max(.7, s * .045); ctx.strokeText(word, x, y)
  ctx.fillStyle = shade(ctx, 0, y - s * .5, 0, y + s * .52, '#fff9ca', '#f0c275', '#fff0a6', '#d89748')
  ctx.fillText(word, x, y)
}

function paintPiece(ctx, b, s, role, artwork, density) {
  const w = b.w * s, h = b.h * s
  const fine = s * density >= 75, hero = b.kind === 0
  const [, name, paint, dark, light] = role
  const m = s * .032, depth = s * .066, radius = s * .109
  const x = m, y = m, width = w - m * 2, height = h - m * 2 - depth
  for (const [f, color] of [[.047, '#21120831'], [.022, '#21120870']]) {
    const spread = s * f
    plate(ctx, x - spread / 2, y + depth + spread * .39, width + spread, height + spread * .45, radius, color)
  }
  plate(ctx, x, y + depth, width, height, radius, shade(ctx, x, y, x + width, y + h, '#92562d', '#4b2516', '#2e180f'), '#2f1a12')
  plate(ctx, x, y, width, height, radius, shade(ctx, x, y, x + width, y + height, light, '#744720', '#3d2517'), '#301a10', s * .016)
  const bevel = s * .044
  plate(ctx, x + bevel, y + bevel, width - bevel * 2, height - bevel * 2, radius * .76,
    shade(ctx, x, y, x + width * .3, y + height, paint, dark, paint), '#e4b575', s * .012)
  engraving(ctx, x + bevel, y + bevel, width - bevel * 2, height - bevel * 2, s, fine, (b.id + 3) * 174)
  const inset = bevel + s * .037
  roundRect(ctx, x + inset, y + inset, width - inset * 2, height - inset * 2, radius * .53)
  ctx.lineWidth = s * .008; ctx.strokeStyle = hero ? '#ffe4acaa' : '#e9b77468'; ctx.stroke()
  if (fine || hero) for (const cx of [x + inset + s * .035, x + width - inset - s * .035]) {
    for (const cy of [y + inset + s * .035, y + height - inset - s * .035]) {
      oval(ctx, cx, cy, s * .022, s * .022, '#371b16')
      oval(ctx, cx, cy - s * .008, s * .016, s * .016, '#e5b96a')
      cloud(ctx, cx < w / 2 ? cx + s * .13 : cx - s * .13, cy, s * .155, '#e6b67f85')
    }
  }
  if (hero) {
    oval(ctx, w / 2, h * .43, s * .675, s * .666, '#31160f68')
    oval(ctx, w / 2, h * .43, s * .661, s * .652, shade(ctx, x, y, x + w, y + h, '#b2703d45', '#62201965'))
    ctx.lineWidth = s * .012; ctx.strokeStyle = '#deb3768a'; ctx.stroke()
    mask(ctx, w / 2, h * .424, s * 1.27, role, artwork, density, fine)
    plate(ctx, w * .21, h * .746, w * .58, s * .245, s * .063, '#411813d9', '#e1a65ebb', s * .011)
    foilName(ctx, name, w / 2, h * .808, s * .235)
  } else if (b.kind === 1) {
    mask(ctx, w / 2, s * .53, s * .79, role, artwork, density, fine)
    for (const [i, ch] of [...name].entries()) foilName(ctx, ch, w / 2, s * (name.length === 1 ? 1.40 : 1.24 + i * .30), s * .263)
  } else if (b.kind === 2) {
    mask(ctx, s * .51, h * .464, s * .76, role, artwork, density, fine)
    foilName(ctx, name, s * 1.37, h * .48, s * .26)
  } else {
    mask(ctx, w / 2, h * .379, s * .56, role, artwork, density, fine)
    foilName(ctx, name, w / 2, h * .738, s * .194)
  }
}

export function carvedPieces(cell, density, blocks, roles, artworks) {
  const pad = cell * .09
  // 为受阻时的横竖挤压留物理像素余量。
  const scale = density * 1.04
  const layers = blocks.map((b, i) => {
    const layer = surface(cell * b.w + pad * 2, cell * b.h + pad * 2, scale)
    layer.ctx.translate(pad, pad)
    paintPiece(layer.ctx, b, cell, roles[i], artworks, scale)
    return layer
  })
  return {
    draw(ctx, id, x, y, w, h) { ctx.drawImage(layers[id].image, x - pad, y - pad, w + pad * 2, h + pad * 2) },
    dispose() { for (const layer of layers) layer.dispose() },
  }
}

function cabinet(ctx, { x, y, w, h }, density) {
  const hair = Math.max(.6, 1 / density)
  plate(ctx, x - 2, y + 4, w + 4, h + 2, 11, '#1f120c68')
  plate(ctx, x, y, w, h, 9, shade(ctx, x, y, x + w, y + h, '#69412b', '#3b261b', '#4d2e20'), '#e7b676', hair)
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 6)
  ctx.lineWidth = hair; ctx.strokeStyle = '#d6a56c76'; ctx.stroke()
  for (const i of [x + 7, x + w - 7]) for (const j of [y + 7, y + h - 7]) oval(ctx, i, j, 1.8, 1.8, '#ecc589')
}

export function paintPanels(ctx, g, density) {
  cabinet(ctx, g.left, density)
  if (g.wide) cabinet(ctx, g.right, density)
}

function icon(ctx, kind, x, y, size, color) {
  ctx.save()
  ctx.translate(x, y); ctx.scale(size, size)
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.lineWidth = 1.85; ctx.lineJoin = ctx.lineCap = 'round'
  ctx.beginPath()
  if (kind === 'undo') {
    ctx.moveTo(-5, -3); ctx.bezierCurveTo(2, -6.7, 8, -4.5, 7.5, .9)
    ctx.bezierCurveTo(7.3, 4.4, 4.5, 6, .9, 6); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(-8.5, -2.7); ctx.lineTo(-2.7, -7.7)
    ctx.lineTo(-2.3, 1.8); ctx.closePath(); ctx.fill()
  } else {
    ctx.arc(0, 0, 6.3, -.67, 4.45); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(-1.6, -9); ctx.lineTo(2.7, -5.9); ctx.lineTo(-1.9, -3.8); ctx.closePath(); ctx.fill()
  }
  ctx.restore()
}

export function paintHud(ctx, g, state, best, message, finished, pressed) {
  const { wide, left: l, right: r, exitLabel, tools } = g
  const lx = l.x + l.w / 2, rx = r.x + r.w / 2
  const fit = (label, x, y, size, room, style = {}) => {
    const font = style.font ?? KAI
    ctx.font = `800 ${size}px ${font}`
    const measured = ctx.measureText(label).width
    text(ctx, label, x, y, { ...style, font, size: measured > room ? size * room / measured : size })
  }
  if (wide) {
    text(ctx, '华 容 道', lx, l.y + 35, { size: 25, color: GOLD, font: KAI, weight: 900 })
    cloud(ctx, lx, l.y + 60, 35, '#e7b57593')
    fit(`第 ${state.level} 关`, lx, l.y + 86, 15, l.w - 18, { color: '#f4c88e' })
    fit(state.name, lx, l.y + 110, 21, l.w - 20, { color: PARCHMENT, weight: 900 })
    ctx.fillStyle = '#d5a96e68'; ctx.fillRect(l.x + 15, l.y + 130, l.w - 30, 1)
    for (const [i, [label, value]] of [['步数', state.moves], ['最少', state.par]].entries()) {
      const x = l.x + l.w * (i === 0 ? .28 : .72)
      text(ctx, label, x, l.y + 150, { size: 12, color: '#f4c88e' })
      fit(String(value), x, l.y + 176, 25, l.w * .41, { color: PARCHMENT, font: 'system-ui, sans-serif' })
    }
    fit(`已完成 ${best} / 39 关`, lx, l.y + 207, 12, l.w - 20, { color: '#f5d7a6' })
    text(ctx, '城 门 在 南', rx, r.y + 31, { size: 18, color: GOLD, font: KAI, weight: 900 })
    text(ctx, '拖动棋块腾出通路', rx, r.y + 58, { size: 12, color: PARCHMENT })
    text(ctx, '送曹操到下方出口', rx, r.y + 78, { size: 12, color: PARCHMENT })
    fit(message || '方向键移块 · Z 撤销', rx, r.y + 213, 11, r.w - 16, { color: PARCHMENT, font: 'system-ui, sans-serif' })
  } else {
    fit(`第 ${state.level} 关  ${state.name}`, l.x + l.w * .28, l.y + 20, 16, l.w * .52 - 10, { color: PARCHMENT, weight: 900 })
    const room = l.w * .22 - 8
    fit(`步数 ${state.moves}`, l.x + l.w * .64, l.y + 20, 13, room, { color: GOLD })
    fit(`最少 ${state.par} 步`, l.x + l.w * .86, l.y + 20, 13, room, { color: GOLD })
    const { y, w, h } = exitLabel
    const cx = exitLabel.x + w / 2, width = Math.min(w, message ? 148 : 67)
    plate(ctx, cx - width / 2, y, width, h, 6, '#40271deb', '#cf9b6266')
    fit(message || (finished ? '已突围' : '南门出口'), cx, y + h / 2, 12, width - 10, { color: PARCHMENT })
  }
  for (const t of tools) {
    const enabled = t.id === 'restart' || (!finished && state.moves > 0)
    const y = t.y + (pressed === t.id ? 2 : 0)
    const x = t.x + t.w / 2, color = enabled ? '#ffebbe' : '#e0c4a1'
    plate(ctx, t.x, y + 2, t.w, t.h - 2, 7, '#342014')
    plate(ctx, t.x, y, t.w, t.h - 3, 7,
      shade(ctx, 0, y, 0, y + t.h, ...(enabled ? ['#935235', '#542d21'] : ['#594238', '#432e26'])), '#c89961')
    const tight = t.w < 55
    icon(ctx, t.id, x - (tight ? 12 : 17), y + (t.h - 3) / 2, tight ? .68 : .9, color)
    text(ctx, t.id === 'undo' ? '撤销' : '重开', x + (tight ? 6 : 8), y + (t.h - 3) / 2, { size: tight ? 10 : 13, color })
  }
}

export function paintStamp(ctx, x, y, size, impact, opacity) {
  ctx.save()
  ctx.translate(x, y - size * .44 * (1 - impact))
  ctx.rotate(-.124 - .055 * (1 - impact))
  const z = size * (1 + 1.22 * (1 - impact) ** 2)
  ctx.scale(z, z)
  ctx.globalAlpha *= opacity
  plate(ctx, -.51, -.48, 1.02, 1.03, .043, '#35150ebb')
  plate(ctx, -.5, -.5, 1, 1, .034, '#a32721', '#ffd19a', .025)
  roundRect(ctx, -.421, -.421, .842, .842, .02)
  ctx.lineWidth = .019; ctx.strokeStyle = '#ffe0ad'; ctx.stroke()
  // 用刀口形的折笔刻出左「扌」右「疌」。
  ctx.beginPath()
  ctx.moveTo(-.346, -.164); ctx.lineTo(-.103, -.164)
  ctx.moveTo(-.218, -.32); ctx.lineTo(-.218, .286); ctx.lineTo(-.318, .249)
  ctx.moveTo(-.35, .096); ctx.lineTo(-.104, -.013)
  ctx.moveTo(-.053, -.281); ctx.lineTo(.33, -.281)
  ctx.moveTo(.136, -.347); ctx.lineTo(.136, .083)
  ctx.moveTo(-.037, -.162); ctx.lineTo(.303, -.162); ctx.lineTo(.303, .045); ctx.lineTo(-.022, .045)
  ctx.moveTo(-.055, -.058); ctx.lineTo(.361, -.058)
  ctx.moveTo(.147, .061); ctx.lineTo(.147, .234)
  ctx.moveTo(.15, .13); ctx.lineTo(.32, .13)
  ctx.moveTo(.022, .103); ctx.quadraticCurveTo(.015, .217, -.09, .306)
  ctx.moveTo(.008, .197); ctx.quadraticCurveTo(.135, .311, .368, .304)
  ctx.lineWidth = .047; ctx.lineCap = 'square'; ctx.lineJoin = 'miter'
  ctx.strokeStyle = '#ffe7b7'; ctx.stroke()
  const rand = rng(513)
  for (let i = 0; i < 19; i++) {
    const a = (rand() - .5) * .92, b = (rand() - .5) * .92
    ctx.fillStyle = i % 3 ? '#f8d9a83d' : '#6a251c9c'
    ctx.fillRect(a, b, .006 + rand() * .022, .005 + rand() * .014)
  }
  ctx.restore()
}

export function paintTitle(ctx, x, y, size, p) {
  ctx.save(); ctx.translate(x, y)
  ctx.scale(mix(.88, 1, p), mix(.88, 1, p))
  cloud(ctx, -size * 2.22, size * .42, size * .66, '#ffe1a78d')
  cloud(ctx, size * 2.23, -size * .4, size * .6, '#ffe1a78d')
  for (const [i, ch] of [...TITLE].entries()) {
    ctx.save()
    ctx.translate((i - 1.5) * size * .985, size * [0, -.081, .03, -.018][i])
    ctx.rotate([-.13, -.075, .045, -.08][i])
    ctx.font = `900 ${size}px ${KAI}`
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
    ctx.lineWidth = size * .21; ctx.strokeStyle = '#28120e'; ctx.strokeText(ch, 0, size * .07)
    ctx.lineWidth = size * .167; ctx.strokeStyle = '#752119'; ctx.strokeText(ch, 0, 0)
    ctx.lineWidth = size * .06; ctx.strokeStyle = '#b26a32'; ctx.strokeText(ch, 0, 0)
    ctx.fillStyle = shade(ctx, 0, -size * .5, 0, size * .5, '#fff5b8', '#ffd987', '#e9a146', '#ffdf8e')
    ctx.fillText(ch, 0, 0)
    ctx.restore()
  }
  ctx.restore()
}

export function paintEmbers(ctx, g, now) {
  const { board: b, cell } = g, pad = cell * .2
  ctx.clearRect(b.x - pad - 7, b.y - 25, 9, b.h + 46)
  ctx.clearRect(b.x + b.w + pad - 2, b.y - 25, 9, b.h + 46)
  for (let i = 0; i < 8; i++) {
    const p = (now / (1410 + i * 145) + i * .231) % 1
    const left = i < 4, x = (left ? b.x - pad - 3 : b.x + b.w + pad + 2) + Math.sin(p * TAU) * 2
    const y = b.y + b.h * ((i % 4 + .55) / 4) - p * 21
    ctx.globalAlpha = unit(Math.sin(p * Math.PI) * .46)
    oval(ctx, x, y, 1.3 + i % 3 * .2, 1.2, '#ffd18b')
  }
  ctx.globalAlpha = 1
}
