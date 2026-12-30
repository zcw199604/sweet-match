import { SLOT } from '../sheep-core.js'
import { inRect } from './kit.js'

export const PORTRAIT = { width: 360, height: 490, layout: 'portrait' }
export const TOOLS = [['out', '移出'], ['undo', '撤回'], ['shuffle', '洗牌'], ['hint', '提示']]
export const FOODS = ['蛋糕', '甜甜圈', '寿司', '牛油果', '冰淇淋', '曲奇', '鸡蛋', '玉米',
  '汉堡', '茄子', '奶酪', '樱桃', '饭团', '蓝莓', '胡萝卜', '抹茶点心']

export function portraitTilematchHeight(viewportHeight, top, canvasWidth) {
  const reserve = Math.min(84, 6 + Math.max(0, viewportHeight - 600) * .36)
  return Math.max(305, Math.min(720, Math.floor((viewportHeight - top - reserve) * PORTRAIT.width / canvasWidth)))
}

export function responsiveTilematch({ full, width, canvas }, room, top) {
  if (full && canvas.width && canvas.height) {
    const aspect = canvas.width / canvas.height
    return aspect >= 1.18 ? { width: 600 * aspect, height: 600, layout: 'landscape' }
      : { ...PORTRAIT, height: PORTRAIT.width / aspect }
  }
  const height = Math.max(248, window.innerHeight - 196)
  if (room >= 626 && room >= height * 1.10) return { width: 1050, height: 600, layout: 'landscape' }
  const cssWidth = Math.min(406, canvas.width || width || PORTRAIT.width)
  return { ...PORTRAIT, height: portraitTilematchHeight(window.innerHeight, top, cssWidth) }
}

// 整关用同一套坐标。主堆与盲堆完全分开，拿牌以后也不重排。
export function tileLayout(view, state) {
  const { width: w, height: h } = view
  const wide = view.layout === 'landscape', short = h <= 515
  const side = wide ? Math.min(184, w * .222) : 0
  const margin = wide ? Math.min(36, w * .025) : 6
  const center = { x: margin + (wide ? side + 8 : 0), w: w - 2 * (margin + (wide ? side + 8 : 0)) }
  const s = Math.min(wide ? 52 : short ? 37 : 44, (center.w - 12) / SLOT)
  const left = wide ? { x: margin, y: (h - 214) / 2, w: side, h: 214 }
    : { x: margin, y: 5, w: w - margin * 2, h: short ? 33 : 39 }
  const right = wide ? { x: w - margin - side, y: (h - 213) / 2, w: side, h: 213 }
    : { x: margin, y: h - 46, w: w - margin * 2, h: 41 }
  const trayH = s + 12
  const tray = { x: (w - SLOT * s - 12) / 2, y: wide ? h - trayH - 10 : right.y - trayH - 4, w: SLOT * s + 12, h: trayH }
  const heldSize = wide ? s * .66 : short ? 42 : 44
  const held = { x: w / 2 - 1.5 * (heldSize + 5), y: tray.y - heldSize - (wide ? 3 : 2), w: 3 * (heldSize + 5), h: heldSize }
  const top = wide ? 10 : left.y + left.h + (short ? 3 : 5)
  const board = { x: center.x, y: top, w: center.w, h: held.y - top - 3 }

  const main = state.tiles.filter((t) => !t.blind)
  const minX = Math.min(...main.map((t) => t.x)), maxX = Math.max(...main.map((t) => t.x))
  const minY = Math.min(...main.map((t) => t.y)), maxY = Math.max(...main.map((t) => t.y))
  const maxZ = Math.max(1, ...main.map((t) => t.z))
  const stackCount = state.tiles.some((t) => t.blind) ? 2 : 0
  const pitchX = .92, pitchY = .93, layerLift = .025
  const cols = 1 + (maxX - minX) * pitchX, rows = 1 + (maxY - minY) * pitchY + layerLift
  const inset = wide ? 6 : 3, gutter = wide ? 7 : 2
  const size = Math.min((board.w - 2 * inset - stackCount * gutter) / (cols + stackCount), (board.h - inset * 2) / rows)
  const field = { x: (w - cols * size) / 2, y: board.y + (board.h - rows * size) / 2, w: cols * size, h: rows * size }
  const stackHeight = size * (1 + Math.max(0, ...state.tiles.filter((t) => t.blind).map((t) => t.z)) * .032)
  const stackY = board.y + (board.h - stackHeight) / 2
  const stacks = stackCount ? [
    { x: field.x - gutter - size, y: stackY, w: size, h: stackHeight },
    { x: field.x + field.w + gutter, y: stackY, w: size, h: stackHeight },
  ] : []
  const rects = state.tiles.map((t) => {
    if (t.blind) {
      const rail = stacks[t.stack]
      return { x: rail.x, y: rail.y + rail.h - size - t.z * size * .032, w: size, h: size }
    }
    return {
      x: field.x + (t.x - minX) * size * pitchX,
      y: field.y + ((t.y - minY) * pitchY + (1 - t.z / maxZ) * layerLift) * size,
      w: size, h: size,
    }
  })
  const tools = TOOLS.map(([id, label], i) => {
    const gap = wide ? 7 : 4, count = wide ? 2 : 4
    const tw = (right.w - 12 - (count - 1) * gap) / count
    return { id, label, x: right.x + 6 + (i % count) * (tw + gap),
      y: right.y + (wide ? 47 + Math.floor(i / count) * 53 : 3), w: tw, h: wide ? 46 : 35 }
  })
  const slotAt = (i) => ({ x: tray.x + 7 + i * s, y: tray.y + 5, w: s - 2, h: s - 2 })
  const heldAt = (i) => ({ x: held.x + i * (heldSize + 5) + 2.5, y: held.y, w: heldSize, h: heldSize })
  const where = (t) => t.where === 'slot' ? slotAt(state.slot.indexOf(t.id))
    : t.where === 'held' ? heldAt(state.held.indexOf(t.id)) : rects[t.id]
  return { w, h, wide, board, field, stacks, size, left, right, tray, held, slotAt, heldAt, tools, rects, where }
}

export const centre = ({ x, y, w, h }) => ({ x: x + w / 2, y: y + h / 2 })

function tileDistance(p, r) {
  // 奶油牌身外沿，排除投影和透明圆角。
  const radius = r.w * .15
  const dx = Math.max(0, Math.abs(p.x - (r.x + r.w * .5)) - (r.w * .453 - radius))
  const dy = Math.max(0, Math.abs(p.y - (r.y + r.h * .485)) - (r.h * .449 - radius))
  return Math.max(0, Math.hypot(dx, dy) - radius)
}

// 先看最上面真正有像素的牌；宽容区域只能把压牌点击让给规则允许拿的牌。
export function tileAt(g, state, board, p, free, tolerance = 0) {
  for (let i = state.held.length - 1; i >= 0; i--) if (inRect(p, g.heldAt(i))) return state.held[i]
  let hit = null, near = null, distance = tolerance
  for (let i = board.length - 1; i >= 0; i--) {
    const id = board[i].id, d = tileDistance(p, g.rects[id])
    if (d === 0 && hit === null) {
      if (free.has(id) || !tolerance) return id
      hit = id
    }
    if (d > 0 && d <= distance && free.has(id)) {
      near = id
      distance = d
    }
  }
  return hit === null ? null : near ?? hit
}
