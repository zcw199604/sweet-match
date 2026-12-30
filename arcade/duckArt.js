import { drawCover, loadImage } from './assets.js'
import { roundRect, text } from './kit.js'
import { pathRegion, roundRegion, traceRegions } from './duckOutline.js'
const duckAtlasUrl = new URL('./art/sprites/ducks.webp', import.meta.url).href
import { ducks as atlasMeta } from './art/manifest.js'

const TAU = Math.PI * 2
const { cell, cols, names } = atlasMeta

export function loadDuckAtlas(ready) {
  return loadImage(duckAtlasUrl, (image) => {
    if (image.naturalWidth === cell * cols && image.naturalHeight === cell * Math.ceil(names.length / cols)) ready(image)
  })
}
export const PALETTE = [
  ['#cbe989', '#8dc54f', '#488451'], ['#fff09d', '#eed16b', '#a8783b'],
  ['#ffce9c', '#f79b67', '#a85449'], ['#bceafd', '#79c9e9', '#377fae'],
  ['#ffc4b0', '#e88584', '#a35064'], ['#e2d5ff', '#ae9ade', '#6a579f'],
  ['#bdf3d9', '#76cda8', '#408f80'], ['#ffd6eb', '#eea3c8', '#a55b8b'],
  ['#ead4bb', '#cc9f7d', '#8c684e'], ['#d9e6f0', '#a2b5cf', '#596e94'],
]
const MOTIFS = ['●', '△', '□', '◆', '☆', '♥', '+', '○', '⬡', '≡']

export function shade(ctx, x, y, xx, yy, ...colors) {
  const g = ctx.createLinearGradient(x, y, xx, yy)
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
  return g
}

export function pill(ctx, { x, y, w, h }, color, edge, radius = 12) {
  roundRect(ctx, x, y, w, h, radius)
  ctx.fillStyle = color
  ctx.fill()
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke() }
}

export function oval(ctx, x, y, rx, ry, fill, rotation = 0) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, rotation, 0, TAU)
  ctx.fillStyle = fill
  ctx.fill()
}

// 沿用上游正脸、眼向与扁嘴；用封面的金黄绒毛和侧翼补足身体。
export function drawDuck(ctx, x, y, s, {
  eyes = 0, blink = false, happy = false, angry = false, flap = 0, fine = false, compact = false,
} = {}) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.lineJoin = ctx.lineCap = 'round'
  const line = angry ? '#b75436' : '#ad6d30'
  oval(ctx, 0, .374, .352, .073, '#203e5755')
  for (const side of [-1, 1]) {
    oval(ctx, side * .139, .334, .093, .051, '#bf652f', side * .21)
    oval(ctx, side * .139, .323, .077, .043, '#ff9f36', side * .23)
  }
  oval(ctx, 0, .151, .356, .238, shade(ctx, -.22, -.11, .21, .39, '#fff3a0', '#ffd354', '#e8942b'))
  ctx.strokeStyle = line; ctx.lineWidth = .023; ctx.stroke()
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(side * .274, .139)
    ctx.rotate(side * (.49 + flap))
    oval(ctx, 0, 0, .095, .157, shade(ctx, -.105, -.12, .105, .13, '#ffe888', '#ffb52e'))
    ctx.strokeStyle = '#d78c36'; ctx.lineWidth = .012; ctx.stroke()
    if (fine) for (let i = 0; i < 3; i++) oval(ctx, (i - 1) * .034, .049 + i * .011, .012, .041, '#fff3a56e', -.27)
    ctx.restore()
  }
  ctx.beginPath()
  ctx.moveTo(-.291, -.076)
  ctx.bezierCurveTo(-.31, -.239, -.217, -.356, -.074, -.365)
  ctx.quadraticCurveTo(-.131, -.452, -.047, -.425)
  ctx.quadraticCurveTo(-.013, -.422, .012, -.374)
  ctx.quadraticCurveTo(.03, -.446, .083, -.409)
  ctx.quadraticCurveTo(.108, -.39, .074, -.359)
  ctx.bezierCurveTo(.229, -.338, .306, -.233, .293, -.073)
  ctx.bezierCurveTo(.284, .21, -.288, .201, -.291, -.076)
  ctx.closePath()
  ctx.fillStyle = shade(ctx, -.16, -.39, .19, .23, '#fff5af', '#ffe36c', '#ffbe40')
  ctx.fill()
  ctx.strokeStyle = line; ctx.lineWidth = .023; ctx.stroke()
  if (!compact) {
    oval(ctx, -.133, -.278, .103, .032, '#fffad28a', -.47)
    for (const side of [-1, 1]) oval(ctx, side * .218, -.021, .053, .035, '#fba36893', side * -.24)
  }
  if (fine) {
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
      const a = -.59 + i * .23
      oval(ctx, side * (.241 - a * a * .07), -.115 + a * .204, .023, .007, i % 2 ? '#fff7ad8b' : '#ffdb6ba0', side * (a - .37))
    }
    for (let i = 0; i < 9; i++) oval(ctx, -.193 + (i * 19 % 33) / 100, .213 + (i * 7 % 12) / 100, .018, .004, '#fff5b07e', -.54)
  }
  for (const side of [-1, 1]) {
    const ex = side * .112, ey = -.142
    if (blink || happy) {
      ctx.beginPath()
      ctx.moveTo(ex - .057, ey + .011)
      ctx.quadraticCurveTo(ex, ey + (happy ? -.085 : .064), ex + .057, ey + .011)
      ctx.strokeStyle = '#593526'; ctx.lineWidth = .026; ctx.stroke()
    } else {
      oval(ctx, ex, ey, .071, .088, '#fffbe7', side * -.15)
      oval(ctx, ex + eyes * .015, ey + .003, .054, .069, '#603b2a')
      if (!compact) oval(ctx, ex + eyes * .015, ey - .008, .041, .05, '#362722')
      oval(ctx, ex + eyes * .015 - .016, ey - .026, .016, .019, '#fff')
      if (fine) oval(ctx, ex + eyes * .015 + .021, ey + .024, .008, .009, '#ffe5ab')
      if (angry) {
        ctx.beginPath(); ctx.moveTo(ex + side * .054, ey - .075); ctx.lineTo(ex - side * .047, ey - .046)
        ctx.strokeStyle = '#7f382c'; ctx.lineWidth = .027; ctx.stroke()
      }
    }
  }
  ctx.beginPath()
  ctx.moveTo(-.107, -.002)
  ctx.quadraticCurveTo(-.083, -.054, 0, -.048)
  ctx.quadraticCurveTo(.089, -.054, .108, 0)
  ctx.quadraticCurveTo(.097, happy ? .157 : .082, 0, happy ? .157 : .077)
  ctx.quadraticCurveTo(-.096, happy ? .157 : .082, -.107, -.002)
  ctx.fillStyle = shade(ctx, 0, -.048, 0, .12, '#ffbf4c', '#f98d33', '#e16b2b')
  ctx.fill(); ctx.strokeStyle = '#ae592a'; ctx.lineWidth = .016; ctx.stroke()
  if (happy) oval(ctx, 0, .062, .065, .043, '#a64d2d')
  else {
    ctx.beginPath(); ctx.moveTo(-.075, .021); ctx.quadraticCurveTo(0, .056, .075, .021)
    ctx.strokeStyle = '#ba662d'; ctx.lineWidth = .011; ctx.stroke()
  }
  if (fine) oval(ctx, -.018, -.023, .044, .009, '#ffe19d')
  ctx.restore()
}

function surface(w, h, ratio) {
  const image = document.createElement('canvas')
  image.width = Math.ceil(w * ratio)
  image.height = Math.ceil(h * ratio)
  const ctx = image.getContext('2d')
  ctx.scale(image.width / w, image.height / h)
  return { image, ctx, dispose() { image.width = image.height = 0 } }
}

export function duckSprites(ratio, atlas) {
  const cells = new Map()
  return {
    draw(ctx, x, y, size, pose, scale = 1) {
      const index = names.indexOf(pose)
      const dim = size * .96
      const target = Math.ceil(dim * ratio * 1.15)
      const key = target + '/' + pose
      let sprite = cells.get(key)
      if (!sprite) {
        if (cells.size === 24) {
          const oldest = cells.keys().next().value
          cells.get(oldest).dispose()
          cells.delete(oldest)
        }
        sprite = surface(target, target, 1)
        if (atlas && index >= 0) {
          sprite.ctx.imageSmoothingQuality = 'high'
          sprite.ctx.drawImage(atlas, (index % cols) * cell, Math.floor(index / cols) * cell, cell, cell,
            0, 0, target, target)
        } else drawDuck(sprite.ctx, target / 2, target / 2, target, {
          fine: target >= 88, compact: target < 45, happy: pose === 'happy', angry: pose === 'angry',
          flap: pose === 'flap' ? -.9 : 0,
        })
        cells.set(key, sprite)
      }
      const z = dim * scale
      ctx.drawImage(sprite.image, x - z / 2, y - z / 2, z, z)
    },
    dispose() { for (const sprite of cells.values()) sprite.dispose() },
  }
}

export function paintScene(ctx, view, image) {
  const { width: w, height: h, layout } = view
  ctx.fillStyle = shade(ctx, 0, 0, 0, h, '#b6efea', '#46bfc5', '#3a9eba', '#70cfc0')
  ctx.fillRect(0, 0, w, h)
  if (image?.naturalWidth && image.naturalHeight) {
    if (layout === 'portrait') drawCover(ctx, image, w, h)
    else {
      // 往水面裁，避免棋盘像浮在天上。
      const iw = image.naturalWidth, ih = image.naturalHeight
      const cutH = Math.min(ih * .74, iw * h / w)
      const cutW = Math.min(iw, w * cutH / h)
      ctx.drawImage(image, (iw - cutW) / 2, ih - cutH, cutW, cutH, 0, 0, w, h)
    }
  } else {
    for (let i = 0; i < 42; i++) {
      const x = ((i * 103.7) % w), y = ((i * 59.3) % h)
      ctx.beginPath()
      ctx.ellipse(x, y, 9 + i % 7 * 3, 2 + i % 5, -.16, .12, Math.PI * 1.35)
      ctx.strokeStyle = '#edfff850'; ctx.lineWidth = 1.2; ctx.stroke()
    }
    for (let i = 0; i < 14; i++) {
      const x = i % 2 ? w - 8 - (i * 13 % 41) : 8 + (i * 13 % 41)
      const y = (i * 63 + 22) % h
      oval(ctx, x, y + 3, 13 + i % 5, 9, '#1a826a76', -.17)
      oval(ctx, x, y, 13 + i % 5, 9, '#91cc74', -.17)
      if (i % 3 === 0) for (let j = -1; j < 2; j++) oval(ctx, x + j * 4, y - 3, 4, 8, '#ffd8e8', j * .56)
    }
  }
  ctx.fillStyle = shade(ctx, 0, 0, 0, h, '#d1fff019', '#2aa3b548', '#04687649')
  ctx.fillRect(0, 0, w, h)
}

function platformMotif(ctx, mark, color, x, y, s, inset) {
  ctx.save()
  ctx.font = `700 ${s * .20}px Manrope, system-ui, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const ink = ctx.measureText(mark)
  const left = ink.actualBoundingBoxLeft ?? 0, ascent = ink.actualBoundingBoxAscent ?? s * .16
  const width = left + (ink.actualBoundingBoxRight ?? ink.width)
  const height = ascent + (ink.actualBoundingBoxDescent ?? 0)
  // 以实际墨迹贴齐格角内侧，避免圆形和爱心因字体基线探出浮台。
  const edge = Math.max(s * .10, inset + s * .052)
  const scale = Math.min(1, s * .143 / Math.max(width, height))
  ctx.translate(x + edge, y + edge)
  ctx.scale(scale, scale)
  ctx.fillStyle = color
  ctx.fillText(mark, left, ascent)
  ctx.restore()
}

export function platformCache(game, board, ratio) {
  const { cell: s, size: w } = board
  const pad = Math.ceil(s * .25) + 3
  const dim = w + pad * 2
  const cache = surface(dim, dim, ratio)
  const { ctx, image } = cache
  const n = game.size, fine = s * ratio >= 65
  const inset = Math.max(1.1, s * .037), depth = s * .079
  const regions = traceRegions(game.region, n).map((loops, g) => {
    const vertices = loops.flat()
    const left = Math.min(...vertices.map(([x]) => x))
    const top = Math.min(...vertices.map(([, y]) => y))
    const bottom = Math.max(...vertices.map(([, y]) => y))
    return { loops: roundRegion(loops, pad, s, inset), g, x: pad + left * s, y: pad + top * s, end: pad + bottom * s }
  })
  // 每个色块整片下沉。同区格线只刻在顶面，厚边不会多出横缝。
  for (const { loops, g } of regions) {
    pathRegion(ctx, loops, depth * 1.7)
    ctx.fillStyle = PALETTE[g][1] + '77'; ctx.fill('evenodd')
    pathRegion(ctx, loops, depth * 1.12)
    ctx.fillStyle = '#17637478'; ctx.fill('evenodd')
  }
  for (const { loops, g, x, y, end } of regions) {
    pathRegion(ctx, loops, depth)
    ctx.fillStyle = shade(ctx, x, y, x + s * .33, end + depth, PALETTE[g][1], PALETTE[g][2]); ctx.fill('evenodd')
  }
  for (const { loops, g, x, y, end } of regions) {
    const [light, main, dark] = PALETTE[g]
    pathRegion(ctx, loops)
    ctx.fillStyle = shade(ctx, x, y, x + s * .66, end, light, main); ctx.fill('evenodd')
    ctx.lineWidth = Math.max(1 / ratio, s * .013)
    ctx.strokeStyle = shade(ctx, x, y, x, end, '#ffffffba', dark + '98')
    ctx.stroke()
  }
  // 用低对比的刻线分格，留出左上角的小纹样。
  ctx.beginPath()
  for (let i = 0; i < game.region.length; i++) {
    const c = i % n, r = Math.floor(i / n), g = game.region[i], x = pad + c * s, y = pad + r * s
    const cut = inset + s * .12
    if (c + 1 < n && game.region[i + 1] === g) {
      ctx.moveTo(x + s, y + cut); ctx.lineTo(x + s, y + s - cut)
    }
    if (r + 1 < n && game.region[i + n] === g) {
      ctx.moveTo(x + cut, y + s); ctx.lineTo(x + s - cut, y + s)
    }
  }
  ctx.strokeStyle = '#2954484a'; ctx.lineWidth = Math.max(.8, 1 / ratio); ctx.stroke()

  for (let i = 0; i < game.region.length; i++) {
    const g = game.region[i], x = pad + (i % n) * s, y = pad + Math.floor(i / n) * s
    ctx.beginPath()
    ctx.moveTo(x + s * .12, y + s * .37)
    ctx.quadraticCurveTo(x + s * .52, y + s * .43, x + s * .89, y + s * .76)
    if (fine) for (let k = 0; k < 4; k++) {
      ctx.moveTo(x + s * (.22 + k * .13), y + s * (.35 + k * .08))
      ctx.quadraticCurveTo(x + s * .4, y + s * .41, x + s * (.33 + k * .13), y + s * .19)
    }
    ctx.strokeStyle = '#ffffff47'; ctx.lineWidth = .8; ctx.stroke()
    platformMotif(ctx, MOTIFS[g], PALETTE[g][2] + 'e8', x, y, s, inset)
  }
  return {
    dispose: cache.dispose,
    draw(target, reveal = 1) {
      if (reveal === 1) target.drawImage(image, board.x - pad, board.y - pad, dim, dim)
      else {
        // 波浪入场只裁贴图的行，不逐帧重画分区纹理。
        for (let r = 0; r < n; r++) {
          const p = Math.max(0, Math.min(1, reveal * 1.57 - r * .58 / n))
          if (!p) continue
          const top = r ? pad + r * s : 0
          const end = r === n - 1 ? dim : pad + (r + 1) * s
          const row = end - top
          target.save()
          target.globalAlpha = p
          target.drawImage(image, 0, top * image.height / dim, image.width, row * image.height / dim,
            board.x - pad, board.y - pad + top - (1 - p) * 10, dim, row)
          target.restore()
        }
      }
    },
  }
}

export function paintVictoryTitle(ctx, x, y, size, p, score) {
  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha = Math.min(1, p * 5)
  const pop = 1 - .15 * (1 - p) ** 3 + .07 * Math.sin(p * Math.PI) * (1 - p)
  ctx.scale(pop, pop)

  const spray = [
    [2.35, -.48, .104, .215, .64], [2.57, -.16, .086, .176, 1.03], [2.39, .32, .066, .128, -.79],
  ]
  for (const side of [-1, 1]) for (const [dx, dy, rx, ry, tilt] of spray) {
    const a = side * size * dx * (.88 + p * .12), b = size * dy
    oval(ctx, a, b, size * rx, size * ry, '#fffefa', side * tilt)
    oval(ctx, a, b, size * rx * .77, size * ry * .84,
      shade(ctx, a, b - size * ry, a, b + size * ry, '#b5f5ff', '#4acbe3', '#1c91c4'), side * tilt)
    oval(ctx, a - side * size * .026, b - size * .048, size * rx * .24, size * ry * .28, '#e6ffff', side * tilt)
  }

  const font = '"Yuanti SC", "Hiragino Maru Gothic ProN", "Microsoft YaHei Rounded", system-ui, sans-serif'
  const label = '各就各位'
  ctx.font = `900 ${size}px ${font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const scoreTop = Math.max(size * .76, (ctx.measureText(label).actualBoundingBoxDescent ?? size * .5) + size * .31)
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.strokeStyle = '#154b6270'; ctx.lineWidth = size * .225
  ctx.strokeText(label, 0, size * .1)
  ctx.strokeStyle = '#f7ffff'; ctx.lineWidth = size * .215
  ctx.strokeText(label, 0, 0)
  ctx.strokeStyle = '#125072'; ctx.lineWidth = size * .134
  ctx.strokeText(label, 0, size * .018)
  ctx.strokeStyle = '#d48b26'; ctx.lineWidth = size * .064
  ctx.strokeText(label, 0, size * .034)
  text(ctx, label, 0, 0, {
    size, font, weight: 900, color: shade(ctx, 0, -size * .46, 0, size * .5, '#fff9ad', '#ffe467', '#ffd246', '#ffaf29'),
  })
  pill(ctx, { x: -size * .78, y: scoreTop, w: size * 1.56, h: size * .46 }, '#18576d', '#bcf2f5', size * .23)
  text(ctx, score, 0, scoreTop + size * .23, { size: size * .29, color: '#f8ffed', weight: 900 })
  ctx.restore()
}
