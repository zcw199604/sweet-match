import { LEVELS } from '../suika-core.js'
import { drawCover } from './assets.js'
import { roundRect, text } from './kit.js'

export const PAL = [
  ['#e0204c', '#ff8aa0', '#8f0f2b'], ['#ff5a5a', '#ffb0a8', '#b72424'], ['#9b6bff', '#d0b8ff', '#5a30b8'],
  ['#ffb02e', '#ffdc8c', '#c27a08'], ['#ff6b2c', '#ffa87c', '#b83c0a'], ['#ea4a51', '#ffa49e', '#ae263a'],
  ['#f0e65a', '#faf4a8', '#a89d1c'], ['#ffa9c0', '#ffd8e4', '#d05c80'], ['#ffd23d', '#fff0a2', '#bf8f00'],
  ['#a8ec9a', '#defad4', '#5aa84a'], ['#3fbf5a', '#92e6a4', '#1a7a34']
];
const LEAF = '#4fcf62';
const STEM = '#6b4a2b';

function trim(ctx, level, r) {
  const stem = (len, lean = 0.3) => {
    ctx.lineCap = 'round';
    ctx.strokeStyle = STEM;
    ctx.lineWidth = Math.max(1.5, r * 0.09);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.92);
    ctx.quadraticCurveTo(r * lean * 0.3, -r - len * 0.5, r * lean, -r - len);
    ctx.stroke();
  };
  const leaf = (x, y, w, h, turn) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.fillStyle = LEAF;
    ctx.beginPath();
    ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  const inside = (draw) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
    ctx.clip();
    draw();
    ctx.restore();
  };
  switch (level) {
    case 0: stem(r * 0.8, 0.45); leaf(r * 0.55, -r * 1.55, r * 0.34, r * 0.16, -0.5); break;
    case 1:
      inside(() => {
        ctx.fillStyle = '#ffe9a0';
        for (const [sx, sy] of [[-0.45, -0.1], [0.45, -0.1], [0, 0.05], [-0.28, 0.4], [0.28, 0.4], [0, 0.62], [-0.6, 0.3], [0.6, 0.3]]) {
          ctx.beginPath();
          ctx.ellipse(sx * r, sy * r, r * 0.07, r * 0.11, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      for (const a of [-0.9, -0.3, 0.3, 0.9]) leaf(Math.sin(a) * r * 0.45, -r * 0.95, r * 0.26, r * 0.11, a * 1.2);
      break;
    case 2:
      inside(() => {
        ctx.fillStyle = '#ffffff22';
        for (let row = 0; row < 4; row += 1) for (let col = 0; col <= row; col += 1) {
          ctx.beginPath();
          ctx.arc((col - row / 2) * r * 0.5, -r * 0.45 + row * r * 0.45, r * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      stem(r * 0.5, 0.2); leaf(r * 0.3, -r * 1.2, r * 0.3, r * 0.14, -0.3);
      break;
    case 3:
      inside(() => {
        ctx.strokeStyle = '#ffffff30';
        ctx.lineWidth = Math.max(1, r * 0.04);
        for (let a = 0; a < 6; a += 1) { ctx.beginPath(); ctx.moveTo(0, -r * 0.78); ctx.quadraticCurveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.3, 0, r); ctx.stroke(); }
      });
      leaf(r * 0.3, -r * 1.02, r * 0.3, r * 0.13, -0.4);
      break;
    case 4:
      for (const a of [-1.15, -0.4, 0.4, 1.15]) leaf(Math.sin(a) * r * 0.36, -r * 0.9 + Math.abs(a) * r * 0.06, r * 0.3, r * 0.12, a * 0.9);
      break;
    case 5: stem(r * 0.45, 0.2); leaf(r * 0.42, -r * 1.2, r * 0.36, r * 0.15, -0.5); break;
    case 6:
      inside(() => {
        ctx.fillStyle = '#8a7a1c55';
        for (const [sx, sy] of [[-0.5, 0.1], [0.4, -0.05], [-0.1, 0.45], [0.5, 0.5], [-0.55, 0.55], [0.05, -0.3]]) { ctx.beginPath(); ctx.arc(sx * r, sy * r, r * 0.035, 0, Math.PI * 2); ctx.fill(); }
      });
      stem(r * 0.45, 0.25); leaf(r * 0.38, -r * 1.2, r * 0.3, r * 0.13, -0.5);
      break;
    case 7:
      inside(() => {
        ctx.strokeStyle = '#d05c8055';
        ctx.lineWidth = Math.max(1.5, r * 0.05);
        ctx.beginPath(); ctx.arc(r * 0.95, 0, r * 0.95, Math.PI * 0.62, Math.PI * 1.38); ctx.stroke();
      });
      leaf(r * 0.28, -r * 0.98, r * 0.3, r * 0.13, -0.4); leaf(-r * 0.12, -r * 0.98, r * 0.24, r * 0.11, 0.5);
      break;
    case 8:
      inside(() => {
        ctx.strokeStyle = '#bf8f0066';
        ctx.lineWidth = Math.max(1.2, r * 0.04);
        for (let k = -4; k <= 4; k += 1) {
          ctx.beginPath(); ctx.moveTo(k * r * 0.3 - r, -r); ctx.lineTo(k * r * 0.3 + r, r); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(k * r * 0.3 + r, -r); ctx.lineTo(k * r * 0.3 - r, r); ctx.stroke();
        }
      });
      ctx.fillStyle = '#3fc45a';
      for (const [dx, h, lean] of [[-0.38, 0.55, -0.3], [-0.14, 0.75, -0.1], [0.12, 0.7, 0.12], [0.36, 0.5, 0.32]]) {
        ctx.beginPath(); ctx.moveTo(dx * r - r * 0.12, -r * 0.92); ctx.quadraticCurveTo(dx * r + lean * r * 0.5, -r * (0.92 + h * 0.6), dx * r + lean * r, -r * (0.92 + h)); ctx.quadraticCurveTo(dx * r + r * 0.05, -r * 0.95, dx * r + r * 0.14, -r * 0.92); ctx.fill();
      }
      break;
    case 9:
      inside(() => {
        ctx.strokeStyle = '#ffffff3d';
        ctx.lineWidth = Math.max(1, r * 0.035);
        for (let k = -4; k <= 4; k += 1) {
          ctx.beginPath(); ctx.moveTo(k * r * 0.3, -r); ctx.quadraticCurveTo(k * r * 0.36, 0, k * r * 0.3, r); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-r, k * r * 0.3); ctx.quadraticCurveTo(0, k * r * 0.36, r, k * r * 0.3); ctx.stroke();
        }
      });
      stem(r * 0.28, 0.15);
      break;
    default:
      inside(() => {
        ctx.strokeStyle = '#176a2e99';
        ctx.lineWidth = r * 0.12;
        for (const k of [-0.62, -0.31, 0, 0.31, 0.62]) { ctx.beginPath(); ctx.moveTo(k * r * 0.7, -r); ctx.quadraticCurveTo(k * r * 1.5, 0, k * r * 0.7, r); ctx.stroke(); }
      });
  }
}

function fallback(ctx, x, y, level, { scale = 1, alpha = 1, squash = 0 } = {}) {
  const [base, light, dark] = PAL[level];
  const r = LEVELS[level].r;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(scale * (1 + squash), scale * (1 - squash));
  ctx.beginPath();
  ctx.arc(0, r * 0.07, r, 0, Math.PI * 2);
  ctx.fillStyle = dark;
  ctx.fill();
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  g.addColorStop(0, light);
  g.addColorStop(0.35, base);
  g.addColorStop(1, dark);
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  trim(ctx, level, r);
  ctx.lineWidth = Math.max(1.2, r * 0.05);
  ctx.strokeStyle = '#ffffff66';
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff55';
  ctx.beginPath();
  ctx.ellipse(-r * 0.4, -r * 0.5, r * 0.2, r * 0.12, -0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function face(ctx, r) {
  const eye = Math.max(1.5, r * 0.085);
  ctx.fillStyle = '#2a1636';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * r * 0.28, r * 0.04, eye, eye * 1.25, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.28 + eye * 0.3, r * 0.04 - eye * 0.4, eye * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#2a1636';
  ctx.lineWidth = Math.max(1.1, r * 0.05);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, r * 0.2, r * 0.13, 0.2, Math.PI - 0.2);
  ctx.stroke();
  if (r >= 24) {
    ctx.fillStyle = '#ff5d8040';
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(side * r * 0.5, r * 0.26, r * 0.12, r * 0.07, 0, 0, Math.PI * 2); ctx.fill(); }
  }
}


export const FRUITS = ['cherry', 'strawberry', 'grape', 'orange', 'persimmon', 'apple', 'pear', 'peach', 'pineapple', 'melon', 'watermelon']
const INK = '#17475a'
const FOAM = '#efffff'

export function fruitPainter(sprites, loadLarge) {
  let ratio = 0, pixelRatio = 0, desktop = false
  const cache = []
  const reset = () => {
    for (const item of cache) if (item) item.canvas.width = item.canvas.height = 0
    cache.length = 0
  }
  function configure(density, pixels, largeEnabled) {
    pixelRatio = pixels
    desktop = largeEnabled
    if (density === ratio) return
    ratio = density
    reset()
  }
  function paint(ctx, level, x, y, { size = 1, angle = 0, squash = 0, alpha = 1, afraid = false } = {}) {
    const { r } = LEVELS[level]
    const base = sprites[level]?.[384]
    const needsLarge = desktop && r / (base?.body.r ?? 150) * size * pixelRatio > 1
    if (needsLarge) loadLarge(level)
    const asset = (needsLarge ? sprites[level]?.[768] : base) ?? base ?? sprites[level]?.[768]
    const factor = asset ? r / asset.body.r : 0
    ctx.save()
    ctx.globalAlpha *= alpha
    ctx.translate(x, y)
    ctx.scale(size * (1 + squash), size * (1 - squash))
    // 小脸不跟着果皮倒转；有表情的贴图只做小幅侧倾。
    if (asset) {
      ctx.rotate(Math.sin(angle) * .35)
      const { image, body, cell } = asset
      ctx.drawImage(image, -body.x * factor, -body.y * factor, cell * factor, cell * factor)
      ctx.rotate(-Math.sin(angle) * .35)
    } else {
      const baked = cache[level] ??= bake(level, r)
      ctx.rotate(angle)
      ctx.drawImage(baked.canvas, -baked.mid, -baked.mid, baked.mid * 2, baked.mid * 2)
      ctx.rotate(-angle)
      face(ctx, r)
    }
    if (afraid) {
      ctx.fillStyle = '#9cefff'
      ctx.strokeStyle = '#216d9a'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(r * .61, -r * .63)
      ctx.bezierCurveTo(r * .88, -r * .39, r * .88, -r * .22, r * .67, -r * .19)
      ctx.bezierCurveTo(r * .45, -r * .22, r * .48, -r * .43, r * .61, -r * .63)
      ctx.fill()
      ctx.stroke()
    }
    ctx.restore()
  }
  function preview(ctx, level, x, y, extent) {
    const asset = sprites[level]?.[384] ?? sprites[level]?.[768]
    if (asset) {
      // 图集以整图裁边居中，预览按这套几何摆放，避免果柄侵入标签。
      ctx.drawImage(asset.image, x - extent / 2, y - extent / 2, extent, extent)
    } else {
      paint(ctx, level, x, y + extent * .07, { size: extent * .31 / LEVELS[level].r })
    }
  }

  function bake(level, r) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = Math.ceil(r * 4 * ratio / 2) * 2
    const c = canvas.getContext('2d')
    c.setTransform(ratio, 0, 0, ratio, canvas.width / 2, canvas.height / 2)
    fallback(c, 0, 0, level)
    if (r * ratio >= 43) {
      // 大图补同方向的细高光，让轮廓在亮背景上也读得清。
      c.strokeStyle = '#fff8'
      c.lineWidth = .95
      c.beginPath()
      c.arc(0, 0, r * .85, 3.9, 4.62)
      c.stroke()
    }
    return { canvas, mid: canvas.width / (2 * ratio) }
  }
  return { configure, paint, preview, destroy: reset }
}

function gradient(ctx, x, y, x2, y2, stops) {
  const g = ctx.createLinearGradient(x, y, x2, y2)
  for (const [offset, color] of stops) g.addColorStop(offset, color)
  return g
}

function plate(ctx, x, y, w, h, r, fill, line) {
  roundRect(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
  if (line) {
    ctx.strokeStyle = line
    ctx.lineWidth = 1
    ctx.stroke()
  }
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI)
  ctx.fillStyle = fill
  ctx.fill()
}

export function beach(ctx, w, h, image) {
  ctx.fillStyle = gradient(ctx, 0, 0, 0, h, [[0, '#60ceed'], [.39, '#c8f7ef'], [.45, '#3cc4c6'], [.72, '#afe9df'], [.77, '#fae3b3'], [1, '#edbd86']])
  ctx.fillRect(0, 0, w, h)
  if (image) {
    drawCover(ctx, image, w, h)
  } else {
    for (const [x, y, s] of [[.13, .15, .8], [.8, .11, 1], [.63, .27, .55]]) {
      for (let i = 0; i < 4; i++) ellipse(ctx, x * w + i * 19 * s, y * h - Math.sin(i) * 8 * s, 27 * s, 10 * s, '#fff9')
    }
    for (let i = 0; i < 7; i++) {
      const y = h * (.66 + i * .016)
      ctx.strokeStyle = i % 2 ? '#fff6' : '#ffffffa8'
      ctx.lineWidth = i === 6 ? 3 : 1.5
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(w * .24, y - 38, w * .72, y + 19, w, y - 11)
      ctx.stroke()
    }
  }
  ctx.fillStyle = gradient(ctx, 0, 0, 0, h, [[0, '#e3f8ff1a'], [.42, '#ffffff00'], [1, '#8c3d2917']])
  ctx.fillRect(0, 0, w, h)
}

export function glassBack(ctx, world) {
  const { left, right, top, floor } = world
  const w = right - left
  ellipse(ctx, (left + right) / 2, floor + 13, w * .55, 19, '#215c6760')
  plate(ctx, left - 14, floor - 1, w + 28, 19, 8, gradient(ctx, 0, floor, 0, floor + 18, [[0, '#d7fff5'], [.35, '#75bcc5'], [.77, '#1c728a'], [1, '#a5e3dc']]), '#eafbf8')
  plate(ctx, left - 8, top, w + 16, floor - top + 6, 12, gradient(ctx, 0, top, 0, floor, [[0, '#e1fbff36'], [.38, '#edfff66e'], [1, '#0f779ba1']]), '#f0ffffa1')
  plate(ctx, left, top + 4, w, floor - top - 5, 10, gradient(ctx, left, 0, right, 0, [[0, '#4ba8b96c'], [.07, '#cafdf784'], [.25, '#eafff957'], [.72, '#d3fff467'], [1, '#1c7fa16b']]))
  ellipse(ctx, (left + right) / 2, top, w / 2 + 7, 8, '#e7fffb63')
  ctx.save()
  roundRect(ctx, left + 1, top, w - 2, floor - top, 10)
  ctx.clip()
  // 宽斜反光只放在背板，水果仍保留清晰轮廓。
  for (const [x, size] of [[left - 11, 32], [left + 36, 12], [right - 53, 16]]) {
    ctx.fillStyle = '#ffffff36'
    ctx.beginPath()
    ctx.moveTo(x, top)
    ctx.lineTo(x + size, top)
    ctx.lineTo(x + size + 84, floor)
    ctx.lineTo(x + 84, floor)
    ctx.fill()
  }
  ctx.restore()
}

export function glassFront(ctx, world) {
  const { left, right, top, floor } = world
  ctx.lineCap = 'round'
  for (const [offset, width, color] of [[5, 9, '#417f9573'], [6, 5, '#95eeebca'], [8, 1.8, '#f5fff4ed'], [2, 1, '#f4ffffdc']]) {
    ctx.beginPath()
    ctx.moveTo(left - offset, top)
    ctx.lineTo(left - offset, floor - 6)
    ctx.quadraticCurveTo(left - offset, floor + 3, left + 7, floor + 3)
    ctx.lineTo(right - 7, floor + 3)
    ctx.quadraticCurveTo(right + offset, floor + 3, right + offset, floor - 6)
    ctx.lineTo(right + offset, top)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.ellipse((left + right) / 2, top, (right - left) / 2 + 7, 8, 0, 0, Math.PI)
  ctx.strokeStyle = '#f3ffffb0'
  ctx.lineWidth = 2
  ctx.stroke()
}

function cabinet(ctx, x, y, w, h) {
  plate(ctx, x, y + 4, w, h, 16, '#22617969')
  plate(ctx, x, y, w, h, 16, gradient(ctx, 0, y, 0, y + h, [[0, '#fafff4'], [.45, '#f0fff6'], [1, '#cceee8']]), '#fff')
  plate(ctx, x + 4, y + 4, w - 8, h - 8, 12, '#e8fff24d', '#82c7cb')
}

function headings(ctx, x, y, label, value, wide, color = INK) {
  text(ctx, label, x, y, { size: wide ? 14 : 12, color: INK })
  text(ctx, value, x, y + (wide ? 29 : 20), { size: wide ? 28 : 19, color, weight: 900 })
}

export function suikaHud(ctx, g, state, best, fruit, mergedTop) {
  if (g.wide) {
    const { left, right, panel } = g
    const a = left + panel / 2
    const b = right + panel / 2
    cabinet(ctx, left, 180, panel, 221)
    text(ctx, '夏 日 海 滩', a, 207, { size: 12, color: '#1c6d78' })
    headings(ctx, a, 243, '本局分数', state.score, true, '#bc3653')
    headings(ctx, a, 303, '本机最高', best, true)
    if (state.watermelons > 0) {
      text(ctx, '双西瓜相遇', a, 365, { size: 11, color: '#246071' })
      text(ctx, '会一起消失', a, 379, { size: 11, color: '#246071' })
    }
    cabinet(ctx, right, 131, panel, 336)
    text(ctx, '下一个', b, 157, { size: 14, color: INK })
    fruit.preview(ctx, state.next, b, 200, 50)
    text(ctx, LEVELS[state.next].name, b, 237, { size: 11, color: INK })
    text(ctx, '水果进化', b, 267, { size: 14, color: INK })
    const cy = 373
    const ring = panel * .414
    ctx.beginPath()
    ctx.arc(b, cy, ring, 0, Math.PI * 2)
    ctx.lineWidth = 1.5
    ctx.strokeStyle = '#66b8b9'
    ctx.stroke()
    for (let i = 0; i < LEVELS.length; i++) {
      const a = (i / LEVELS.length - .25) * Math.PI * 2
      const x = b + Math.cos(a) * ring, y = cy + Math.sin(a) * ring
      const r = panel * (.035 + i * .005)
      if (mergedTop === i) {
        ellipse(ctx, x, y, r + 4.8, r + 4.8, '#e86253')
        ellipse(ctx, x, y, r + 3, r + 3, '#fff4bc')
      } else ellipse(ctx, x, y, r + 2, r + 2, '#f4fff3')
      fruit.paint(ctx, i, x, y, { size: r / LEVELS[i].r })
    }
    text(ctx, '已达最高', b, cy - 9, { size: 11, color: INK })
    text(ctx, mergedTop == null ? '待合成' : LEVELS[mergedTop].name, b, cy + 9, { size: 14, color: '#9d3a52', weight: 850 })
  } else {
    const dy = g.height - 624
    ctx.save()
    ctx.translate(g.x, 0)
    cabinet(ctx, 15, 9, 330, 55)
    headings(ctx, 71, 25, '本局分数', state.score, false, '#bc3653')
    headings(ctx, 175, 25, '本机最高', best, false)
    text(ctx, '下一个', 249, 37, { size: 11, color: INK })
    fruit.preview(ctx, state.next, 300, 37, 36)
    ctx.translate(0, dy)
    cabinet(ctx, 15, 567, 330, 46)
    const won = state.watermelons > 0
    if (won) text(ctx, '双西瓜相遇会一起消失', 180, 605, { size: 10, color: INK })
    else {
      text(ctx, '水果进化', 56, 584, { size: 10, color: INK })
      text(ctx, '由小到大', 56, 600, { size: 9, color: '#246071' })
    }
    const y = won ? 583 : 592
    ctx.fillStyle = '#7ac6cc'
    ctx.fillRect(won ? 43 : 92, y + 2, won ? 273 : 232, 1)
    for (let i = 0; i < LEVELS.length; i++) {
      fruit.paint(ctx, i, won ? 48 + i * 26.4 : 99 + i * 22.3, y, { size: (5.4 + i * .37) / LEVELS[i].r })
    }
    ctx.restore()
  }
}

export function bubble(ctx, x, y, r, fill, alpha = 1) {
  ctx.save()
  ctx.globalAlpha *= alpha
  ellipse(ctx, x, y, r, r, fill)
  ctx.strokeStyle = FOAM
  ctx.lineWidth = Math.max(1, r * .045)
  ctx.stroke()
  ellipse(ctx, x - r * .32, y - r * .35, r * .23, r * .11, FOAM)
  ctx.restore()
}
