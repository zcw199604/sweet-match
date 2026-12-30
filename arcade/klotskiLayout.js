import { COLS, ROWS } from '../klotski-core.js'

export const PORTRAIT = { width: 360, height: 520, layout: 'portrait' }
const WIDE = { width: 960, height: 600, layout: 'landscape' }
export const COMPACT = 488

export function responsiveKlotski({ full, width, canvas }, viewportWidth, viewportHeight) {
  if (full && canvas.width && canvas.height) {
    const aspect = canvas.width / canvas.height
    return aspect >= 1.24
      ? { ...WIDE, width: WIDE.height * aspect }
      : { ...PORTRAIT, height: PORTRAIT.width / aspect, compact: aspect > .72 }
  }
  if (width >= 595 && width >= (viewportHeight - 190) * 1.12) return WIDE
  return viewportWidth <= 360 && viewportHeight <= 620 ? { ...PORTRAIT, height: COMPACT, compact: true } : PORTRAIT
}

export function klotskiLayout({ width, height, layout, compact }) {
  const wide = layout === 'landscape'
  const cell = wide ? Math.min((height - 111) / ROWS, (width - 300) / COLS)
    : Math.min(compact ? 73.6 : 79, (height - (compact ? 133 : 134)) / ROWS)
  const w = COLS * cell, h = ROWS * cell
  const x = (width - w) / 2
  const y = wide ? (height - h) / 2 - 5
    : Math.max(69, (height - h) / 2 - 8)
  const board = { x, y, w, h }
  const gate = { x: x + cell, y: y + h, w: cell * 2, h: wide ? 41 : 32 }
  const exitLabel = { x: gate.x + 4, y: Math.min(gate.y + gate.h + 2, height - 30), w: gate.w - 8, h: 18 }
  const side = Math.min(190, x - 40)
  const left = wide ? { x: (x - side - 17) / 2, y: (height - 230) / 2, w: side, h: 230 }
    : { x: x - 10, y: y - 64, w: w + 20, h: 40 }
  const right = wide ? { x: width - left.x - side, y: (height - 238) / 2, w: side, h: 238 }
    : { x: x - 10, y: gate.y + 8, w: w + 20, h: 38 }
  const tools = wide ? [
    { id: 'undo', x: right.x + 13, y: right.y + 101, w: right.w - 26, h: 40 },
    { id: 'restart', x: right.x + 13, y: right.y + 149, w: right.w - 26, h: 40 },
  ] : [
    { id: 'undo', x: x - 10, y: right.y, w: cell - 2, h: 38 },
    { id: 'restart', x: gate.x + gate.w + 12, y: right.y, w: cell - 2, h: 38 },
  ]
  const field = wide ? [left.x + left.w + 2, 0, right.x - 2 - (left.x + left.w + 2), height]
    : [0, y - 9, width, height - y + 9]
  return {
    board, gate, exitLabel, cell, wide, left, right, tools, field,
    block({ r, c, w, h }) { return { x: x + c * cell, y: y + r * cell, w: w * cell, h: h * cell } },
  }
}
