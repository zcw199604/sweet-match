import { DIFF_IDS, col, row } from '../sudoku-core.js'
import { inRect } from './kit.js'

export const PORTRAIT = { width: 360, height: 576, layout: 'portrait' }
export const COMPACT_HEIGHT = 524
const WIDE = { width: 960, height: 600, layout: 'landscape' }
export const TOOLS = [
  { id: 'undo', label: '撤销' },
  { id: 'erase', label: '擦除' },
  { id: 'note', label: '笔记' },
  { id: 'hint', label: '提示' },
]
const rect = (x, y, w, h) => ({ x, y, w, h })

export function responsiveSudoku({ full, width, canvas, viewportWidth, viewportHeight }) {
  if (!full) {
    if (width >= 630) return WIDE
    if (viewportWidth <= 340 && viewportHeight <= 600) return { ...PORTRAIT, height: COMPACT_HEIGHT }
    return PORTRAIT
  }
  const aspect = canvas.width / canvas.height
  if (!Number.isFinite(aspect) || aspect <= 0) return PORTRAIT
  if (aspect >= 1.30) return { ...WIDE, width: WIDE.height * aspect }
  // 全屏适配整个场景，控制区和特效共用同一个主分区。
  return { ...PORTRAIT, width: Math.max(360, 576 * aspect), height: Math.max(576, 360 / aspect) }
}

export function sudokuLayout(view) {
  const { width: w, height: h } = view
  const wide = view.layout === 'landscape'
  const compact = !wide && h === COMPACT_HEIGHT
  const dx = (w - 360) / 2, dy = (h - 576) / 2
  const size = wide ? 522 : compact ? 324 : 330
  const step = size / 9
  const board = rect((w - size) / 2, wide ? (h - size) / 2 : compact ? 80 : dy + 104, size, size)
  const sideRoom = board.x
  const sideWidth = Math.min(170, sideRoom - 22)
  const sideX = (sideRoom - sideWidth) / 2
  const info = wide ? rect(sideX, 154, sideWidth, 288) : compact ? rect(dx + 13, 8, 334, 62) : rect(dx + 13, dy + 12, 334, 80)
  const pad = wide ? rect(w - sideX - sideWidth, 113, sideWidth, 374) : compact ? rect(dx + 11, 415, 338, 101) : rect(dx + 11, dy + 443, 338, 121)
  const margin = wide ? 7 : 8
  const segment = (info.w - 2 * margin) / 3
  const diffs = DIFF_IDS.map((id, k) => ({
    id, ...rect(info.x + margin + k * segment, info.y + (wide ? 74 : compact ? 33 : 44), segment, wide ? 39 : compact ? 25 : 31),
  }))
  const toolCols = wide ? 2 : 4
  const toolW = (pad.w - 2 * margin) / toolCols
  const tools = TOOLS.map((tool, k) => ({
    ...tool, ...rect(pad.x + margin + (k % toolCols) * toolW, pad.y + (wide ? 257 + Math.floor(k / 2) * 49 : compact ? 5 : 7),
      toolW, wide ? 46 : compact ? 39 : 45),
  }))
  const padCols = wide ? 3 : 9
  const numW = (pad.w - 2 * margin) / padCols
  const digits = Array.from({ length: 9 }, (_, k) => ({
    id: k + 1, ...rect(pad.x + margin + (k % padCols) * numW, pad.y + (wide ? 58 + Math.floor(k / 3) * 61 : compact ? 48 : 57),
      numW, wide ? 57 : compact ? 48 : 56),
  }))
  const cells = Array.from({ length: 81 }, (_, i) => rect(board.x + col(i) * step, board.y + row(i) * step, step, step))
  return {
    wide, compact, board, info, pad, cells, step, diffs, tools, digits,
    cellAt(p) { return inRect(p, board) ? Math.floor((p.y - board.y) / step) * 9 + Math.floor((p.x - board.x) / step) : -1 },
  }
}
