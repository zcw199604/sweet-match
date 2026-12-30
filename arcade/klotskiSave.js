import { COLS, LEVELS, ROWS, createLevel, fits, solved, undo } from '../klotski-core.js'

export const DIRECTIONS = [[-1, 0], [0, -1], [0, 1], [1, 0]]
const levelNumber = (value) => Number.isInteger(value) && value >= 1 && value <= LEVELS.length
const counter = (value) => Number.isSafeInteger(value) && value >= 0
const integerPosition = (value) => Number.isInteger(value?.r) && Number.isInteger(value?.c)

function reachable(state, block, target) {
  if (!integerPosition(target) || !fits(state, block, target.r, target.c)) return false
  const encode = (r, c) => r * COLS + c
  const queue = [[block.r, block.c]]
  const visited = new Set([encode(block.r, block.c)])
  for (const [r, c] of queue) {
    for (const [dr, dc] of DIRECTIONS) {
      const nr = r + dr, nc = c + dc, i = encode(nr, nc)
      if (visited.has(i) || !fits(state, block, nr, nc)) continue
      if (nr === target.r && nc === target.c) return true
      visited.add(i)
      queue.push([nr, nc])
    }
  }
  return false
}

export function readKlotski(data) {
  if (data?.version !== 1 || !levelNumber(data.level) || !counter(data.best) || data.best > LEVELS.length) return null
  const records = {}
  for (let n = 1; n <= data.best; n++) {
    const moves = data.records?.[n]
    if (counter(moves) && moves > 0) records[n] = moves
  }
  const state = createLevel(data.level)
  const fallback = { state, best: data.best, records }
  if (!counter(data.moves) || !Array.isArray(data.history) || data.history.length !== data.moves ||
    !Array.isArray(data.positions) || data.positions.length !== state.blocks.length ||
    !data.positions.every(integerPosition)) return fallback
  const blocks = state.blocks.map((b, i) => ({ ...b, r: data.positions[i].r, c: data.positions[i].c }))
  const history = []
  for (const [moves, entry] of data.history.entries()) {
    if (!integerPosition(entry) || !counter(entry.id) || !blocks[entry.id] || entry.moves !== moves) return fallback
    history.push({ id: entry.id, r: entry.r, c: entry.c, moves })
  }
  const loaded = { ...state, blocks, history, moves: data.moves }
  if (blocks.some((b) => !fits(loaded, b, b.r, b.c)) ||
    (solved(loaded) && (!records[state.level] || records[state.level] > loaded.moves))) return fallback
  // 倒走到原始布局，逐步核对撤销不会穿过其他棋块或回到已通关的盘面。
  const copy = { ...loaded, blocks: blocks.map((b) => ({ ...b })), history: history.slice() }
  while (copy.history.length) {
    const last = copy.history.at(-1), b = copy.blocks[last.id]
    if ((last.r === b.r && last.c === b.c) || !reachable(copy, b, last)) return fallback
    undo(copy)
    if (solved(copy)) return fallback
  }
  return copy.blocks.every((b, i) => b.r === state.blocks[i].r && b.c === state.blocks[i].c)
    ? { state: loaded, best: data.best, records }
    : fallback
}

// 同形棋块可互换；位掩码只供开发环境造可恢复的终局。
export function devSolution(state) {
  const { blocks } = state
  const states = [{ positions: blocks.map(({ r, c }) => r * COLS + c), parent: null }]
  const masks = blocks.map(({ w, h }) => Array.from({ length: COLS * ROWS }, (_, i) => {
    const r = Math.floor(i / COLS), c = i % COLS
    if (c + w > COLS || r + h > ROWS) return 0
    let bits = 0
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) bits |= 1 << (i + dy * COLS + dx)
    return bits
  }))
  const groups = [0, 1, 2, 3].map((kind) => blocks.filter((b) => b.kind === kind).map((b) => b.id))
  const key = (positions) => groups.map((group) => group.map((i) => positions[i]).sort((a, b) => a - b).join(',')).join('/')
  const seen = new Set([key(states[0].positions)])
  for (const entry of states) {
    const { positions } = entry
    if (positions[0] === 3 * COLS + 1) {
      const path = []
      for (let node = entry; node.parent; node = node.parent) path.push(node.step)
      return path.reverse()
    }
    let taken = 0
    for (const [i, pos] of positions.entries()) taken |= masks[i][pos]
    for (const [id, pos] of positions.entries()) {
      const r = Math.floor(pos / COLS), c = pos % COLS
      const rest = taken ^ masks[id][pos]
      for (const [dr, dc] of DIRECTIONS) {
        const nr = r + dr, nc = c + dc
        if (nr < 0 || nc < 0 || nr >= ROWS || nc >= COLS) continue
        const next = nr * COLS + nc, mask = masks[id][next]
        if (!mask || (mask & rest)) continue
        const target = positions.slice()
        target[id] = next
        const hash = key(target)
        if (seen.has(hash)) continue
        seen.add(hash)
        states.push({ positions: target, parent: entry, step: [id, dr, dc] })
      }
    }
  }
  return []
}
