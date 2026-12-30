import { formatKeywords, type RankInfo } from '../../shared/games/wordcheck/engine.ts'

export interface CertSummary {
  docNo: string
  rank: RankInfo
  score: number
  correct: number
  total: number
  loyalty: number
  maxCombo: number
  highlightText: string
  highlightKeywords: string[]
}

const WIDTH = 720
const HEIGHT = 820
const FONT = '"Noto Serif SC", "Songti SC", "PingFang SC", "Microsoft YaHei", serif'
const SANS = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const ch of text) {
    const next = line + ch
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line)
      line = ch
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

export function certShareText(cert: CertSummary): string {
  const lines = [
    `【泡姆防误伤审核科 · 绩效鉴定书】`,
    `鉴定头衔：${cert.rank.title}（${cert.rank.seal}）`,
    `本轮成绩：${cert.score} 分 · 答对 ${cert.correct}/${cert.total} · 最高连审 ×${cert.maxCombo} · 剩余绩效 ${cert.loyalty}%`,
  ]
  if (cert.highlightText) {
    const kw = cert.highlightKeywords.length > 0 ? `【违禁词：${formatKeywords(cert.highlightKeywords)}】` : '【清白句】'
    lines.push(`本轮最离谱一句：「${cert.highlightText}」${kw}`)
  }
  return lines.join('\n')
}

/** 3D「工位现场」照片：导出时拼在评语下方。 */
export interface CertScene {
  image: HTMLCanvasElement
  caption: string
}

const SCENE_W = WIDTH - 128
const SCENE_H = Math.round(SCENE_W / 2.4)
const SCENE_BLOCK = SCENE_H + 78

export function downloadCertImage(cert: CertSummary, scene?: CertScene | null): boolean {
  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) return false
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const height = HEIGHT + (scene ? SCENE_BLOCK : 0)
    canvas.width = WIDTH * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)

    // 纸张背景
    ctx.fillStyle = '#f3ebd8'
    ctx.fillRect(0, 0, WIDTH, height)
    ctx.strokeStyle = '#c81e2b'
    ctx.lineWidth = 4
    ctx.strokeRect(24, 24, WIDTH - 48, height - 48)
    ctx.lineWidth = 1.5
    ctx.strokeRect(32, 32, WIDTH - 64, height - 64)

    // 红头
    ctx.fillStyle = '#c81e2b'
    ctx.textAlign = 'center'
    ctx.font = `900 42px ${FONT}`
    ctx.fillText('泡姆防误伤审核科', WIDTH / 2, 98)
    ctx.font = `700 22px ${SANS}`
    ctx.fillText('审 核 员 绩 效 鉴 定 书', WIDTH / 2, 138)
    ctx.fillStyle = '#6c5a47'
    ctx.font = `500 16px ${SANS}`
    ctx.fillText(`某审〔2026〕${cert.docNo}号`, WIDTH / 2, 170)

    // 红分隔线
    ctx.fillStyle = '#c81e2b'
    ctx.fillRect(60, 190, WIDTH - 120, 3)

    // 头衔与标签
    ctx.fillStyle = '#7a6855'
    ctx.font = `600 16px ${SANS}`
    ctx.fillText('鉴定结论', WIDTH / 2, 234)

    ctx.fillStyle = '#1f1914'
    ctx.font = `900 38px ${FONT}`
    ctx.fillText(cert.rank.title, WIDTH / 2, 286)

    ctx.fillStyle = '#b4232c'
    ctx.font = `700 18px ${SANS}`
    ctx.fillText(cert.rank.tag, WIDTH / 2, 322)

    // 统计卡片
    ctx.fillStyle = '#e8dec5'
    ctx.fillRect(64, 350, WIDTH - 128, 92)
    ctx.fillStyle = '#2a221b'
    ctx.font = `800 24px ${SANS}`
    ctx.fillText(
      `${cert.score} 分  ·  答对 ${cert.correct}/${cert.total}  ·  连审 ×${cert.maxCombo}`,
      WIDTH / 2,
      392,
    )
    ctx.fillStyle = '#6b5a49'
    ctx.font = `600 16px ${SANS}`
    ctx.fillText(`剩余绩效 ${cert.loyalty}%`, WIDTH / 2, 424)

    // 本轮最离谱的一句
    ctx.fillStyle = '#7a6855'
    ctx.font = `600 16px ${SANS}`
    ctx.fillText('本轮最离谱跨词句', WIDTH / 2, 484)

    ctx.fillStyle = '#221b15'
    ctx.font = `700 22px ${FONT}`
    const qLines = wrapLines(ctx, `「${cert.highlightText}」`, WIDTH - 140).slice(0, 3)
    qLines.forEach((line, i) => {
      ctx.fillText(line, WIDTH / 2, 524 + i * 32)
    })

    if (cert.highlightKeywords.length > 0) {
      ctx.fillStyle = '#c81e2b'
      ctx.font = `700 16px ${SANS}`
      ctx.fillText(`命中违禁词：${formatKeywords(cert.highlightKeywords)}`, WIDTH / 2, 528 + qLines.length * 32)
    }

    // 评语与红色公章
    ctx.textAlign = 'left'
    ctx.fillStyle = '#473c31'
    ctx.font = `500 18px ${SANS}`
    const vLines = wrapLines(ctx, cert.rank.verdict, WIDTH - 260).slice(0, 3)
    vLines.forEach((line, i) => {
      ctx.fillText(line, 70, 650 + i * 28)
    })

    ctx.save()
    ctx.translate(WIDTH - 142, 675)
    ctx.rotate(-0.18)
    ctx.strokeStyle = '#c81e2b'
    ctx.lineWidth = 4
    ctx.strokeRect(-64, -26, 128, 52)
    ctx.fillStyle = '#c81e2b'
    ctx.textAlign = 'center'
    ctx.font = `900 22px ${FONT}`
    ctx.fillText(cert.rank.seal, 0, 8)
    ctx.restore()

    // 工位现场照片（3D 模式下才有）
    if (scene) {
      const top = 752
      ctx.save()
      ctx.translate(WIDTH / 2, top + SCENE_H / 2 + 10)
      ctx.rotate(-0.012)
      ctx.fillStyle = '#fffdf6'
      ctx.shadowColor = 'rgba(60,40,20,.28)'
      ctx.shadowBlur = 14
      ctx.shadowOffsetY = 4
      ctx.fillRect(-SCENE_W / 2 - 10, -SCENE_H / 2 - 10, SCENE_W + 20, SCENE_H + 52)
      ctx.shadowColor = 'transparent'
      ctx.drawImage(scene.image, -SCENE_W / 2, -SCENE_H / 2, SCENE_W, SCENE_H)
      ctx.fillStyle = '#4a3d31'
      ctx.textAlign = 'center'
      ctx.font = `700 17px ${SANS}`
      ctx.fillText(`工位现场 · ${scene.caption}`, 0, SCENE_H / 2 + 28)
      ctx.restore()
    }

    // 页脚
    ctx.textAlign = 'center'
    ctx.fillStyle = '#8a7a68'
    ctx.font = `500 14px ${SANS}`
    ctx.fillText('泡姆街机厅 · 防误伤审核科', WIDTH / 2, height - 48)

    const url = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    link.href = url
    link.download = `防误伤审核科-${cert.docNo}.png`
    document.body.appendChild(link)
    link.click()
    link.remove()
    return true
  } catch {
    return false
  }
}
