/** 3D 办公室用到的 canvas 贴图：全部现场绘制，不依赖图片素材。 */

export const SERIF = '"Noto Serif SC", "Songti SC", "STSong", "SimSun", serif'
export const SANS = '"PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif'

export type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void

export function makeCanvas(w: number, h: number, paint: Paint): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  if (g) paint(g, w, h)
  return c
}

/** 可重复的伪随机，保证每次进页面的墙面斑点一致。 */
function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, rgb: string, alpha: number, seed: number) {
  const r = seeded(seed)
  for (let i = 0; i < n; i += 1) {
    g.fillStyle = `rgba(${rgb},${(r() * alpha).toFixed(3)})`
    g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3)
  }
}

export const paintWall: Paint = (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, '#e6dcc6')
  grad.addColorStop(0.62, '#dccfb4')
  grad.addColorStop(0.62, '#7d8f86')
  grad.addColorStop(1, '#6a7b73')
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#5b6a63'
  g.fillRect(0, h * 0.62 - 3, w, 6)
  speckle(g, w, h, 2600, '90,70,40', 0.08, 7)
}

export const paintPartition: Paint = (g, w, h) => {
  g.fillStyle = '#5f7280'
  g.fillRect(0, 0, w, h)
  const r = seeded(11)
  for (let y = 0; y < h; y += 2) {
    g.fillStyle = `rgba(255,255,255,${(r() * 0.05).toFixed(3)})`
    g.fillRect(0, y, w, 1)
  }
  g.fillStyle = '#4b5b66'
  g.fillRect(0, 0, w, 10)
  g.fillRect(0, h - 10, w, 10)
}

export const paintFloor: Paint = (g, w, h) => {
  g.fillStyle = '#7b6d5c'
  g.fillRect(0, 0, w, h)
  const step = w / 4
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      g.fillStyle = (x + y) % 2 === 0 ? '#857663' : '#76685a'
      g.fillRect(x * step + 1, y * step + 1, step - 2, step - 2)
    }
  }
  speckle(g, w, h, 1400, '30,20,10', 0.12, 3)
}

export const paintWood: Paint = (g, w, h) => {
  g.fillStyle = '#8a6142'
  g.fillRect(0, 0, w, h)
  const r = seeded(5)
  for (let i = 0; i < 140; i += 1) {
    const y = r() * h
    g.strokeStyle = `rgba(${r() > 0.5 ? '60,35,18' : '180,130,90'},${(0.08 + r() * 0.12).toFixed(3)})`
    g.lineWidth = 1 + r() * 2.5
    g.beginPath()
    g.moveTo(0, y)
    for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 90 + i) * 4)
    g.stroke()
  }
}

export const paintBelt: Paint = (g, w, h) => {
  g.fillStyle = '#2b2b2d'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#3a3a3d'
  for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 6, h)
}

export function paintSign(text: string, sub: string): Paint {
  return (g, w, h) => {
    g.fillStyle = '#a3141f'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#f0c96a'
    g.lineWidth = 6
    g.strokeRect(10, 10, w - 20, h - 20)
    g.fillStyle = '#fff4dc'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `900 ${Math.round(h * 0.36)}px ${SERIF}`
    g.fillText(text, w / 2, h * 0.44)
    g.font = `700 ${Math.round(h * 0.14)}px ${SANS}`
    g.fillStyle = '#f0c96a'
    g.fillText(sub, w / 2, h * 0.78)
  }
}

export const paintWindow: Paint = (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#16213a')
  sky.addColorStop(1, '#3c3550')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  const r = seeded(21)
  let x = 0
  while (x < w) {
    const bw = 30 + r() * 60
    const bh = h * (0.35 + r() * 0.5)
    g.fillStyle = '#1b1f2c'
    g.fillRect(x, h - bh, bw, bh)
    for (let wy = h - bh + 8; wy < h - 6; wy += 12) {
      for (let wx = x + 5; wx < x + bw - 6; wx += 10) {
        if (r() < 0.38) {
          g.fillStyle = r() < 0.8 ? '#f4cf7a' : '#9fd3ff'
          g.fillRect(wx, wy, 5, 6)
        }
      }
    }
    x += bw + 4
  }
  g.fillStyle = '#d9d2c2'
  g.fillRect(w / 2 - 4, 0, 8, h)
  g.fillRect(0, h / 2 - 4, w, 8)
  g.lineWidth = 14
  g.strokeStyle = '#d9d2c2'
  g.strokeRect(0, 0, w, h)
}

export function paintPoster(lines: readonly string[]): Paint {
  return (g, w, h) => {
    g.fillStyle = '#f3ead6'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#c81e2b'
    g.lineWidth = 8
    g.strokeRect(14, 14, w - 28, h - 28)
    g.fillStyle = '#c81e2b'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `900 ${Math.round(w * 0.11)}px ${SERIF}`
    const gap = (h - 80) / lines.length
    lines.forEach((line, i) => g.fillText(line, w / 2, 40 + gap * (i + 0.5)))
  }
}

export function paintLabel(text: string, bg: string, fg: string): Paint {
  return (g, w, h) => {
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)
    g.fillStyle = fg
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `900 ${Math.round(h * 0.56)}px ${SANS}`
    g.fillText(text, w / 2, h / 2 + 2)
  }
}

export interface PaperSeal {
  text: string
  color: string
}

/** 文件贴图：红头、横线和灰色字行；盖章后叠一个歪斜印文。 */
export function paintPaper(seed: number, seal?: PaperSeal): Paint {
  return (g, w, h) => {
    g.fillStyle = '#f7efdc'
    g.fillRect(0, 0, w, h)
    speckle(g, w, h, 260, '120,95,50', 0.1, seed)
    g.fillStyle = '#c81e2b'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `900 ${Math.round(w * 0.085)}px ${SERIF}`
    g.fillText('泡姆防误伤审核科', w / 2, h * 0.1)
    g.fillRect(w * 0.08, h * 0.17, w * 0.84, 3)
    const r = seeded(seed + 99)
    g.fillStyle = '#4b4038'
    for (let y = h * 0.26; y < h * 0.82; y += h * 0.06) {
      const len = 0.55 + r() * 0.3
      g.globalAlpha = 0.55
      g.fillRect(w * 0.1, y, w * 0.8 * len, h * 0.016)
    }
    g.globalAlpha = 1
    if (seal) {
      g.save()
      g.translate(w * 0.62, h * 0.64)
      g.rotate(-0.25)
      g.strokeStyle = seal.color
      g.fillStyle = seal.color
      g.globalAlpha = 0.88
      g.lineWidth = w * 0.025
      const sw = w * 0.5
      const sh = h * 0.16
      g.strokeRect(-sw / 2, -sh / 2, sw, sh)
      g.font = `900 ${Math.round(sh * 0.58)}px ${SERIF}`
      g.fillText(seal.text, 0, 2)
      g.restore()
    }
  }
}

/** 桌钟：红色扇区表示本题剩余时间（ratio 0..1）。 */
export function paintClock(ratio: number): Paint {
  return (g, w, h) => {
    const cx = w / 2
    const cy = h / 2
    const r = w * 0.46
    g.clearRect(0, 0, w, h)
    g.fillStyle = '#fbf6ea'
    g.beginPath()
    g.arc(cx, cy, r, 0, Math.PI * 2)
    g.fill()
    if (ratio > 0) {
      g.fillStyle = ratio < 0.28 ? '#ff3b47' : '#e0606a'
      g.globalAlpha = 0.85
      g.beginPath()
      g.moveTo(cx, cy)
      g.arc(cx, cy, r * 0.86, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio)
      g.closePath()
      g.fill()
      g.globalAlpha = 1
    }
    g.strokeStyle = '#2a211a'
    g.lineWidth = 3
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2
      g.beginPath()
      g.moveTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86)
      g.lineTo(cx + Math.cos(a) * r * 0.96, cy + Math.sin(a) * r * 0.96)
      g.stroke()
    }
    const a = -Math.PI / 2 + Math.PI * 2 * ratio
    g.lineWidth = 5
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(cx, cy)
    g.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78)
    g.stroke()
    g.fillStyle = '#2a211a'
    g.beginPath()
    g.arc(cx, cy, 6, 0, Math.PI * 2)
    g.fill()
  }
}

/** 机器人脸屏：mood 决定眼睛颜色与形状。 */
export function paintRobotFace(mood: 'calm' | 'angry' | 'happy', blink: boolean): Paint {
  return (g, w, h) => {
    g.fillStyle = '#0d1418'
    g.fillRect(0, 0, w, h)
    const color = mood === 'angry' ? '#ff3346' : mood === 'happy' ? '#5dffb0' : '#5ad7ff'
    g.fillStyle = color
    g.shadowColor = color
    g.shadowBlur = 14
    const ey = h * 0.45
    for (const ex of [w * 0.3, w * 0.7]) {
      if (blink) {
        g.fillRect(ex - w * 0.11, ey - 2, w * 0.22, 5)
      } else if (mood === 'angry') {
        g.beginPath()
        g.moveTo(ex - w * 0.12, ey - h * 0.12 + (ex < w / 2 ? 0 : h * 0.08))
        g.lineTo(ex + w * 0.12, ey - h * 0.12 + (ex < w / 2 ? h * 0.08 : 0))
        g.lineTo(ex + w * 0.1, ey + h * 0.1)
        g.lineTo(ex - w * 0.1, ey + h * 0.1)
        g.closePath()
        g.fill()
      } else if (mood === 'happy') {
        g.lineWidth = 7
        g.strokeStyle = color
        g.beginPath()
        g.arc(ex, ey + h * 0.06, w * 0.1, Math.PI * 1.1, Math.PI * 1.9)
        g.stroke()
      } else {
        g.fillRect(ex - w * 0.09, ey - h * 0.12, w * 0.18, h * 0.24)
      }
    }
    g.shadowBlur = 0
    g.fillStyle = color
    g.globalAlpha = 0.5
    g.fillRect(w * 0.38, h * 0.76, w * 0.24, 4)
    g.globalAlpha = 1
  }
}

export const paintMug: Paint = (g, w, h) => {
  g.fillStyle = '#f4f1ea'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#c81e2b'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `900 ${Math.round(h * 0.34)}px ${SERIF}`
  g.fillText('泡姆', w * 0.25, h * 0.5)
  g.fillRect(0, h * 0.86, w, h * 0.06)
}
