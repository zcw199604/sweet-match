/**
 * 工位微练合集：四项训练的确定性节拍时间轴生成器。
 * 改编自 dhjz/office-run (MIT License, Copyright (c) 2026 office-run contributors)。
 */

import type {
  BannerColor,
  ExerciseId,
  FootAction,
  FootSubStage,
  NeckPose,
  StageMeta,
  YtwlLetter,
  YtwlPoseKey,
} from './exercises.ts'
import { resolveMeta, type ModeId } from './modes.ts'

export interface TimelineBanner {
  start: number
  end: number
  text: string
  color: BannerColor
}

export interface TimelineRoll {
  time: number
  duration: number
}

export interface FootNote {
  id: number
  time: number
  type: FootAction
  stage: number
  sub: FootSubStage
  fast: boolean
  beatIdx: number
  badge: string
  rhythm: string
}

export type KegelTone = 'mint' | 'indigo' | 'amber'

export interface KegelNote {
  id: number
  time: number
  hold: number
  relaxAt: number
  stage: number
  isLong: boolean
  tone: KegelTone
  rest: number
}

export interface NeckNote {
  id: number
  time: number
  hold: number
  relaxAt: number
  rest: number
  stage: number
  lane: FootAction
  pose: Exclude<NeckPose, 'idle'>
}

export interface YtwlNote {
  id: number
  time: number
  period: number
  stepDur?: number
  twoStage: boolean
  letter: YtwlLetter
  round: number
  stageTitle: string
  rhythmTip: string
  startPose?: YtwlPoseKey
  activePose?: YtwlPoseKey
  poses?: readonly [YtwlPoseKey, YtwlPoseKey, YtwlPoseKey, YtwlPoseKey]
}

export interface YtwlBar {
  key: string
  time: number
  dur: number
  barClass: string
  text: string
}

interface TimelineBase<Id extends ExerciseId> {
  kind: Id
  mode: ModeId<Id>
  stages: readonly StageMeta[]
  totalReps: number
  fallWindow: number
  endAt: number
  banners: TimelineBanner[]
  rolls: TimelineRoll[]
  totalDuration: number
}

export interface FootTimeline extends TimelineBase<'foot'> {
  notes: FootNote[]
}

export interface KegelTimeline extends TimelineBase<'kegel'> {
  notes: KegelNote[]
}

export interface NeckTimeline extends TimelineBase<'neck'> {
  notes: NeckNote[]
}

export interface YtwlTimeline extends TimelineBase<'ytwl'> {
  notes: YtwlNote[]
  bars: YtwlBar[]
  totalRounds: number
}

export type ExerciseTimeline = FootTimeline | KegelTimeline | NeckTimeline | YtwlTimeline

function timelineFields<Id extends ExerciseId>(kind: Id, mode: ModeId<Id>, fallWindow: number, endAt: number) {
  const { stages, totalReps } = resolveMeta(kind, mode)
  return { kind, mode, stages, totalReps, fallWindow, endAt }
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const item = result[i]
    result[i] = result[j]
    result[j] = item
  }
  return result
}

function shuffleSeparated<T>(items: readonly T[], rng: () => number): T[] {
  let result: T[]
  do {
    result = shuffle(items, rng)
  } while (result.some((item, i) => i > 0 && item === result[i - 1]))
  return result
}

export const CLASSIC_FOOT_TEXT: Record<FootSubStage, Pick<FootNote, 'badge' | 'rhythm'>> = {
  '1a': { badge: '第1关 · 双脚同勾', rhythm: '节奏：每拍双脚一起勾' },
  '2a': { badge: '第2关 · 左右交替', rhythm: '节奏：左右交替 · 左脚先' },
  '2b': { badge: '第2关 · 左右交替 · 2X 提速', rhythm: '节奏：2倍速 · 右脚先' },
  '3a': { badge: '第3关 · 变奏冲刺', rhythm: '节奏：左 · 左 · 右 · 双' },
  '3b': { badge: '第3关 · 变奏冲刺 · 2X 提速', rhythm: '节奏：最后冲刺 · 2倍速' },
}

const FOOT_BEAT = 60 / 105

export function buildFootTimeline(mode: ModeId<'foot'> = 'classic', rng = Math.random): FootTimeline {
  if (mode !== 'classic') return buildFootVariant(mode, rng)
  const BEAT = FOOT_BEAT
  const HALF = BEAT / 2
  const notes: Omit<FootNote, 'badge' | 'rhythm'>[] = []
  const banners: TimelineBanner[] = []
  const rolls: TimelineRoll[] = []
  let t = 1.4
  let id = 1

  for (let i = 0; i < 30; i++) {
    notes.push({ id: id++, time: t, type: 'B', stage: 1, sub: '1a', fast: false, beatIdx: i })
    t += BEAT
  }

  banners.push({ start: t - 0.1, end: t + 1.5, text: '第2关 · 左右交替（左脚先）', color: 'cyan' })
  t += BEAT * 1.8
  for (let i = 0; i < 20; i++) {
    notes.push({ id: id++, time: t, type: i % 2 === 0 ? 'L' : 'R', stage: 2, sub: '2a', fast: false, beatIdx: i })
    t += BEAT
  }

  banners.push({ start: t - 0.1, end: t + 1.8, text: '提速！2倍速 · 右脚先来', color: 'cyan' })
  rolls.push({ time: t + 0.15, duration: BEAT * 2.1 })
  t += BEAT * 2.4
  for (let i = 0; i < 20; i++) {
    notes.push({ id: id++, time: t, type: i % 2 === 0 ? 'R' : 'L', stage: 2, sub: '2b', fast: true, beatIdx: i })
    t += HALF
  }

  banners.push({ start: t - 0.1, end: t + 1.6, text: '第3关 · 变奏（左 · 左 · 右 · 双）', color: 'orange' })
  t += BEAT * 1.9
  const p3: FootAction[] = ['L', 'L', 'R', 'B']
  for (let i = 0; i < 20; i++) {
    notes.push({ id: id++, time: t, type: p3[i % 4], stage: 3, sub: '3a', fast: false, beatIdx: i })
    t += BEAT
  }

  banners.push({ start: t - 0.1, end: t + 1.6, text: '最后 10 次 · 2倍速冲刺！', color: 'orange' })
  rolls.push({ time: t + 0.15, duration: BEAT * 1.9 })
  t += BEAT * 2.2
  const f10: FootAction[] = ['L', 'L', 'R', 'B', 'L', 'L', 'R', 'B', 'B', 'B']
  for (let i = 0; i < 10; i++) {
    notes.push({ id: id++, time: t, type: f10[i], stage: 3, sub: '3b', fast: true, beatIdx: i })
    t += HALF
  }

  return {
    ...timelineFields('foot', mode, 1.45, notes[notes.length - 1].time + 0.5),
    notes: notes.map((n) => ({ ...n, ...CLASSIC_FOOT_TEXT[n.sub] })),
    banners, rolls, totalDuration: Math.ceil(t + 0.6),
  }
}

function buildFootVariant(mode: Exclude<ModeId<'foot'>, 'classic'>, rng: () => number): FootTimeline {
  const notes: FootNote[] = []
  const banners: TimelineBanner[] = []
  const rolls: TimelineRoll[] = []
  const { stages } = resolveMeta('foot', mode)
  let t = mode === 'slow' ? 2.4 : 1.4
  const push = (types: readonly FootAction[], stage: number, fast: boolean, rhythm: string) => {
    const sub: FootSubStage = stage === 1 ? '1a' : stage === 2 ? (fast ? '2b' : '2a') : (fast ? '3b' : '3a')
    for (const [beatIdx, type] of types.entries()) {
      notes.push({
        id: notes.length + 1, time: t, type, stage, sub, fast, beatIdx,
        badge: `第${stage}关 · ${stages[stage - 1].tag.slice(3)}${fast && mode === 'random' ? ' · 2X 提速' : ''}`,
        rhythm: `节奏：${rhythm}`,
      })
      t += mode === 'slow' ? 1.2 : fast ? FOOT_BEAT / 2 : FOOT_BEAT
    }
  }

  const speedUp = (stage: number) => {
    const lastStage = stage === 3
    banners.push({ start: t - 0.1, end: t + (lastStage ? 1.6 : 1.8), text: '2 倍速！', color: lastStage ? 'orange' : 'cyan' })
    rolls.push({ time: t + 0.15, duration: FOOT_BEAT * (lastStage ? 1.9 : 2.1) })
    t += FOOT_BEAT * (lastStage ? 2.2 : 2.4)
  }

  const alternate = (count: number) => Array.from({ length: count }, (_, i): FootAction => i % 2 ? 'R' : 'L')
  if (mode === 'slow') {
    push(Array<FootAction>(10).fill('B'), 1, false, '每 1.2 秒双脚同勾')
    push(alternate(20), 2, false, '每 1.2 秒左右交替')
    push(Array<FootAction>(10).fill('B'), 3, false, '每 1.2 秒双脚同勾')
  } else if (mode === 'alternate') {
    push(alternate(30), 1, false, '常速左右交替')
    speedUp(2)
    push(alternate(40), 2, true, '2 倍速左右交替')
    banners.push({ start: t - 0.1, end: t + 1.6, text: '恢复常速', color: 'orange' })
    t += FOOT_BEAT * 1.9
    push(alternate(30), 3, false, '常速左右交替')
  } else {
    const patterns: readonly (readonly FootAction[])[] = [
      ['L', 'R', 'L', 'R'], ['L', 'L', 'R', 'B'], ['B', 'L', 'B', 'R'],
      ['R', 'B', 'L', 'B'], ['L', 'R', 'B', 'B'],
    ]
    const mirror = { L: 'R', R: 'L', B: 'B' } as const
    const actionText = { L: '左', R: '右', B: '双' }
    const shapes = shuffleSeparated([...patterns, ...patterns], rng)
    let block = 0
    for (const [i, speeds] of [[false, false, true], [false, false, true, true], [false, false, true]].entries()) {
      const stage = i + 1
      let order: boolean[]
      do {
        order = shuffle(speeds, rng)
      } while (i === 0 && order[0])
      for (const fast of order) {
        if (fast) speedUp(stage)
        const shape = shapes[block++]
        push([...shape, ...shape.map((type) => mirror[type])], stage, fast,
          `${fast ? '2 倍速 · ' : ''}${shape.map((type) => actionText[type]).join(' · ')} · 左右换边`)
      }
    }
  }
  const endAt = t
  return { ...timelineFields('foot', mode, mode === 'slow' ? 2.4 : 1.45, endAt), notes, banners, rolls, totalDuration: endAt }
}

export const KEGEL_TONES = ['mint', 'indigo', 'amber'] as const

export function buildKegelTimeline(mode: ModeId<'kegel'> = 'classic', rng = Math.random): KegelTimeline {
  if (mode !== 'classic') return buildKegelVariant(mode, rng)
  const notes: Omit<KegelNote, 'tone' | 'rest'>[] = []
  const banners: TimelineBanner[] = []
  const rolls: TimelineRoll[] = []
  let t = 1.45
  let id = 1

  for (let i = 0; i < 15; i++) {
    notes.push({ id: id++, time: t, hold: 0.68, relaxAt: t + 0.68, stage: 1, isLong: true })
    t += 1.32
  }

  banners.push({ start: t - 0.25, end: t + 1.45, text: 'STAGE 2 · 燃动快提（一收一放）', color: 'indigo' })
  t += 1.15
  for (let i = 0; i < 25; i++) {
    notes.push({ id: id++, time: t, hold: 0.28, relaxAt: t + 0.36, stage: 2, isLong: false })
    t += 0.72
  }

  banners.push({ start: t - 0.1, end: t + 1.75, text: 'STAGE 3 · 长保持巩固冲刺！', color: 'amber' })
  rolls.push({ time: t + 0.1, duration: 1.35 })
  t += 1.55
  for (let i = 0; i < 10; i++) {
    notes.push({ id: id++, time: t, hold: 1.02, relaxAt: t + 1.02, stage: 3, isLong: true })
    t += 1.62
  }

  const last = notes[notes.length - 1]
  const endAt = last.time + last.hold + 0.5
  return {
    ...timelineFields('kegel', mode, 1.55, endAt),
    notes: notes.map((n, i) => ({ ...n, tone: KEGEL_TONES[n.stage - 1], rest: (notes[i + 1]?.time ?? endAt) - n.relaxAt })),
    banners, rolls, totalDuration: Math.round(t),
  }
}

export const LADDER_HOLDS = [2, 4, 6, 8, 6, 4, 2] as const

function buildKegelVariant(mode: Exclude<ModeId<'kegel'>, 'classic'>, rng: () => number): KegelTimeline {
  const notes: KegelNote[] = []
  const { stages } = resolveMeta('kegel', mode)
  let t = 2
  const push = (stage: number, hold: number, rest: number, tone = KEGEL_TONES[stage - 1]) => {
    const relaxAt = t + hold
    notes.push({ id: notes.length + 1, time: t, hold, relaxAt, stage, isLong: hold >= 2, tone, rest })
    t = Math.round((relaxAt + rest) * 10) / 10
  }

  let previousBlock: KegelTone | undefined
  for (const [i, { reps }] of stages.entries()) {
    const stage = i + 1
    if (mode === 'random') {
      const blocks = shuffle(KEGEL_TONES, rng)
      if (blocks[0] === 'amber' && (!previousBlock || previousBlock === 'amber')) {
        const first = blocks[0]
        blocks[0] = blocks[1]
        blocks[1] = first
      }
      const short = [2, 2.5, 3][Math.floor(rng() * 3)]
      const long = [4, 5, 6][Math.floor(rng() * 3)]
      for (const block of blocks) {
        if (block === 'indigo') {
          for (let j = 0; j < 4; j++) push(stage, 0.5, j === 3 ? 2 : 0.8, block)
        } else {
          const hold = block === 'mint' ? short : long
          push(stage, hold, hold, block)
        }
      }
      previousBlock = blocks[2]
    } else {
      for (let j = 0; j < reps; j++) {
        if (mode === 'burst') push(stage, 0.5, j !== reps - 1 ? 0.8 : stage === 3 ? 2 : 8)
        else if (mode === 'ladder') {
          const hold = LADDER_HOLDS[notes.length]
          push(stage, hold, hold)
        } else if (mode === 'starter') push(stage, 3, 4)
        else push(stage, 5, 5)
      }
    }
  }
  return {
    ...timelineFields('kegel', mode, mode === 'burst' ? 2 : 4, t),
    notes, banners: [], rolls: [], totalDuration: t,
  }
}

const NECK_SECTIONS = [
  { hold: 1.18, period: 2.05, lanes: ['L', 'R'], poses: ['tiltL', 'tiltR'] },
  { hold: 1.28, period: 2.2, lanes: ['L', 'R'], poses: ['turnL', 'turnR'], banner: { text: '第2关 · 极慢左右转头看肩', color: 'cyan' } },
  { hold: 1.22, period: 2.15, lanes: ['B', 'B'], poses: ['stretch', 'stretch'], banner: { text: '第3关 · 头顶向上拔高 · 双肩下沉！', color: 'mint' } },
  { hold: 1.28, period: 2.2, lanes: ['L', 'R'], poses: ['nodDown', 'nodUp'], banner: { text: '第4关 · 极慢上下俯仰点头', color: 'violet' } },
] as const

export function buildNeckTimeline(mode: ModeId<'neck'> = 'classic', rng = Math.random): NeckTimeline {
  const notes: NeckNote[] = []
  const banners: TimelineBanner[] = []
  let t = mode === 'deep' ? 2 : 1.5
  const push = (i: number, side: number, hold: number, period: number) => {
    const section = NECK_SECTIONS[i]
    notes.push({
      id: notes.length + 1, time: t, hold, relaxAt: t + hold, rest: period - hold, stage: i + 1,
      lane: section.lanes[side], pose: section.poses[side],
    })
    t += period
  }

  if (mode === 'random') {
    for (const i of shuffleSeparated([0, 0, 1, 1, 2, 2, 3, 3], rng)) {
      const first = i < 2 && rng() < 0.5 ? 1 : 0
      push(i, first, 2, 3.5)
      push(i, 1 - first, 2, 3.5)
    }
  } else {
    for (const [i, section] of NECK_SECTIONS.entries()) {
      if ('banner' in section) {
        banners.push({ start: t - 0.3, end: t + 1.6, ...section.banner })
        t += 1.4
      }
      for (let j = 0; j < (mode === 'classic' ? 8 : 4); j++) {
        push(i, j % 2, mode === 'deep' ? 3 : section.hold, mode === 'deep' ? 5 : section.period)
      }
    }
  }

  const last = notes[notes.length - 1]
  const endAt = mode === 'classic' ? last.time + last.hold + 0.5 : t
  return {
    ...timelineFields('neck', mode, mode === 'deep' ? 4 : mode === 'random' ? 3 : 1.9, endAt),
    notes, banners, rolls: [], totalDuration: mode === 'classic' ? Math.ceil(t + 0.6) : endAt,
  }
}

export function buildYtwlTimeline(mode: ModeId<'ytwl'> = 'classic', rng = Math.random): YtwlTimeline {
  const STD = 2.0
  const STEP = 0.8
  const notes: YtwlNote[] = []
  const bars: YtwlBar[] = []
  const banners: TimelineBanner[] = []
  const rolls: TimelineRoll[] = []
  let t = 1.5
  let id = 1

  const pushSingle = (
    count: number,
    cfg: {
      round: number
      letter: 'Y' | 'T' | ((i: number) => 'Y' | 'T')
      stageTitle: string
      rhythmTip: string
    },
  ) => {
    for (let i = 0; i < count; i++) {
      const letter = typeof cfg.letter === 'function' ? cfg.letter(i) : cfg.letter
      const noteId = id++
      notes.push({
        id: noteId,
        time: t,
        period: STD,
        twoStage: false,
        letter,
        round: cfg.round,
        stageTitle: cfg.stageTitle,
        rhythmTip: cfg.rhythmTip,
        startPose: 'FWD',
        activePose: letter,
      })
      bars.push({
        key: `${noteId}-1`,
        time: t,
        dur: 0.96,
        barClass: letter === 'Y' ? 'c-mint' : 'c-sky',
        text: letter === 'Y' ? 'Y · 上举' : 'T · 平展',
      })
      t += STD
    }
  }

  const pushTwoStage = (
    count: number,
    cfg: {
      round: number
      letter: 'W' | 'L'
      stageTitle: string
      rhythmTip: string
    },
  ) => {
    const isW = cfg.letter === 'W'
    for (let i = 0; i < count; i++) {
      const noteId = id++
      notes.push({
        id: noteId,
        time: t,
        period: STEP * 4,
        stepDur: STEP,
        twoStage: true,
        letter: cfg.letter,
        round: cfg.round,
        stageTitle: cfg.stageTitle,
        rhythmTip: cfg.rhythmTip,
        poses: isW ? ['W1', 'W2', 'W1', 'FWD'] : ['L1', 'L2', 'L1', 'L0'],
      })
      bars.push({
        key: `${noteId}-s1`,
        time: t,
        dur: STEP * 0.88,
        barClass: isW ? 'c-W1' : 'c-L1',
        text: isW ? '① 水平后拉' : '① 外旋成 L',
      })
      bars.push({
        key: `${noteId}-s2`,
        time: t + STEP,
        dur: STEP * 0.92,
        barClass: isW ? 'c-W2' : 'c-L2',
        text: isW ? '② 上翻成 W' : '② 两侧展臂',
      })
      t += STEP * 4
    }
  }

  const finish = (totalRounds: number): YtwlTimeline => {
    const last = notes[notes.length - 1]
    const endAt = last.time + last.period + 0.5
    return {
      ...timelineFields('ytwl', mode, 2, endAt), totalRounds, notes, bars, banners, rolls,
      totalDuration: mode === 'classic' ? Math.ceil(t + 0.8) : endAt,
    }
  }

  const firstRound = {
    Y: { round: 1, letter: 'Y', stageTitle: '第1轮 · Y 字斜上举激活', rhythmTip: '胸前水平起势 → 2拍上举呈Y → 2拍收回胸前' },
    T: { round: 1, letter: 'T', stageTitle: '第1轮 · T 字水平开肩', rhythmTip: '胸前水平起势 → 2拍平展呈T → 2拍合回胸前' },
    W: { round: 1, letter: 'W', stageTitle: '第1轮 · W 字两段式外旋', rhythmTip: '4拍节律：①水平后拉 → ②上翻成W → ③下翻回平 → ④前伸' },
    L: { round: 1, letter: 'L', stageTitle: '第1轮 · L 字两段式展臂', rhythmTip: '4拍节律：①贴身外旋L → ②两侧伸直 → ③屈肘回L → ④腹前合拢' },
  } as const

  const switchLetter = (letter: YtwlLetter, gap = 1.5) => {
    const color = { Y: 'mint', T: 'cyan', W: 'purple', L: 'amber' } as const
    banners.push({ start: t - 0.2, end: t + gap - 0.15, text: `下一段 · ${letter} 字`, color: color[letter] })
    t += gap
  }

  if (mode === 'random') {
    const letters = shuffleSeparated<YtwlLetter>(['Y', 'Y', 'T', 'T', 'W', 'W', 'L', 'L'], rng)
    for (const [i, letter] of letters.entries()) {
      if (i) switchLetter(letter)
      if (letter === 'Y' || letter === 'T') pushSingle(4, firstRound[letter])
      else pushTwoStage(3, firstRound[letter])
    }
    return finish(1)
  }

  if (mode === 'wl') {
    for (const round of [1, 2]) {
      if (round === 2) switchLetter('W', 2.4)
      pushTwoStage(6, { ...firstRound.W, round, stageTitle: `第${round}轮 · W 字两段式外旋` })
      switchLetter('L', 1.6)
      pushTwoStage(6, { ...firstRound.L, round, stageTitle: `第${round}轮 · L 字两段式展臂` })
    }
    return finish(2)
  }

  // 第 1 轮 · 经典激活（28 次）
  pushSingle(8, firstRound.Y)
  banners.push({ start: t - 0.2, end: t + 1.35, text: '切换 T 字 · 胸前水平向两侧打开', color: 'cyan' })
  t += 1.5

  pushSingle(8, firstRound.T)
  banners.push({ start: t - 0.2, end: t + 1.45, text: '切换 W 两段式 · ①后拉 → ②上翻W → ③下翻 → ④前伸', color: 'purple' })
  t += 1.6

  pushTwoStage(6, firstRound.W)
  banners.push({ start: t - 0.2, end: t + 1.45, text: '切换 L 两段式 · ①外旋L → ②展臂 → ③回L → ④合拢', color: 'amber' })
  t += 1.6

  pushTwoStage(6, firstRound.L)

  if (mode === 'single') return finish(1)

  // 第 2 轮 · 深度强化（28 次）
  banners.push({ start: t - 0.1, end: t + 2.1, text: '第 2 轮 · 深度强化（全程沉肩不塌腰）', color: 'mint' })
  rolls.push({ time: t + 0.3, duration: 1.5 })
  t += 2.4

  pushSingle(8, { round: 2, letter: 'Y', stageTitle: '第2轮 · Y 字斜上举强化', rhythmTip: '胸前水平起势 → 2拍上举夹下背 → 2拍控制收回' })
  banners.push({ start: t - 0.2, end: t + 1.35, text: '第2轮 · T 字平展夹背强化', color: 'cyan' })
  t += 1.5

  pushSingle(8, { round: 2, letter: 'T', stageTitle: '第2轮 · T 字水平夹背强化', rhythmTip: '双臂保持肩高 → 拇指朝后夹紧肩胛骨' })
  banners.push({ start: t - 0.2, end: t + 1.45, text: '第2轮 · W 字两段式强化', color: 'purple' })
  t += 1.6

  pushTwoStage(6, { round: 2, letter: 'W', stageTitle: '第2轮 · W 字两段式强化', rhythmTip: '手肘固定肩高不掉 · 上翻到底感受肩袖酸胀' })
  banners.push({ start: t - 0.2, end: t + 1.45, text: '第2轮 · L 字两段式强化', color: 'amber' })
  t += 1.6

  pushTwoStage(6, { round: 2, letter: 'L', stageTitle: '第2轮 · L 字两段式强化', rhythmTip: '大臂紧贴肋骨外旋 · 展臂时掌心朝上充分拉长' })

  // 第 3 轮 · 燃背冲刺（20 次）
  banners.push({ start: t - 0.1, end: t + 2.1, text: '终极第 3 轮 · W 两段燃背冲刺！', color: 'purple' })
  rolls.push({ time: t + 0.3, duration: 1.5 })
  t += 2.4

  pushTwoStage(6, { round: 3, letter: 'W', stageTitle: '第3轮 · W 字两段式燃背', rhythmTip: '保持后背持续发力 · 1拉 2翻 3下 4伸 流畅连贯' })
  banners.push({ start: t - 0.2, end: t + 1.4, text: 'YT 组合连击 · Y 与 T 交替！', color: 'cyan' })
  t += 1.5

  pushSingle(8, { round: 3, letter: (i) => (i % 2 === 0 ? 'Y' : 'T'), stageTitle: '第3轮 · YT 交替连击', rhythmTip: '从胸前水平起步 · Y 上举与 T 平展交替进行' })
  banners.push({ start: t - 0.2, end: t + 1.45, text: '最后 6 次 · L 两段式终极展臂收尾！', color: 'amber' })
  t += 1.6

  pushTwoStage(6, { round: 3, letter: 'L', stageTitle: '第3轮 · L 字终极展臂收尾', rhythmTip: '充分外旋与两侧舒展 · 完美打开胸腔与肩背' })

  return finish(3)
}

export function buildTimeline(id: ExerciseId, mode: ModeId = 'classic', rng = Math.random): ExerciseTimeline {
  switch (id) {
    case 'foot':
      return buildFootTimeline(mode === 'slow' || mode === 'alternate' || mode === 'random' ? mode : 'classic', rng)
    case 'kegel':
      return buildKegelTimeline(mode === 'starter' || mode === 'endurance' || mode === 'ladder' || mode === 'burst' || mode === 'random' ? mode : 'classic', rng)
    case 'neck':
      return buildNeckTimeline(mode === 'quick' || mode === 'deep' || mode === 'random' ? mode : 'classic', rng)
    case 'ytwl':
      return buildYtwlTimeline(mode === 'single' || mode === 'wl' || mode === 'random' ? mode : 'classic', rng)
  }
}
