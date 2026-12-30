import { inRect } from './kit.js'

export const PORTRAIT = { width: 360, height: 640, layout: 'portrait' }
export const COMPACT = 413
export const WIDE = { width: 1060, height: 600, layout: 'landscape' }
export const rect = (x, y, w, h) => ({ x, y, w, h })
export const center = ({ x, y, w, h }) => ({ x: x + w / 2, y: y + h / 2 })

export function solitaireLayout({ width: w, height: h, layout }) {
  const wide = layout === 'landscape'
  const span = wide ? Math.min(h * 1.055, w - 286) : Math.min(w - 12, 348)
  const step = span / 7
  const cw = step * .947
  const ch = cw * 1.34
  const x = (w - span) / 2
  const top = wide ? 32 : 44
  const tableTop = top + ch + (wide ? 30 : 14)
  const tableBottom = h - (wide ? 22 : 73)
  const slot = (i, y) => rect(x + i * step + (step - cw) / 2, y, cw, ch)
  const stock = slot(0, top)
  const waste = slot(1, top)
  const found = Array.from({ length: 4 }, (_, i) => slot(i + 3, top))
  const columns = Array.from({ length: 7 }, (_, i) => slot(i, tableTop))
  const board = rect(x, top, span, tableBottom - top)
  const side = Math.min(x - 24, 188)
  const info = wide ? rect((x - side) / 2, (h - 246) / 2, side, 246) : rect(x + 1, 6, span - 2, 31)
  const pad = wide ? rect(w - (x + side) / 2, (h - 246) / 2, side, 246) : null
  const notice = wide ? rect(pad.x + 9, pad.y + 199, pad.w - 18, 32)
    : rect(w / 2 - 84, tableBottom + 3, 168, 25)
  const controls = ['undo', 'hint', 'auto'].map((id, i) => ({
    id, ...wide ? rect(pad.x + 10, pad.y + 53 + i * 50, side - 20, 41)
      : rect(x + i * span / 3 + 1, h - 41, span / 3 - 3, 34),
  }))
  return { w, h, wide, cw, ch, step, board, stock, waste, found, columns, controls, info, pad, notice, tableBottom }
}

export function tableCards(g, column, pile) {
  const { x, y } = g.columns[pile]
  const room = g.tableBottom - y - g.ch
  const covered = column.slice(0, -1)
  const tall = !g.wide && g.h > COMPACT
  const weights = covered.map((card) => card.up ? [.235, tall ? .70 : .54] : [.075, tall ? .35 : .23])
  const min = weights.reduce((total, [a]) => total + a, 0) * g.cw
  const ideal = weights.reduce((total, [, b]) => total + b, 0) * g.cw
  const scale = ideal > min ? Math.max(0, Math.min(1, (room - min) / (ideal - min))) : 0
  let offset = 0
  return column.map((card, i) => {
    const box = { ...rect(x, y + offset, g.cw, g.ch), card }
    if (i < weights.length) {
      const [a, b] = weights[i]
      offset += g.cw * (a + (b - a) * scale)
    }
    return box
  })
}

export function cardPositions(g, state) {
  const stock = state.stock.slice(-3).map((card, i) => ({ ...g.stock, y: g.stock.y - i * g.cw * .025, card }))
  const waste = state.waste.slice(-state.draw).map((card, i) => ({ ...g.waste, x: g.waste.x + i * g.cw * .27, card }))
  const found = g.found.map((box, i) => state.foundations[i].length ? { ...box, card: state.foundations[i].at(-1) } : null)
  const columns = state.tableau.map((col, i) => tableCards(g, col, i))
  return { stock, waste, found, columns, cards: [...stock, ...waste, ...found.filter(Boolean), ...columns.flat()] }
}

export function sourceBox(g, pos, from) {
  if (from.from === 'stock') return g.stock
  if (from.from === 'waste') return pos.waste.at(-1) ?? g.waste
  if (from.from === 'found') return pos.found[from.pile] ?? g.found[from.pile]
  return pos.columns[from.pile][from.index] ?? g.columns[from.pile]
}

export function hitSource(g, pos, p) {
  if (inRect(p, g.stock)) return { from: 'stock' }
  if (pos.waste.length && inRect(p, pos.waste.at(-1))) return { from: 'waste' }
  const f = g.found.findIndex((box) => inRect(p, box))
  if (f >= 0) return { from: 'found', pile: f }
  const pile = Math.floor((p.x - g.board.x) / g.step)
  const index = pos.columns[pile]?.findLastIndex((box) => inRect(p, box)) ?? -1
  return index >= 0 ? { from: 'tab', pile, index } : null
}

export function hitTarget(g, p) {
  const i = Math.floor((p.x - g.board.x) / g.step)
  if (i < 0 || i > 6) return null
  if (p.y >= g.stock.y - 5 && p.y <= g.stock.y + g.ch + 6 && i >= 3) return { to: 'found', pile: i - 3 }
  if (p.y >= g.columns[0].y - 7 && p.y < g.tableBottom + 4) return { to: 'tab', pile: i }
  return null
}
