// 换画面之前的本机存档（键是 pao-<游戏>）转成 arcade/ 里新画面认的格式，老玩家的关卡、最好成绩和没打完的局都接得上。
// 每款返回一组候选，按顺序试，第一个通过新格式校验的就用；旧键不删，也不再写。
import { createLevel as stackLevel } from '../sheep-core.js'
import { levelSeed } from '../kit-core.js'

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
}
const count = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0)
// 旧存档的「最好」和「当前关」可能对不上（新格式要求没打的关不算通过），以当前关为准往回收。
const climb = (p) => {
  const level = Math.max(1, count(p?.level))
  return { level, best: Math.min(count(p?.best), level - 1) }
}

const LEGACY = {
  mahjong() {
    const s = read('pao-mahjong')
    return s && [{ mode: s.mode === 'move' ? 'move' : 'classic', classic: climb(s.classic ?? s), move: climb(s.move) }]
  },
  klotski() {
    const s = read('pao-klotski')
    return s && [{ version: 1, level: s.level, best: count(s.best), records: {} }]
  },
  tilematch() {
    const s = read('pao-sheep')
    if (!count(s?.level)) return null
    return [{ version: 1, state: stackLevel(s.level, levelSeed('tilematch', s.level)), best: count(s.best), elapsed: 0, result: null }]
  },
  nonogram() {
    const s = read('pao-nonogram')
    if (!s) return null
    const games = {}
    for (const [id, g] of Object.entries(s.games ?? {})) {
      if (g) games[id] = { ...g, tool: 1, undo: [], started: g.elapsed > 0, elapsed: Math.round((g.elapsed || 0) * 1000) }   // 旧存档记秒，新的记毫秒
    }
    return [{ version: 1, level: s.level, games, best: {} }]
  },
  solitaire() {
    const s = read('pao-solitaire')
    return s && [{ version: 1, draw: s.draw === 3 ? 3 : 1, elapsed: Math.round((s.elapsed || 0) * 1000), started: true, auto: false, game: s.game, best: {} }]
  },
  duck() {
    const s = read('pao-duck')
    return s && [{ level: s.level, games: s.games ?? {}, best: {}, auto: s.auto !== false, sound: s.sound !== false }]
  },
  sudoku() {
    const games = read('pao-sudoku-save'), best = read('pao-sudoku-best')
    return (games || best) && [{ games: games ?? {}, best: best ?? {} }]
  },
  suika() {
    const game = read('pao-suika-save'), best = count(Number(read('pao-suika-best')))
    return (game || best) && [{ best, game }, { best, game: null }]
  },
}

export function legacySave(game, parse) {
  try {
    for (const data of LEGACY[game]?.() ?? []) {
      const saved = parse(data)
      if (saved) return saved
    }
  } catch { /* 旧存档坏了就当没有 */ }
  return null
}
