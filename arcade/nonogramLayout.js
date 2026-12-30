import { CROSS, EMPTY, FILL } from '../nonogram-core.js'

export const PORTRAIT = { width: 360, height: 446 }
const WIDE_HEIGHT = 600
const TOOLS = [[FILL, '涂色'], [CROSS, '打叉'], [EMPTY, '擦除'], ['undo', '撤销'], ['hint', '提示']]

export function responsiveNonogram({ full, canvas, room, viewportHeight }) {
  if (full && canvas.width && canvas.height) {
    const aspect = canvas.width / canvas.height
    if (aspect >= 1.17) return { width: WIDE_HEIGHT * aspect, height: WIDE_HEIGHT, layout: 'landscape' }
    return { width: PORTRAIT.width, height: PORTRAIT.width / aspect, layout: 'portrait' }
  }
  if (room >= 615 && (viewportHeight < 600 || room >= viewportHeight * .96)) {
    return { width: viewportHeight < 600 ? 1490 : 1040, height: WIDE_HEIGHT, layout: 'landscape' }
  }
  return { ...PORTRAIT, layout: 'portrait' }
}

const box = (x, y, w, h) => ({ x, y, w, h })
export const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2]
export const rowIndex = (i, n) => Math.floor(i / n)
export const gridSize = (layout) => layout.cell * layout.n
const rowUnits = (clue) => clue.reduce((total, number) => total + (number >= 10 ? 1.4 : 1.02), 0) || 1.02
export const numberSlot = (n, font) => (n >= 10 ? 1.4 : 1.02) * font

export function nonogramLayout(view, n, game) {
  const { width: w, height: h, layout } = view
  const wide = layout === 'landscape'
  const span = Math.min(w - (wide ? 280 : 14), h - (wide ? 28 : 108))
  const inset = 7
  const rowUnitsMax = game ? Math.max(...game.rows.map(rowUnits)) : n / 3
  const colUnits = (game ? Math.max(1, ...game.cols.map((line) => line.length)) : Math.ceil(n / 3)) * 1.14
  const ratio = n === 15 ? .79 : n === 10 ? .66 : .44
  const cell = Math.min((span - 2 * inset) / (n + (Math.max(rowUnitsMax, colUnits) + 1.32) * ratio), 80)
  const font = Math.min(cell * ratio, wide ? 27 : 22)
  const clueW = (rowUnitsMax + 1.32) * font
  const clueH = (colUnits + 1.32) * font
  const grid = cell * n
  const boardW = grid + clueW + inset * 2
  const boardH = grid + clueH + inset * 2
  const board = box((w - boardW) / 2, (h - boardH) / 2 - (wide ? 0 : 13), boardW, boardH)
  const gx = board.x + inset + clueW, gy = board.y + inset + clueH
  const sideW = Math.min(218, board.x - 21)
  const left = wide ? box((board.x - sideW) / 2, (h - 246) / 2, sideW, 246)
    : box(7, Math.max(4, board.y - 38), w - 14, 31)
  const right = wide ? box(w - left.x - sideW, (h - 252) / 2, sideW, 252)
    : box(7, board.y + board.h + 7, w - 14, 55)
  const tools = TOOLS.map(([key, label], i) => {
    const gap = 5, pad = 6
    const width = (right.w - pad * 2 - gap * (wide ? 1 : 4)) / (wide ? 2 : 5)
    return {
      key, label,
      ...box(right.x + pad + (wide ? i % 2 : i) * (width + gap),
        right.y + (wide ? 61 + Math.floor(i / 2) * 50 : 5),
        wide && i === 4 ? width * 2 + gap : width, wide ? 42 : 44),
    }
  })
  return {
    board, left, right, tools, gx, gy, font, cell, n, wide,
    centre(i) { return { x: gx + (i % n + .5) * cell, y: gy + (rowIndex(i, n) + .5) * cell } },
    cellAt({ x, y }) {
      const c = Math.floor((x - gx) / cell), r = Math.floor((y - gy) / cell)
      return r >= 0 && c >= 0 && r < n && c < n ? r * n + c : -1
    },
  }
}
