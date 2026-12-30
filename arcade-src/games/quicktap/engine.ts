export const SLOT_COUNT = 24
export const GAME_DURATION_MS = 30_000
export const CHAIN_WINDOW_MS = 1500
export const MISS_GRACE_MS = 250
export const REFILL_DELAY_MS = 180
export const SPRINT_WINDOW_MS = 5000
export const SPRINT_MULTIPLIER = 2
export const BOSS_START_MS = 5000
export const BOSS_SECOND_SLOT_MS = 15_000
export const BOSS_LIFETIME_MS = 2500
export const BOSS_PENALTY_MS = 2000
export const RAINBOW_CHANCE = 0.04
export const BOSS_ROLL_LIMIT = 0.12
export const FIRST_HIT_POINTS = 2
export const CHAIN_POINT_STEP = 10
export const MAX_HIT_POINTS = 100
export const INITIAL_COLOR_COUNTS = [4, 3, 3, 2] as const
export const INITIAL_BLOCK_COUNT = INITIAL_COLOR_COUNTS.reduce<number>((sum, count) => sum + count, 0)
export const COLORS = ['red', 'yellow', 'green', 'blue'] as const

const MS_PER_SECOND = 1000
const SENSITIVITY_SCALE = 2.2
const FOCUS_SCALE = 5
const FOCUS_BOSS_PENALTY = 6
const METRIC_SCALE = 100
const MAX_METRIC = 99
const TITLES = [
  { min: 4200, title: '部门传说', comment: '经核实，部门传说确有其人。' },
  { min: 3200, title: '键盘残影', comment: '监控只拍到了残影，建议计入出勤。' },
  { min: 2300, title: '高级摸鱼工程师', comment: '已形成可复用的摸鱼方法，建议归档。' },
  { min: 1600, title: '摸鱼主管', comment: '摸鱼节奏管理得当，具备带队条件。' },
  { min: 1000, title: '摸鱼专员', comment: '已能独立完成本岗位的摸鱼指标。' },
  { min: 500, title: '摸鱼见习生', comment: '表现符合见习要求，建议延长摸鱼观察期。' },
  { min: 0, title: '带薪发呆', comment: '已完成发呆指标，薪资照发。' },
]

export type Color = typeof COLORS[number]
export type BlockKind = 'normal' | 'rainbow' | 'boss'
export type Block = Readonly<{
  id: number
  slot: number
  dx: number
  dy: number
  kind: BlockKind
  color: Color | null
  visibleAt: number
  expiresAt?: number
}>

export type GameState = Readonly<{
  seed: number
  nextId: number
  blocks: readonly Block[]
  pending: readonly Block[]
  endAt: number
  endedAt: number | null
  score: number
  chainLength: number
  chainColor: Color | null
  lastHitAt: number
  maxChain: number
  chains: number
  taps: number
  misses: number
  bossHits: number
}>

export type GameEvent =
  | { kind: 'hit' | 'switch'; points: number; length: number; color: Color | null }
  | { kind: 'boss' | 'miss' | 'ignored' }

type ActionResult = { state: GameState; event: GameEvent }
type RandomState = { seed: number }

const SLOTS = Array.from({ length: SLOT_COUNT }, (_, slot) => slot)
const EMPTY_CHAIN = { chainLength: 0, chainColor: null } as const

// 随机数只推进本次操作新建的种子副本。
function random(source: RandomState): number {
  source.seed = (source.seed + 0x6d2b79f5) >>> 0
  let n = source.seed
  n = Math.imul(n ^ (n >>> 15), n | 1)
  n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
  return ((n ^ (n >>> 14)) >>> 0) / 2 ** 32
}

function makeBlock(
  state: RandomState & { nextId: number }, occupied: readonly Block[],
  kind: BlockKind, color: Color | null, visibleAt: number, excludedSlot = -1,
): Block {
  const free = SLOTS.filter((slot) => slot !== excludedSlot && !occupied.some((block) => block.slot === slot))
  return {
    id: state.nextId++, slot: free[Math.floor(random(state) * free.length)],
    dx: random(state) * 2 - 1, dy: random(state) * 2 - 1, kind, color, visibleAt,
    ...(kind === 'boss' ? { expiresAt: visibleAt + BOSS_LIFETIME_MS } : {}),
  }
}

export function createGame(seed: number): GameState {
  const blocks: Block[] = []
  const state = {
    seed: seed >>> 0, nextId: 1, blocks, pending: [],
    endAt: GAME_DURATION_MS, endedAt: null, score: 0, ...EMPTY_CHAIN,
    lastHitAt: -Infinity, maxChain: 0, chains: 0, taps: 0, misses: 0, bossHits: 0,
  }
  const colors: Color[] = [...COLORS]
  for (const count of INITIAL_COLOR_COUNTS) {
    const [color] = colors.splice(Math.floor(random(state) * colors.length), 1)
    for (let i = 0; i < count; i++) blocks.push(makeBlock(state, blocks, 'normal', color, 0))
  }
  return state
}

function refill(state: GameState, removed: Block, t: number, normalOnly = false): GameState {
  const next = { ...state }
  const occupied = [...state.blocks, ...state.pending]
  const roll = normalOnly ? 1 : random(next)
  const bossLimit = t < BOSS_START_MS ? 0 : t < BOSS_SECOND_SLOT_MS ? 1 : 2
  const kind = roll < RAINBOW_CHANCE ? 'rainbow'
    : roll < BOSS_ROLL_LIMIT && occupied.filter((block) => block.kind === 'boss').length < bossLimit ? 'boss'
      : 'normal'
  const color = kind === 'normal' ? COLORS[Math.floor(random(next) * COLORS.length)] : null
  const block = makeBlock(next, occupied, kind, color, t + REFILL_DELAY_MS, removed.slot)
  return { ...next, pending: [...next.pending, block] }
}

export function tick(state: GameState, t: number): GameState {
  if (state.endedAt !== null) return state
  if (t >= state.endAt) return { ...state, endedAt: t }

  // 按到期时刻补位，跳过若干帧也不会延后新方块出现。
  let next = state
  for (const block of [...state.blocks, ...state.pending]) {
    if (block.expiresAt === undefined || block.expiresAt > t) continue
    next = refill({
      ...next,
      blocks: next.blocks.filter((item) => item.id !== block.id),
      pending: next.pending.filter((item) => item.id !== block.id),
    }, block, block.expiresAt, true)
  }
  const ready = next.pending.filter((block) => block.visibleAt <= t)
  if (ready.length) {
    next = {
      ...next, blocks: [...next.blocks, ...ready],
      pending: next.pending.filter((block) => block.visibleAt > t),
    }
  }
  if (next.chainLength > 0 && t - next.lastHitAt > CHAIN_WINDOW_MS) return { ...next, ...EMPTY_CHAIN }
  return next
}

export function tap(state: GameState, blockId: number, t: number): ActionResult {
  const current = tick(state, t)
  const block = current.blocks.find((item) => item.id === blockId)
  if (current.endedAt !== null || !block) return { state: current, event: { kind: 'ignored' } }

  const withoutBlock = { ...current, blocks: current.blocks.filter((item) => item.id !== blockId) }
  if (block.kind === 'boss') {
    const endAt = current.endAt - BOSS_PENALTY_MS
    const next = { ...withoutBlock, ...EMPTY_CHAIN, endAt, bossHits: current.bossHits + 1 }
    return {
      state: t >= endAt ? { ...next, endedAt: t } : refill(next, block, t),
      event: { kind: 'boss' },
    }
  }

  const switched = block.color !== null && current.chainColor !== null && block.color !== current.chainColor
  const length = switched ? 1 : current.chainLength + 1
  const color = block.color ?? current.chainColor
  const base = length === 1 ? FIRST_HIT_POINTS : Math.min((length - 1) * CHAIN_POINT_STEP, MAX_HIT_POINTS)
  const points = current.endAt - t <= SPRINT_WINDOW_MS ? base * SPRINT_MULTIPLIER : base
  return {
    state: refill({
      ...withoutBlock, score: current.score + points, chainLength: length, chainColor: color, lastHitAt: t,
      maxChain: Math.max(current.maxChain, length), chains: current.chains + (length === 1 ? 1 : 0),
      taps: current.taps + 1,
    }, block, t),
    event: { kind: switched ? 'switch' : 'hit', points, length, color },
  }
}

export function miss(state: GameState, t: number): ActionResult {
  const current = tick(state, t)
  if (current.endedAt !== null || t - current.lastHitAt <= MISS_GRACE_MS) {
    return { state: current, event: { kind: 'ignored' } }
  }
  return { state: { ...current, ...EMPTY_CHAIN, misses: current.misses + 1 }, event: { kind: 'miss' } }
}

function metric(value: number, scale: number, penalty = 0): number {
  return Math.min(MAX_METRIC, Math.max(0, Math.round(METRIC_SCALE * (1 - Math.exp(-value / scale))) - penalty))
}

export function summarize(state: GameState) {
  const { score, maxChain, taps, misses, bossHits, chains, endedAt, endAt } = state
  // 正式结算用实际时长；未结束时按当前预定时长预览。
  const tapsPerSecond = taps ? taps / ((endedAt ?? endAt) / MS_PER_SECOND) : 0
  const avgChain = taps ? taps / chains : 0
  const { title, comment } = TITLES.find(({ min }) => score >= min)!
  return {
    score, maxChain, taps, misses, bossHits, tapsPerSecond, avgChain, title, comment,
    sensitivity: metric(tapsPerSecond, SENSITIVITY_SCALE),
    focus: metric(avgChain, FOCUS_SCALE, bossHits * FOCUS_BOSS_PENALTY),
  }
}
