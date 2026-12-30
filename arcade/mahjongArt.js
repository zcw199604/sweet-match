import { roundRect, snapLine, text } from './kit.js'
import { unit } from './fx.js'
import { bambooFace, fret, grain, rosette } from './mahjongDetail.js'

const SERIF = '"Songti SC", "Noto Serif SC", "STSong", "SimSun", serif'
const NUM = '一二三四五六七八九'
const HONORS = '東南西北中發'
const INK = '#203c39'
const RED = '#a7262c'
const GREEN = '#157250'
const BLUE = '#254a6a'
const SPOTS = [
  [[.5, .5]],
  [[.5, .27], [.5, .73]],
  [[.27, .22], [.5, .5], [.73, .78]],
  [[.29, .28], [.71, .28], [.29, .72], [.71, .72]],
  [[.24, .22], [.76, .22], [.5, .5], [.24, .78], [.76, .78]],
  [[.29, .19], [.71, .19], [.29, .5], [.71, .5], [.29, .81], [.71, .81]],
  [[.2, .16], [.5, .25], [.8, .34], [.29, .61], [.71, .61], [.29, .85], [.71, .85]],
  [[.29, .14], [.71, .14], [.29, .38], [.71, .38], [.29, .62], [.71, .62], [.29, .86], [.71, .86]],
  [[.19, .19], [.5, .19], [.81, .19], [.19, .5], [.5, .5], [.81, .5], [.19, .81], [.5, .81], [.81, .81]],
]

export function gradient(ctx, x1, y1, x2, y2, stops) {
  const paint = ctx.createLinearGradient(x1, y1, x2, y2)
  stops.forEach(([at, color]) => paint.addColorStop(at, color))
  return paint
}
function fill(ctx, x, y, w, h, radius, color) {
  roundRect(ctx, x, y, w, h, radius)
  ctx.fillStyle = color
  ctx.fill()
}
function circle(ctx, x, y, radius, color) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}
function enamel(ctx, word, x, y, size, color, compact = false) {
  const style = { size, font: SERIF, weight: 900 }
  if (compact) return text(ctx, word, x, y, { ...style, color })
  text(ctx, word, x, y + .8, { ...style, color: '#ffffffdd' })
  text(ctx, word, x, y - .45, { ...style, color: '#342b2a' })
  text(ctx, word, x, y, { ...style, color })
  const metrics = ctx.measureText(word)
  if (!metrics.actualBoundingBoxAscent) return
  text(ctx, word, x, y, { ...style, color: gradient(ctx, 0, y - size * .45, 0, y + size * .42,
    [[0, '#12262170'], [.28, '#12262100'], [.7, '#fff0be00'], [1, '#fff0be55']]) })
}

export function tilePigment(kind) {
  if (kind < 9 || kind === 31) return RED
  if (kind < 18 || kind === 33) return BLUE
  return kind < 27 || kind === 32 ? GREEN : INK
}

export function faceGrade(physical) {
  return physical < 45 ? 'compact' : physical > 90 ? 'fine' : 'standard'
}

function drawFace(ctx, kind, x, y, w, h, grade, bird) {
  const compact = grade === 'compact', fine = grade === 'fine'
  if (!compact && kind >= 18 && kind < 27) return bambooFace(ctx, kind - 18, x, y, w, h, bird, fine)
  if (kind < 9) {
    enamel(ctx, NUM[kind], x + w / 2, y + h * .27, w * .55, INK, compact)
    enamel(ctx, '萬', x + w / 2, y + h * .73, w * .64, RED, compact)
  } else if (kind < 18) {
    const n = kind - 9
    const r = w * (n === 0 ? .404 : n < 4 ? .205 : n < 6 ? .18 : .142)
    SPOTS[n].forEach(([sx, sy], i) => {
      const cx = x + sx * w, cy = y + sy * h
      const color = n === 0 ? RED : [BLUE, GREEN, RED][i % 3]
      if (!compact) return rosette(ctx, cx, cy, r, color, n === 0, fine)
      circle(ctx, cx, cy + .55, r * 1.04, '#fff8dc')
      circle(ctx, cx, cy, r, '#283c33')
      circle(ctx, cx, cy, r * .89, color)
      circle(ctx, cx, cy, r * .68, '#e8debc')
      circle(ctx, cx, cy, r * .52, color)
      if (compact && n > 0) return
      const petals = n === 0 ? 12 : 6
      for (let j = 0; j < petals; j++) {
        const a = j / petals * Math.PI * 2
        circle(ctx, cx + Math.cos(a) * r * .34, cy + Math.sin(a) * r * .34, r * .105, '#fff3ce')
      }
      circle(ctx, cx, cy, r * .16, '#fbe4a7')
    })
  } else if (kind < 27) {
    const n = kind - 18
    const sw = w * (n === 0 ? .38 : n < 6 ? .22 : .19)
    const sh = h * (n === 0 ? .76 : n < 6 ? .31 : .213)
    SPOTS[n].forEach(([sx, sy], i) => {
      const cx = x + sx * w, cy = y + sy * h
      const red = n === 0 || (n === 4 && i === 2) || (n === 8 && i % 3 === 1)
      const left = cx - sw / 2
      fill(ctx, left, cy - sh / 2, sw, sh, sw * .45, gradient(ctx, left, 0, left + sw, 0,
        red ? [[0, '#682426'], [.35, '#cd5250'], [.62, '#a82d31'], [1, '#632223']]
          : [[0, '#143d33'], [.35, '#5d9d67'], [.62, '#216949'], [1, '#22433a']]))
      for (const joint of n === 0 ? [-.23, .15, .36] : compact ? [0] : [-.13, .22]) {
        const jy = cy + sh * joint
        fill(ctx, left - .5, jy, sw + 1, Math.max(1, sw * .19), .65, red ? '#842731' : '#245443')
        fill(ctx, left + .5, jy - .6, sw - 1, .7, .35, '#f6e4afaa')
      }
    })
  } else if (kind < 33) {
    enamel(ctx, HONORS[kind - 27], x + w / 2, y + h / 2, w * .82, kind === 31 ? RED : kind === 32 ? GREEN : INK, compact)
  } else {
    const bx = x + w * .19, by = y + h * .17, bw = w * .62, bh = h * .66
    for (const [pad, shade] of [[0, BLUE], [w * .09, '#678f9b']]) {
      roundRect(ctx, bx + pad, by + pad, bw - pad * 2, bh - pad * 2, 3)
      ctx.strokeStyle = shade
      ctx.lineWidth = Math.max(.9, w * (pad ? .028 : .055))
      ctx.stroke()
    }
    if (fine) fret(ctx, bx + 2, by + 2, bw - 4, bh - 4, '#557f96')
    else for (const sx of [.19, .81]) for (const sy of [.17, .83]) circle(ctx, x + w * sx, y + h * sy, w * .042, BLUE)
  }
}

function renderTile(kind, w, h, density, grade, bird) {
  const pad = 10
  const image = document.createElement('canvas')
  image.width = Math.ceil((w + pad * 2) * density)
  image.height = Math.ceil((h + pad * 2) * density)
  const ctx = image.getContext('2d')
  ctx.setTransform(density, 0, 0, density, pad * density, pad * density)
  const fine = grade === 'fine'
  const r = w * .12, depth = h * .105, faceH = h - depth
  ctx.save()
  ctx.shadowColor = '#001811bd'
  ctx.shadowBlur = 5 * density
  ctx.shadowOffsetY = 3.5 * density
  if (fine) {
    ctx.shadowColor = '#00181270'
    ctx.shadowBlur = 7 * density
    fill(ctx, 1, 3, w - 2, h - 3, r, '#124938')
    ctx.shadowColor = '#011912db'
    ctx.shadowBlur = 2.2 * density
  }
  fill(ctx, 0, depth, w, h - depth, r, '#113c31')
  ctx.restore()
  fill(ctx, 0, depth, w, h - depth, r, gradient(ctx, w * .12, 0, w, h, [
    [0, '#a0d0a8'], [.62, '#377f60'], [.83, '#60ac7c'], [1, '#154739'],
  ]))
  fill(ctx, 1, h - depth * .75, w - 2, depth * .44, r * .4, '#72b58d9c')
  if (fine) {
    grain(ctx, w, depth, h - depth, .4, true)
    fill(ctx, 1, h - 2.1, w - 2, 1.2, .6, '#042a23ae')
  }
  const back = kind < 0
  fill(ctx, 0, 0, w, faceH, r, gradient(ctx, 0, 0, w * .4, faceH, back
    ? [[0, '#cff0a9'], [.28, '#5aa880'], [1, '#205542']]
    : [[0, '#ffffff'], [.26, '#e4d5af'], [.65, '#c4ac7b'], [1, '#b59863']]))
  const rim = Math.max(1.1, w * .037)
  fill(ctx, rim, rim, w - rim * 2, faceH - rim * 2, r - rim * .65, gradient(ctx, 0, 0, w * .52, faceH, back
    ? [[0, '#4e9773'], [.42, '#22654e'], [1, '#12392e']]
    : [[0, '#fffefa'], [.35, '#fffaeb'], [.75, '#f2e8cd'], [1, '#e1cea3']]))
  fill(ctx, w * .19, rim * .7, w * .62, .9, .5, '#ffffffb8')
  if (fine) {
    grain(ctx, w, faceH, 0, rim, back)
    roundRect(ctx, rim + .35, rim + .35, w - rim * 2 - .7, faceH - rim * 2 - .7, r * .7)
    ctx.strokeStyle = gradient(ctx, 0, rim, w, faceH, [[0, '#fffdf1e0'], [.39, '#fff9e346'], [1, '#69523562']])
    ctx.lineWidth = 1 / density
    ctx.stroke()
    if (back) fret(ctx, w * .16, faceH * .15, w * .68, faceH * .7, '#d6ab5d')
  }
  if (back) {
    const cx = w / 2, cy = faceH / 2
    circle(ctx, cx, cy, w * .29, '#143d31')
    circle(ctx, cx, cy, w * .26, '#c2a769')
    circle(ctx, cx, cy, w * .23, '#215743')
    enamel(ctx, '連', cx, cy, w * .34, '#ffe4a3')
  } else {
    const pips = kind >= 9 && kind < 27
    const inset = pips ? .055 : .11
    drawFace(ctx, kind, w * inset, faceH * inset, w * (1 - 2 * inset), faceH * (1 - 2 * inset), grade, bird)
  }
  return { image, pad, density }
}

export function tilePainter(w, h) {
  const cache = new Map()
  const queue = new Set()
  let ratio = 1, grade = 'standard', bird, revision = 0
  function paint(ctx, kind, x, y, { scale = 1, flip = 1, alpha = 1, glow = 0, error = false, flash = 0 } = {}) {
    if (!cache.has(kind)) cache.set(kind, renderTile(kind, w, h, 1, grade === 'compact' ? grade : 'standard'))
    const { image, pad, density } = cache.get(kind)
    if (cache.get(kind).revision !== revision) queue.add(kind)
    ctx.save()
    ctx.globalAlpha = unit(alpha)
    ctx.translate(x + w / 2, y + h / 2)
    ctx.scale(scale * flip, scale)
    ctx.drawImage(image, -w / 2 - pad, -h / 2 - pad, image.width / density, image.height / density)
    if (flash > 0) {
      roundRect(ctx, -w / 2, -h / 2, w, h * .895, w * .12)
      ctx.save()
      ctx.globalAlpha *= flash
      ctx.shadowColor = '#ffd873'
      ctx.shadowBlur = 13
      ctx.fillStyle = '#fff7ce'
      ctx.fill()
      ctx.restore()
    }
    if (glow > 0) {
      roundRect(ctx, -w / 2 + 1, -h / 2 + 1, w - 2, h * .895 - 2, w * .11)
      ctx.globalAlpha *= glow
      ctx.shadowColor = error ? '#ff514a' : '#ffbb4e'
      ctx.shadowBlur = 12
      ctx.lineWidth = 2.2
      ctx.strokeStyle = error ? '#ff7965' : '#ffdf82'
      ctx.stroke()
    }
    ctx.restore()
  }
  paint.configure = (next, physical, sprite) => {
    const tier = faceGrade(physical)
    if (next === ratio && grade === tier && bird === sprite) return
    ratio = next
    grade = tier
    bird = sprite
    revision++
    for (const kind of cache.keys()) queue.add(kind)
  }
  paint.prepare = () => {
    for (const kind of queue) {
      const previous = cache.get(kind)
      const tile = renderTile(kind, w, h, ratio, grade, bird)
      tile.revision = revision
      cache.set(kind, tile)
      previous.image.width = previous.image.height = 0
      queue.delete(kind)
      return true
    }
    return false
  }
  paint.pending = () => queue.size > 0
  paint.stats = () => ({
    density: ratio, grade, ready: [...cache.values()].filter((tile) => tile.revision === revision).length,
    total: cache.size, pending: queue.size,
  })
  paint.destroy = () => {
    for (const { image } of cache.values()) image.width = image.height = 0
    cache.clear()
    queue.clear()
  }
  return paint

}

function fitScene(ctx, image, w, h) {
  const iw = image.naturalWidth, ih = image.naturalHeight
  // 原图两盏灯笼贴边，从灯笼中线镜补边缘，保住完整轮廓。
  const center = iw * .035
  const edge = Math.round(w * .073)
  const sw = iw - center * 2
  const sourceEdge = edge * sw / (w - 2 * edge)
  const top = Math.round(ih * .24), bottom = Math.round(ih * .2)
  const sy = [0, top, ih - bottom, ih]
  const dy = [0, Math.round(top * w / iw), h - Math.round(bottom * w / iw), h]
  for (let i = 0; i < 3; i++) {
    const srcH = sy[i + 1] - sy[i], dstH = dy[i + 1] - dy[i]
    ctx.drawImage(image, center, sy[i], sw, srcH, edge, dy[i], w - 2 * edge, dstH)
    ctx.save()
    ctx.translate(edge, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(image, center, sy[i], sourceEdge, srcH, 0, dy[i], edge, dstH)
    ctx.restore()
    ctx.save()
    ctx.translate(w - edge, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(image, iw - center - sourceEdge, sy[i], sourceEdge, srcH, -edge, dy[i], edge, dstH)
    ctx.restore()
  }
}

export function scenePainter(w, h, density = 1, wide = false, image) {
  const scene = document.createElement('canvas')
  const dpr = Math.min(density, 4096 / Math.max(w, h))
  scene.width = Math.min(4096, Math.ceil(w * dpr))
  scene.height = Math.min(4096, Math.ceil(h * dpr))
  const ctx = scene.getContext('2d')
  ctx.scale(dpr, dpr)
  function update(image) {
    if (image) {
      ctx.fillStyle = '#102d24'
      ctx.fillRect(0, 0, w, h)
      if (wide) {
        const sw = image.naturalWidth, sh = image.naturalHeight
        const aspect = w / h
        const cropH = Math.min(sh, sw / Math.min(aspect, 1.83))
        const y = (sh - cropH) * .32
        const naturalWidth = sw * h / cropH
        if (naturalWidth >= w) {
          const cropW = w * cropH / h
          ctx.drawImage(image, (sw - cropW) / 2, y, cropW, cropH, 0, 0, w, h)
        } else {
          // 超宽屏仅延展无图案的中央锦缎，灯笼和牡丹保持比例。
          const srcEdge = sw * .27, edge = Math.round(naturalWidth * .27)
          ctx.drawImage(image, 0, y, srcEdge, cropH, 0, 0, edge, h)
          ctx.drawImage(image, srcEdge, y, sw - srcEdge * 2, cropH, edge, 0, w - edge * 2, h)
          ctx.drawImage(image, sw - srcEdge, y, srcEdge, cropH, w - edge, 0, edge, h)
        }
      } else fitScene(ctx, image, w, h)
    } else {
      ctx.fillStyle = gradient(ctx, 0, 0, w, h, [[0, '#102d27'], [.47, '#225342'], [1, '#102b25']])
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = '#92ac7440'
      ctx.lineWidth = .65
      for (let y = -36; y < h + 40; y += 15) for (let x = -24; x < w + 25; x += 24) {
        ctx.beginPath()
        ctx.ellipse(x + (y % 2 ? 12 : 0), y, 17, 8, 0, Math.PI, Math.PI * 2)
        ctx.stroke()
      }
      for (const x of wide ? [w * .083, w * .917] : [45, w - 45]) {
        fill(ctx, x - 17, 15, 34, 35, 11, gradient(ctx, x - 17, 0, x + 17, 0,
          [[0, '#602323'], [.48, '#ba4838'], [1, '#602323']]))
        fill(ctx, x - 10, 13, 20, 4, 2, '#b48d4e')
        fill(ctx, x - 10, 48, 20, 4, 2, '#b48d4e')
        fill(ctx, x - 1, 51, 2, 10, 1, '#bd8c4b')
      }
    }
    const vignette = ctx.createRadialGradient(w / 2, h * .48, w * .26, w / 2, h * .48, h * .61)
    vignette.addColorStop(0, '#102b210a')
    vignette.addColorStop(1, '#0317104d')
    ctx.fillStyle = vignette
    ctx.fillRect(0, 0, w, h)
    for (const [inset, alpha] of (wide ? [] : [[5, '65'], [9, '38']])) {
      const edge = snapLine(inset, dpr)
      roundRect(ctx, edge, edge, w - edge * 2, h - edge * 2, 17 - inset)
      ctx.strokeStyle = '#efbd72' + alpha
      ctx.lineWidth = 1 / dpr
      ctx.stroke()
    }
  }
  update(image)
  const glows = document.createElement('canvas')
  glows.width = glows.height = Math.ceil(144 * dpr)
  const g = glows.getContext('2d')
  g.scale(dpr, dpr)
  const halo = g.createRadialGradient(72, 72, 4, 72, 72, 72)
  halo.addColorStop(0, '#ffbb6885')
  halo.addColorStop(.38, '#ed954536')
  halo.addColorStop(1, '#ee833500')
  g.fillStyle = halo
  g.fillRect(0, 0, 144, 144)
  function ambient(canvas, now, displayWidth, dirty) {
    canvas.save()
    if (dirty) for (const box of dirty.splice(0)) canvas.clearRect(...box)
    const lx = Math.min(displayWidth, h * 1.83) * .083
    const lamps = wide ? [lx, displayWidth - lx] : [w * .073, w * .927]
    for (const [i, x] of lamps.entries()) {
      const box = [x - 59, wide ? 50 : -27, 118, 118]
      canvas.globalAlpha = .48 + Math.sin(now / 720 + i * 1.5) * .21
      canvas.drawImage(glows, ...box)
      dirty?.push([box[0] - 1, box[1] - 1, 120, 120])
    }
    for (let i = 0; i < 14; i++) {
      const x = 15 + ((i * 83.2 + Math.sin(now / 1900 + i) * 11) % (displayWidth - 30))
      if (wide && Math.abs(x - displayWidth / 2) < 228) continue
      const y = (h + i * 63 - (now * (.005 + i % 3 * .002)) % h) % h
      canvas.globalAlpha = .16 + .22 * (.5 + .5 * Math.sin(now / 410 + i * 3))
      circle(canvas, x, y, i % 4 ? .85 : 1.45, '#ffe4a1')
      dirty?.push([x - 3, y - 3, 6, 6])
    }
    canvas.restore()
  }
  return {
    update, ambient,
    destroy() { scene.width = scene.height = glows.width = glows.height = 0 },
    draw(canvas, now, animated, displayWidth = w) {
      canvas.drawImage(scene, 0, 0, displayWidth, h)
      if (animated) ambient(canvas, now, displayWidth)
    },
  }

}

// 光束、光晕各烘焙一次，结算停留时只旋转贴图。
export function finaleLight(density = 1) {
  function beamSprite(count, width, angle, color) {
    const size = 512, mid = size / 2
    const image = document.createElement('canvas')
    image.width = image.height = Math.ceil(size * density)
    const ctx = image.getContext('2d')
    ctx.scale(density, density)
    ctx.translate(mid, mid)
    ctx.fillStyle = color
    for (let i = 0; i < count; i++) {
      ctx.save()
      ctx.rotate(angle + i * Math.PI * 2 / count)
      const length = mid
      const beamWidth = width * (i % 2 ? .76 : 1)
      // 多层逐渐收窄，在横向形成柔边；径向蒙版再将末端化入透明。
      for (let layer = 0; layer < 14; layer++) {
        const half = beamWidth * (1 - layer / 14)
        ctx.globalAlpha = .024 + layer * .001
        ctx.beginPath()
        ctx.moveTo(-12, -1)
        ctx.quadraticCurveTo(length * .48, -half * .29, length, -half)
        ctx.lineTo(length, half)
        ctx.quadraticCurveTo(length * .48, half * .29, -12, 1)
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()
    }
    ctx.globalCompositeOperation = 'destination-in'
    const mask = ctx.createRadialGradient(0, 0, 0, 0, 0, mid)
    mask.addColorStop(0, '#ffffff14')
    mask.addColorStop(.18, '#ffffffee')
    mask.addColorStop(.43, '#ffffffae')
    mask.addColorStop(.71, '#ffffff47')
    mask.addColorStop(.87, '#ffffff10')
    mask.addColorStop(.99, '#ffffff00')
    ctx.fillStyle = mask
    ctx.fillRect(-mid, -mid, size, size)
    return image
  }

  function haloSprite(stops) {
    const image = document.createElement('canvas')
    image.width = image.height = Math.ceil(160 * density)
    const ctx = image.getContext('2d')
    ctx.scale(density, density)
    const halo = ctx.createRadialGradient(80, 80, 0, 80, 80, 80)
    for (const [stop, color] of stops) halo.addColorStop(stop, color)
    ctx.fillStyle = halo
    ctx.fillRect(0, 0, 160, 160)
    return image
  }

  let broad, narrow, glow, backdrop
  const work = [
    () => { glow = haloSprite([[0, '#ffe0a899'], [.24, '#ffca5d5a'], [.62, '#edaa3f16'], [1, '#edaa3f00']]) },
    () => { backdrop = haloSprite([[0, '#03120ff2'], [.52, '#071c16e8'], [.76, '#071c1672'], [1, '#071c1600']]) },
    () => { broad = beamSprite(10, 56, .35, '#ffca6e') },
    () => { narrow = beamSprite(13, 27, .08, '#ffeab0') },
  ]

  return {
    density,
    get pending() { return work.length > 0 },
    prepare() { work.shift()?.() },
    destroy() {
      for (const image of [broad, narrow, glow, backdrop]) if (image) image.width = image.height = 0
      work.length = 0
    },
    draw(ctx, x, y, age, opacity) {
      ctx.save()
      ctx.translate(x, y)
      ctx.globalAlpha = opacity * .58
      if (glow) ctx.drawImage(glow, -116, -108, 232, 216)
      for (const [image, angle, radius, strength] of [[broad, age / 9800, 284, .62], [narrow, -age / 14800, 248, .66]]) {
        ctx.save()
        ctx.rotate(angle)
        ctx.globalAlpha = opacity * strength
        if (image) ctx.drawImage(image, -radius, -radius, radius * 2, radius * 2)
        ctx.restore()
      }
      ctx.restore()
    },
    backdrop(ctx, x, y, scale, opacity) {
      const w = 155 * scale, h = 83 * scale
      ctx.save()
      ctx.globalAlpha = opacity
      if (backdrop) ctx.drawImage(backdrop, x - w, y - h * .73, w * 2, h * 2)
      ctx.restore()
    },
  }
}
