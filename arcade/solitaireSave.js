import { isRed, isWon } from '../solitaire-core.js'

export const cardId = (card) => card.suit * 13 + card.rank
export const isDraw = (draw) => draw === 1 || draw === 3
export const HINT_MS = 1900
const whole = (value) => Number.isSafeInteger(value) && value >= 0

function validPiles(g) {
  if (!g || !whole(g.moves) || !whole(g.recycles) || g.recycles > g.moves ||
    !Array.isArray(g.tableau) || g.tableau.length !== 7 ||
    !Array.isArray(g.foundations) || g.foundations.length !== 4) return false
  const piles = [g.stock, g.waste, ...g.tableau, ...g.foundations]
  if (piles.some((p) => !Array.isArray(p) || p.length > 52)) return false
  const all = piles.flat()
  if (all.length !== 52 || !all.every((c) => c && whole(c.suit) && c.suit < 4 &&
    whole(c.rank) && c.rank >= 1 && c.rank <= 13 && typeof c.up === 'boolean') ||
    new Set(all.map(cardId)).size !== 52) return false
  return g.stock.every((c) => !c.up) && g.waste.every((c) => c.up) &&
    g.foundations.every((pile) => pile.every((c, i) => c.up && c.rank === i + 1 && c.suit === pile[0].suit)) &&
    g.tableau.every((pile, p) => pile.filter((c) => !c.up).length <= p &&
      (!pile.length || pile.at(-1).up) && pile.every((c, i) => {
        if (!i || !pile[i - 1].up) return true
        const prev = pile[i - 1]
        return c.up && prev.rank === c.rank + 1 && isRed(prev) !== isRed(c)
      }))
}

function readGame(data, draw) {
  const g = data?.game
  if (g?.draw !== draw || !whole(g.seed) || !whole(data.elapsed) ||
    typeof data.started !== 'boolean' || typeof data.auto !== 'boolean' || !validPiles(g) ||
    !Array.isArray(g.history) || g.history.length > 300 || g.history.length > g.moves ||
    !g.history.every((entry, i) => {
      if (typeof entry !== 'string' || entry.length > 8000) return false
      try {
        const previous = JSON.parse(entry)
        return previous?.moves === g.moves - g.history.length + i && validPiles(previous) && !isWon(previous) &&
          Object.keys(previous).every((field) => ['stock', 'waste', 'tableau', 'foundations', 'moves', 'recycles'].includes(field))
      } catch { return false }
    })) return null
  const won = isWon(g)
  const score = Math.max(1, Math.round(data.elapsed / 100))
  if (won && (data.result?.score !== score || typeof data.result.record !== 'boolean')) return null
  return {
    game: g, elapsed: data.elapsed, started: data.started, auto: !won && data.auto,
    hintMs: !won && whole(data.hintMs) && data.hintMs <= HINT_MS ? data.hintMs : 0,
    result: won ? { score, record: data.result.record } : null,
  }
}

export function readSolitaire(data) {
  if ((data?.version !== 1 && data?.version !== 2) || !isDraw(data.draw)) return null
  const best = {}, games = {}
  for (const draw of [1, 3]) {
    const score = data.best?.[draw]
    if (whole(score) && score > 0) best[draw] = score
    const entry = data.version === 1 ? (data.draw === draw ? data : null) : data.games?.[draw]
    const game = readGame(entry, draw)
    if (game) games[draw] = game
  }
  return { draw: data.draw, best, games }
}
