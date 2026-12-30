import { DROP_WEIGHTS, LEVELS, restoreState, SUIKA, TOP_LEVEL, WORLD } from '../suika-core.js'

const VERSION = 1
const MAX = Number.MAX_SAFE_INTEGER
const integer = (n, min = 0, max = MAX) => Number.isSafeInteger(n) && n >= min && n <= max
const between = (n, min, max) => Number.isFinite(n) && n >= min && n <= max

export function readSave(data) {
  if (!data || !integer(data.best) || (data.version !== undefined && data.version !== VERSION)) return null
  const { game, mergedTop } = data
  if (game === null) return { best: data.best, state: null }
  const state = restoreState(game)
  if (!state || !['score', 'drops', 'watermelons'].every((key) => integer(game[key]))) return null
  if (data.version === VERSION) {
    const { time, acc, cooldown, danger, combo, comboT, nextId, top, current, next, fruits } = game
    if (!between(time, 0, MAX) || !between(acc, 0, SUIKA.dt) ||
      !between(cooldown, 0, SUIKA.cooldown) || !between(danger, 0, SUIKA.dangerTime) || danger >= SUIKA.dangerTime ||
      !integer(combo) || !(comboT === null ? combo === 0 : between(comboT, 0, time)) ||
      !integer(nextId, 1, MAX - 1) || !integer(top, state.top, TOP_LEVEL) ||
      !integer(current, 0, DROP_WEIGHTS.length - 1) || !integer(next, 0, DROP_WEIGHTS.length - 1) ||
      !(mergedTop === undefined || integer(mergedTop, 0, top))) return null
    const ids = new Set()
    // 合成当帧的中心可能尚未按新半径贴墙，必须保留原始坐标。
    const ceiling = WORLD.dropY - 2 * LEVELS[TOP_LEVEL].r * SUIKA.maxFruits
    for (const [i, f] of fruits.entries()) {
      if (!integer(f.id, 1, nextId - 1) || ids.has(f.id) ||
        !between(f.x, WORLD.left, WORLD.right) || !between(f.y, ceiling, WORLD.floor) ||
        !between(f.vx, -10000, 10000) || !between(f.vy, -10000, 10000) ||
        !between(f.age, 0, MAX) || !between(f.still, 0, f.age)) return null
      ids.add(f.id)
      const { id, x, y, vx, vy, age, still } = f
      Object.assign(state.fruits[i], { id, x, y, vx, vy, age, still })
    }
    Object.assign(state, { time, acc, cooldown, danger, combo, comboT: comboT ?? Infinity, nextId })
  }
  return { best: Math.max(data.best, state.score), state, mergedTop }
}

export function packSave(state, best, mergedTop) {
  const { score, drops, watermelons, top, current, next, time, acc, cooldown, danger, combo, comboT, nextId } = state
  return {
    version: VERSION, best,
    game: state.over ? null : {
      score, drops, watermelons, top, current, next, time, acc, cooldown, danger, combo, comboT: Number.isFinite(comboT) ? comboT : null, nextId,
      // px、py 每个物理步都会覆盖，不影响后续推进。
      fruits: state.fruits.map(({ id, level, x, y, vx, vy, age, still }) => ({ id, level, x, y, vx, vy, age, still })),
    },
    ...(mergedTop != null && !state.over ? { mergedTop } : {}),
  }
}
