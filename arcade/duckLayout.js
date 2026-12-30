import { roundRect, text } from './kit.js'
import { pill, shade } from './duckArt.js'

const INK = '#194d4c'
const SECONDARY = '#37615c'
const RULES = [
  { label: ['每个色块', '一只鸭'], marked: [0, 1, 3, 4], colored: true },
  { label: ['每行每列', '各一只鸭'], marked: [1, 3, 4, 5, 7] },
  { label: ['鸭子之间', '不能相邻'], marked: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
]
const TOOLS = [['undo', '撤销'], ['clear', '清空'], ['hint', '提示'], ['auto', '自动叉']]

export function pondLayout({ width: w, height: h, layout, compact = false }, n) {
  const wide = layout === 'landscape'
  const size = Math.min(w - 24, wide ? Math.min(h - 66, w - 286) : h - (compact ? 166 : 222))
  const board = { x: (w - size) / 2, y: (h - size) / 2 - (compact ? 5 : 0), size, cell: size / n }
  const side = Math.min(210, board.x - 25)
  const margin = (board.x - side) / 2
  const left = wide ? { x: margin, y: (h - 294) / 2, w: side, h: 294 }
    : { x: 12, y: board.y - (compact ? 67 : 100), w: w - 24, h: compact ? 56 : 84 }
  const right = wide ? { x: w - side - margin, y: (h - 434) / 2, w: side, h: 434 }
    : { x: 10, y: board.y + size + (compact ? 9 : 14), w: w - 20, h: compact ? 74 : 92 }
  const rules = wide ? { x: right.x + 11, y: right.y + 48, w: right.w - 22, h: 153 }
    : { x: 12, y: left.y + (compact ? 25 : 45), w: w - 24, h: compact ? 27 : 39 }
  const status = wide ? { x: right.x + 9, y: right.y + 210, w: right.w - 18, h: 114 }
    : { x: 16, y: right.y + (compact ? 4 : 5), w: w - 32, h: compact ? 29 : 35 }
  const tools = TOOLS.map(([key, label], i) => {
    const step = wide ? 2 : 4, gap = 6, inset = 8
    const tw = (right.w - 2 * inset - (step - 1) * gap) / step
    return {
      key, label, w: tw, h: wide ? 38 : compact ? 34 : 39,
      x: right.x + inset + (i % step) * (tw + gap),
      y: wide ? right.y + 335 + Math.floor(i / step) * 44 : right.y + (compact ? 35 : 45),
    }
  })
  // 给队尾的起伏和脚下水纹预留半格，避免宽屏底边切掉脚。
  const swimY = Math.min(h - board.cell * .5 - 6, wide
    ? right.y + right.h + board.cell * .28 + 4
    : board.y + size - board.cell * .64)
  return {
    board, left, right, rules, status, tools, wide, compact, swimY,
    centre(i) { return { x: board.x + ((i % n) + .5) * board.cell, y: board.y + (Math.floor(i / n) + .5) * board.cell } },
    cellAt(p) {
      const x = Math.floor((p.x - board.x) / board.cell), y = Math.floor((p.y - board.y) / board.cell)
      return x >= 0 && y >= 0 && x < n && y < n ? y * n + x : null
    },
  }
}

function panel(ctx, box) {
  const { x, y, w, h } = box
  pill(ctx, { x: x - 2, y: y + 5, w: w + 4, h }, '#1b536447', undefined, 17)
  pill(ctx, box, shade(ctx, x, y, x + w, y + h, '#fffdf2', '#effbf1', '#d3f2eb'), '#316e71', 16)
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 12)
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke()
}

function diagrams(ctx, { rules: rect, wide, compact }, sprites) {
  for (const [i, rule] of RULES.entries()) {
    const w = wide ? rect.w : rect.w / 3
    const h = wide ? rect.h / 3 : rect.h
    const x = rect.x + (wide ? 0 : i * w), y = rect.y + (wide ? i * h : 0)
    const s = wide ? 12 : compact ? 6.6 : 9, tx = x + (wide ? 7 : 8), ty = y + (h - s * 3) / 2
    if (i) {
      ctx.fillStyle = '#71aba877'
      if (wide) ctx.fillRect(x + 5, y, w - 10, 1)
      else ctx.fillRect(x, y + 7, 1, h - 12)
    }
    for (let k = 0; k < 9; k++) {
      const px = tx + (k % 3) * s, py = ty + Math.floor(k / 3) * s
      const marked = rule.marked.includes(k)
      pill(ctx, { x: px, y: py, w: s - 1, h: s - 1 }, marked ? (rule.colored ? '#a5d578' : '#a4dcde') : '#dfebe1', undefined, 2)
      if (k === 4) sprites.draw(ctx, px + s / 2, py + s / 2, s * 1.09, 'happy')
      else if (marked) text(ctx, '×', px + s / 2, py + s / 2 - .4, { size: s * .9, color: INK })
    }
    for (const [k, line] of rule.label.entries()) {
      text(ctx, line, (tx + s * 3 + x + w) / 2, y + h / 2 + (k ? 1 : -1) * (compact ? 5.8 : 7),
        { size: wide ? 13 : compact ? 10.4 : 11, color: INK })
    }
  }
}

export function panelBase(ctx, lay, sprites) {
  const { wide, left, right } = lay
  panel(ctx, left)
  panel(ctx, right)
  if (wide) {
    const lx = left.x + left.w / 2, rx = right.x + right.w / 2
    sprites.draw(ctx, lx, left.y + 57, 71, 'happy')
    text(ctx, '数 独 鸭', lx, left.y + 109, { size: 24, color: INK, weight: 900 })
    text(ctx, '晴 天 池 塘', lx, left.y + 135, { size: 12, color: SECONDARY, weight: 800 })
    ctx.fillStyle = '#70aba975'; ctx.fillRect(left.x + 17, left.y + 154, left.w - 34, 1)
    text(ctx, '池 塘 守 则', rx, right.y + 28, { size: 17, color: INK, weight: 900 })
  }
  diagrams(ctx, lay, sprites)
}

const OPEN = /[（(「『【《〈“‘［〔]/u
const CLOSE = /[，。！？、；：）)」』】》〉”’］〕…,.!?;:%％]/u
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'word' }) : null
const visibleLetters = (value) => value.match(/[\p{L}\p{N}]/gu)?.length ?? 0

export function wrapDuckText(message, max, limit, width) {
  // 标点跟着相邻的字一起量，不能自己落到下一行。
  const groups = []
  for (const ch of message) {
    if (groups.length && (CLOSE.test(ch) || /\s/u.test(ch) || OPEN.test(groups.at(-1).trimEnd().at(-1)))) groups[groups.length - 1] += ch
    else groups.push(ch)
  }
  const rows = []
  let row = [], line = ''
  for (const group of groups) {
    if (line && width((line + group).trim()) > max) { rows.push(row); row = []; line = '' }
    row.push(group)
    line += group
  }
  if (line.trim()) rows.push(row)
  if (rows.length > 1) {
    const ends = new Set(Array.from(segmenter?.segment(message) ?? [], ({ index, segment }) => index + segment.length))
    let start = 0
    for (let i = 0; i + 1 < rows.length; i++) {
      const left = rows[i], right = rows[i + 1]
      const boundary = start + left.join('').length
      const shortTail = i + 2 === rows.length && visibleLetters(right.join('')) < 3
      if (shortTail || !ends.has(boundary)) {
        let split = left.length
        for (let j = left.length - 1; j >= Math.max(1, left.length - 4); j--) {
          const next = left.slice(j).concat(right).join('').trim()
          if (width(next) > max) break
          if (shortTail && visibleLetters(next) < 3) continue
          const semantic = ends.has(start + left.slice(0, j).join('').length)
          if (semantic || (shortTail && split === left.length)) split = j
          if (semantic) break
        }
        rows[i] = left.slice(0, split)
        rows[i + 1] = left.slice(split).concat(right)
      }
      start += rows[i].join('').length
    }
  }
  const lines = rows.map((parts) => parts.join('').trim())
  if (lines.length > limit) {
    lines.length = limit
    let last = lines.pop()
    while (last && (width(last + '…') > max || OPEN.test(last.at(-1)))) last = last.slice(0, -1).trimEnd()
    lines.push(last + '…')
  }
  return lines
}

function toolIcon(ctx, key, x, y, on) {
  ctx.save()
  ctx.translate(x, y)
  ctx.lineWidth = 1.75
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = INK
  ctx.beginPath()
  if (key === 'undo') {
    ctx.moveTo(-1, -6); ctx.lineTo(-6.5, -1); ctx.lineTo(-1, 3)
    ctx.moveTo(-6.5, -1); ctx.lineTo(2, -1)
    ctx.bezierCurveTo(8, -1, 8, 6, 2, 6); ctx.lineTo(-.5, 6)
  } else if (key === 'hint') {
    ctx.moveTo(-2.8, 4); ctx.lineTo(-2.8, 2.4)
    ctx.bezierCurveTo(-3, 1, -5, .5, -5, -2.8)
    ctx.bezierCurveTo(-5, -8.6, 5, -8.6, 5, -2.8)
    ctx.bezierCurveTo(5, .5, 3, 1, 2.8, 2.4); ctx.lineTo(2.8, 4); ctx.closePath()
    ctx.moveTo(-1.8, 6.7); ctx.lineTo(1.8, 6.7)
  } else if (key === 'clear') {
    ctx.moveTo(-4.7, -4.7); ctx.lineTo(4.7, 4.7)
    ctx.moveTo(-4.7, 4.7); ctx.lineTo(4.7, -4.7)
  } else {
    ctx.arc(0, 0, 6.1, 0, Math.PI * 2)
    if (on) { ctx.moveTo(-3, 0); ctx.lineTo(-.7, 2.5); ctx.lineTo(3.2, -2.8) }
  }
  ctx.stroke()
  ctx.restore()
}

export function panelHud(ctx, lay, { title, clock, count, bad, message, usedHint, canUndo, auto, loading, done }) {
  const { wide, compact, left: a, status: r, tools } = lay
  const center = a.x + a.w / 2
  if (wide) {
    text(ctx, title, center, a.y + 178, { size: 17, color: INK })
    text(ctx, clock, center, a.y + 218, { size: 31, color: INK, weight: 900, font: 'ui-monospace, monospace' })
    text(ctx, loading ? '正在准备浮台' : '已就位 ' + count, center, a.y + 260, { size: 14, color: bad ? '#902b3c' : SECONDARY })
  } else {
    const unit = a.w / 3
    const cy = a.y + (compact ? 15 : 24)
    text(ctx, title, a.x + unit * .55, cy, { size: compact ? 13 : 15, color: INK, weight: 900 })
    text(ctx, clock, center, cy, { size: compact ? 15 : 18, color: INK, font: 'ui-monospace, monospace' })
    text(ctx, loading ? '准备中' : '就位 ' + count, a.x + unit * 2.45, cy, { size: compact ? 12 : 13, color: bad ? '#902b3c' : SECONDARY })
  }

  pill(ctx, r, bad ? '#ffe5e1' : usedHint ? '#fff2c6' : '#e6f6ed', bad ? '#d18880' : '#93c0ab', 9)
  const ink = bad ? '#873343' : usedHint ? '#6b4d10' : INK
  const size = wide && r.w > 132 ? 13 : 11.5
  ctx.font = `700 ${size}px system-ui, sans-serif`
  const step = wide ? 16 : compact ? 12.5 : 14
  const visible = wrapDuckText(message, r.w - 14, wide ? 6 : 2, (line) => ctx.measureText(line).width)
  visible.forEach((line, i) => text(ctx, line, r.x + r.w / 2, r.y + r.h / 2 + (i - (visible.length - 1) / 2) * step, { size, color: ink }))

  for (const t of tools) {
    const on = t.key === 'auto' && auto
    const enabled = !done && !loading && (t.key !== 'undo' || canUndo)
    ctx.save()
    if (!enabled) ctx.globalAlpha = .62
    pill(ctx, { ...t, y: t.y + 2 }, '#75a59a', undefined, 9)
    pill(ctx, t, shade(ctx, 0, t.y, 0, t.y + t.h, '#fffdeb', on ? '#a7e1bf' : '#f3f9e5'), '#7aa99a', 9)
    const mid = t.x + t.w / 2
    toolIcon(ctx, t.key, mid - 19, t.y + t.h / 2, on)
    text(ctx, t.label, mid + 7, t.y + t.h / 2, { size: 12, color: INK })
    ctx.restore()
  }
}
