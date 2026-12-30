import type { summarize } from './engine.ts'

export type Report = ReturnType<typeof summarize>

export const REPORT_GAME = '手指灵敏度脑力训练器'
export const REPORT_TITLE = '训练报告'
export const REPORT_BRAND = '泡姆街机厅'
export const REPORT_NOTE = '娱乐测试，不代表真实能力'

export const reportMetrics = (report: Report) => [
  ['手指灵敏度', report.sensitivity],
  ['大脑专注度', report.focus],
] as const

export const reportStats = (report: Report) => [
  ['最长串', `×${report.maxChain}`],
  ['手速', `${report.tapsPerSecond.toFixed(1)} 次/秒`],
  ['误点老板', `${report.bossHits} 次`],
] as const

export function shareText(report: Report, rank: string): string {
  return [
    `【${REPORT_GAME} · ${REPORT_TITLE}】${report.title} · ${report.score} 分`,
    report.comment,
    reportMetrics(report).map(([label, value]) => `${label} ${value}`).join(' · '),
    reportStats(report).map(([label, value]) => `${label} ${value}`).join(' · '),
    rank,
    REPORT_BRAND,
    REPORT_NOTE,
  ].filter(Boolean).join('\n')
}

export function downloadReport(
  report: Report, rank: string, scene: HTMLImageElement | null, atlas: HTMLImageElement | null,
): boolean {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 720
    canvas.height = 760
    const ctx = canvas.getContext('2d')
    if (!ctx) return false

    const ink = '#f5f5ff'
    const muted = '#c1c7e4'
    const accents = ['#95aaff', '#48f0ce']
    const background = ctx.createLinearGradient(0, 0, 0, canvas.height)
    background.addColorStop(0, '#182666')
    background.addColorStop(1, '#080e31')
    ctx.fillStyle = background
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    if (scene) {
      const scale = Math.max(canvas.width / scene.naturalWidth, canvas.height / scene.naturalHeight)
      const height = scene.naturalHeight * scale
      const width = scene.naturalWidth * scale
      ctx.drawImage(scene, (canvas.width - width) / 2, height > canvas.height ? (canvas.height - height) * .65 : 0, width, height)
      ctx.fillStyle = '#080e31ae'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    // Keep both tiles beside the heading, clear of the centered stamp and score.
    const tiles = [
      [83, 80, -.28, 0, '#f2605c', 'M22 0a22 22 0 1 0-44 0 22 22 0 1 0 44 0'],
      [637, 97, .35, 3, '#6f7df5', 'M0-22 22 0 0 22-22 0Z'],
    ] as const
    for (const [x, y, angle, sprite, color, shape] of tiles) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle)
      ctx.globalAlpha = atlas ? .48 : .2
      if (atlas) {
        const size = atlas.naturalHeight
        ctx.drawImage(atlas, sprite * size, 0, size, size, -40, -40, 80, 80)
      } else {
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.roundRect(-39, -39, 78, 78, 14)
        ctx.fill()
        ctx.fillStyle = '#17192e'
        ctx.fill(new Path2D(shape))
      }
      ctx.restore()
    }
    ctx.strokeStyle = '#6b9cff'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(24, 24, 672, 712, 28)
    ctx.stroke()

    const write = (text: string, x: number, y: number, size: number, color = ink, weight = 600) => {
      ctx.font = `${weight} ${size}px "PingFang SC", "Microsoft YaHei", sans-serif`
      ctx.fillStyle = color
      ctx.fillText(text, x, y, 600)
    }

    ctx.textAlign = 'center'
    write(REPORT_GAME, 360, 69, 29, ink, 800)
    write(REPORT_TITLE, 360, 100, 20, muted)
    ctx.save()
    ctx.translate(360, 153)
    ctx.rotate(-8 * Math.PI / 180)
    ctx.font = '800 31px "PingFang SC", "Microsoft YaHei", sans-serif'
    const stampWidth = ctx.measureText(report.title).width + 36
    ctx.fillStyle = '#562739'
    ctx.strokeStyle = '#ff7788'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.roundRect(-stampWidth / 2, -24, stampWidth, 48, 8)
    ctx.fill()
    ctx.stroke()
    write(report.title, 0, 11, 31, '#ff9aa7', 800)
    ctx.restore()
    const score = String(report.score)
    ctx.font = '800 96px "Baloo 2", system-ui, sans-serif'
    const scoreWidth = ctx.measureText(score).width
    ctx.lineJoin = 'round'
    ctx.lineWidth = 11
    ctx.strokeStyle = '#090d2b'
    ctx.strokeText(score, 344, 270)
    ctx.fillStyle = '#ffdc79'
    ctx.fillText(score, 344, 270)
    write('分', 366 + scoreWidth / 2, 270, 23, muted)
    write(report.comment, 360, 316, 23, muted)
    reportMetrics(report).forEach(([label, value], i) => {
      const y = 357 + i * 75
      ctx.textAlign = 'left'
      write(label, 68, y, 23)
      ctx.textAlign = 'right'
      write(String(value), 652, y, 24)
      ctx.fillStyle = '#31385d'
      ctx.fillRect(68, y + 16, 584, 10)
      ctx.fillStyle = accents[i]
      ctx.fillRect(68, y + 16, 584 * value / 100, 10)
    })
    ctx.textAlign = 'center'
    reportStats(report).forEach(([label, value], i) => {
      const x = 164 + i * 196
      ctx.beginPath()
      ctx.roundRect(x - 90, 497, 180, 89, 12)
      ctx.fillStyle = '#222847'
      ctx.fill()
      write(value, x, 536, 26, ink, 800)
      write(label, x, 571, 20, muted)
    })
    write(rank, 360, 623, 21, muted)
    write(REPORT_BRAND, 360, 676, 20)
    write(REPORT_NOTE, 360, 709, 17, muted)

    const link = document.createElement('a')
    link.download = `训练报告-${report.score}分.png`
    link.href = canvas.toDataURL('image/png')
    document.body.appendChild(link)
    link.click()
    link.remove()
    return true
  } catch {
    return false
  }
}
