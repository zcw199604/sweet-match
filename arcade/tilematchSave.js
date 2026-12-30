import { KINDS, PROPS, SLOT, levelShape, outcome } from '../sheep-core.js'

export const MAX_LEVEL = 9999
const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max
const validLevel = (n) => integer(n, 1, MAX_LEVEL)

export function parseTilematch(data) {
  const s = data?.state
  if (data?.version !== 1 || !validLevel(s?.level) || !integer(s.seed, 0, 0xffffffff) ||
    !integer(data.best, 0, MAX_LEVEL) || !integer(data.elapsed, 0, Number.MAX_SAFE_INTEGER)) return null
  const shape = levelShape(s.level)
  const n = shape.kinds * shape.groups * 3
  if (!Array.isArray(s.tiles) || s.tiles.length !== n || !integer(s.moves, 0, n + 4) ||
    !Object.keys(PROPS).every((k) => integer(s.props?.[k], 0, PROPS[k]))) return null

  const slot = new Set(), held = new Set(), spots = new Set()
  const kinds = Array(KINDS).fill(0), gone = Array(KINDS).fill(0), inSlot = Array(KINDS).fill(0)
  for (let i = 0; i < n; i++) {
    const t = s.tiles[i]
    if (t?.id !== i || !integer(t.type, 0, KINDS - 1) ||
      !Number.isFinite(t.x) || t.x < 0 || t.x > 6 ||
      !Number.isFinite(t.y) || t.y < 0 || t.y > 8.35 ||
      !integer(t.z, 0, 39) || !integer(t.stack, -1, shape.stacks - 1) || t.blind !== (t.stack >= 0) ||
      !['slot', 'held', 'gone', 'board'].includes(t.where)) return null
    const spot = `${t.x}/${t.y}/${t.z}`
    if (spots.has(spot)) return null
    spots.add(spot)
    kinds[t.type]++
    if (t.where === 'gone') gone[t.type]++
    if (t.where === 'slot') { slot.add(i); inSlot[t.type]++ }
    if (t.where === 'held') held.add(i)
  }
  const permutation = (items, ids) => Array.isArray(items) && items.length === ids.size &&
    new Set(items).size === ids.size && items.every((id) => ids.has(id))
  if (slot.size > SLOT || held.size > 3 || !permutation(s.slot, slot) || !permutation(s.held, held) ||
    (held.size && s.props.out !== 0) || inSlot.some((count) => count > 2) || gone.some((count) => count % 3 !== 0) ||
    kinds.filter(Boolean).length !== shape.kinds || kinds.some((count) => count && count !== shape.groups * 3) ||
    !permutation(s.witness, new Set(s.tiles.map((t) => t.id)))) return null
  if (s.last !== null && (!slot.has(s.last?.id) || !['board', 'held'].includes(s.last.from) ||
    (s.last.from === 'held' && s.props.out !== 0))) return null

  const status = outcome(s)
  if (status === 'playing') return data.result === null ? data : null
  const result = data.result
  if (result?.status !== status || typeof result.record !== 'boolean' || typeof result.note !== 'string' ||
    result.note.length > 160 || (status === 'won' && data.best < s.level)) return null
  return data
}
