/**
 * 工位微练合集：纯逻辑帧状态评估引擎、时间格式化与本地打卡存取。
 */

import {
  EXERCISES,
  type ExerciseId,
  type FootAction,
  type FootSubStage,
  type NeckPose,
  type YtwlLetter,
  type YtwlPoseKey,
} from './exercises.ts'
import {
  CLASSIC_FOOT_TEXT, LADDER_HOLDS,
  type ExerciseTimeline, type KegelTone, type TimelineBanner,
} from './timelines.ts'

export type { ExerciseId } from './exercises.ts'

export interface VisibleFootNote {
  kind: 'foot'
  id: number
  type: FootAction
  y: number
}

export interface VisibleKegelNote {
  kind: 'kegel'
  id: number
  top: number
  height: number
  barClass: string
  label: string
}

export interface VisibleNeckNote {
  kind: 'neck'
  id: number
  lane: FootAction
  top: number
  height: number
  leftClass: string
  rightClass: string
  leftText: string
  rightText: string
}

export interface VisibleYtwlNote {
  kind: 'ytwl'
  key: string
  barClass: string
  text: string
  top: number
  height: number
}

export type VisibleNote = VisibleFootNote | VisibleKegelNote | VisibleNeckNote | VisibleYtwlNote

export type WorkoutCue = { kind: 'hold' | 'relax' | 'rest'; seconds: number }

export interface EvaluatedFrame {
  count: number
  currentStage: number
  stageProgress: number[]
  chargePercent: number
  activeBanner: TimelineBanner | null
  visibleNotes: VisibleNote[]
  isComplete: boolean
  cue: WorkoutCue | null
  foot: {
    sub: FootSubStage
    action: FootAction
    badge: string
    rhythm: string
  }
  kegel: {
    autoSqueeze: boolean
    stageCount: number
    stageTotal: number
    groupIndex: number
    groupSlot: number
    groupIsLong: boolean
    tone: KegelTone
    isLong: boolean
    chips: readonly string[] | null
    chipIndex: number | null
    stageLabel: string
    rhythm: string
  }
  neck: {
    pose: NeckPose
    activeLane: '' | FootAction
  }
  ytwl: {
    round: number
    totalRounds: number
    letter: YtwlLetter
    twoStage: boolean
    stageTitle: string
    rhythmTip: string
    poseKey: YtwlPoseKey
    squeezeLevel: 0 | 1 | 2
    activeStepIdx: number
    doneByLetter: Record<YtwlLetter, number>
  }
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const VALID_IDS = new Set<string>(EXERCISES.map((ex) => ex.id))

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function getTodayStorageKey(date: Date = new Date()): string {
  return `pao-officerun.done.${date.getFullYear()}_${date.getMonth() + 1}_${date.getDate()}`
}

export function loadTodayCompleted(storage?: StorageLike, date: Date = new Date()): ExerciseId[] {
  const target = storage ?? safeLocalStorage()
  if (!target) return []
  try {
    const raw = target.getItem(getTodayStorageKey(date))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const seen = new Set<ExerciseId>()
    for (const item of parsed) {
      if (typeof item === 'string' && VALID_IDS.has(item)) {
        seen.add(item as ExerciseId)
      }
    }
    return [...seen]
  } catch {
    return []
  }
}

export function saveTodayCompleted(
  storage: StorageLike | undefined,
  list: readonly ExerciseId[],
  date: Date = new Date(),
): void {
  const target = storage ?? safeLocalStorage()
  if (!target) return
  try {
    target.setItem(getTodayStorageKey(date), JSON.stringify(list))
  } catch {
    // 隐私模式或存储满时静默忽略
  }
}

export function markExerciseDone(list: readonly ExerciseId[], id: ExerciseId): ExerciseId[] {
  return list.includes(id) ? [...list] : [...list, id]
}

function safeLocalStorage(): StorageLike | undefined {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined
  } catch {
    return undefined
  }
}

function countHitNotes(notes: readonly { time: number }[], elapsedSec: number): number {
  let lo = 0
  let hi = notes.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (notes[mid].time <= elapsedSec) lo = mid + 1
    else hi = mid
  }
  return lo
}

function countdownCue(
  note: { hold: number; relaxAt: number; rest: number },
  elapsedSec: number,
  groupRest = false,
): WorkoutCue | null {
  const holding = elapsedSec < note.relaxAt
  const duration = holding ? note.hold : note.rest
  const until = holding ? note.relaxAt : note.relaxAt + note.rest
  const seconds = Math.ceil(until - elapsedSec - 1e-9)
  if (duration < 2 || seconds <= 0) return null
  return { kind: holding ? 'hold' : groupRest ? 'rest' : 'relax', seconds }
}

const LADDER_CHIPS = LADDER_HOLDS.map((hold) => `${hold} 秒`)

export function evaluateFrame(
  timeline: ExerciseTimeline,
  elapsedSec: number,
): EvaluatedFrame {
  const { stages, totalReps, fallWindow, endAt, mode } = timeline
  const hitCount = countHitNotes(timeline.notes, elapsedSec)
  const count = hitCount > 0 ? timeline.notes[hitCount - 1].id : 0
  const chargePercent = Math.min(100, Math.round((count / totalReps) * 100))
  const activeBanner = timeline.banners.find((b) => elapsedSec >= b.start && elapsedSec <= b.end) ?? null

  const foot: EvaluatedFrame['foot'] = { sub: '1a', action: 'B', ...CLASSIC_FOOT_TEXT['1a'] }
  const kegel: EvaluatedFrame['kegel'] = {
    autoSqueeze: false,
    stageCount: 0,
    stageTotal: stages[0].reps,
    groupIndex: 1,
    groupSlot: 0,
    groupIsLong: true,
    tone: 'mint',
    isLong: true,
    chips: null,
    chipIndex: null,
    stageLabel: '',
    rhythm: '',
  }
  const neck = { pose: 'idle' as NeckPose, activeLane: '' as '' | FootAction }
  const ytwl = {
    round: 1,
    totalRounds: timeline.kind === 'ytwl' ? timeline.totalRounds : 1,
    letter: 'Y' as YtwlLetter,
    twoStage: false,
    stageTitle: '第1轮 · Y 字斜上举激活',
    rhythmTip: '胸前水平起势 → 2拍上举呈Y → 2拍收回胸前',
    poseKey: 'FWD' as YtwlPoseKey,
    squeezeLevel: 0 as 0 | 1 | 2,
    activeStepIdx: 1,
    doneByLetter: { Y: 0, T: 0, W: 0, L: 0 } as Record<YtwlLetter, number>,
  }

  let currentStage: number
  const visibleNotes: VisibleNote[] = []
  let cue: WorkoutCue | null = null
  const hitByStage = stages.map(() => 0)
  if (timeline.kind !== 'ytwl') {
    for (let i = 0; i < hitCount; i++) hitByStage[timeline.notes[i].stage - 1]++
  }

  if (timeline.kind === 'foot') {
    const tl = timeline
    const last = tl.notes[hitCount - 1]
    const next = tl.notes[hitCount]
    const shown = next && next.time - elapsedSec < 1.3 ? next : last ?? tl.notes[0]
    currentStage = shown.stage
    foot.sub = shown.sub
    foot.action = last?.type ?? 'B'
    foot.badge = shown.badge
    foot.rhythm = shown.rhythm
    const hitY = 86
    for (let i = Math.max(0, hitCount - 2); i < tl.notes.length; i++) {
      const n = tl.notes[i]
      const dt = n.time - elapsedSec
      if (dt > fallWindow) break
      if (dt < -0.18) continue
      visibleNotes.push({ kind: 'foot', id: n.id, type: n.type, y: hitY - (dt / fallWindow) * (hitY + 6) })
    }
  } else if (timeline.kind === 'kegel') {
    const tl = timeline
    const last = tl.notes[hitCount - 1]
    const next = tl.notes[hitCount]
    kegel.autoSqueeze = !!last && (mode === 'classic' ? elapsedSec <= last.time + last.hold : elapsedSec < last.relaxAt)
    const shown = next && next.time - elapsedSec < 1.3 && (mode === 'classic' || !kegel.autoSqueeze)
      ? next : last ?? tl.notes[0]
    currentStage = shown.stage
    const stage = stages[currentStage - 1]
    const stageCount = hitByStage[currentStage - 1]
    const activeIndexInStage = Math.max(0, stageCount - 1)
    kegel.stageCount = stageCount
    kegel.stageTotal = stage.reps
    kegel.groupIndex = Math.floor(activeIndexInStage / 4) + 1
    kegel.groupSlot = activeIndexInStage % 4
    kegel.groupIsLong = shown.isLong
    kegel.isLong = shown.isLong
    kegel.tone = shown.tone
    kegel.stageLabel = stage.stageLabel ?? stage.tag
    kegel.rhythm = stage.rhythm ?? stage.desc
    if (mode === 'classic') {
      kegel.chips = Array<string>(4).fill(shown.isLong ? '长' : '短')
      kegel.chipIndex = kegel.groupSlot
    } else if (mode === 'ladder') {
      kegel.chips = LADDER_CHIPS
      kegel.chipIndex = Math.max(0, hitCount - 1)
    }
    if (last && mode !== 'classic' && !activeBanner) {
      cue = countdownCue(last, elapsedSec, mode === 'burst' && last.rest === 8)
    }

    const speed = 100 / fallWindow
    for (let i = Math.max(0, hitCount - 2); i < tl.notes.length; i++) {
      const n = tl.notes[i]
      const dt = n.time - elapsedSec
      if (dt > fallWindow) break
      const bottomPct = 100 - dt * speed
      const heightPct = n.isLong ? n.hold * speed : 8.5
      const topPct = bottomPct - heightPct
      if (topPct >= 100 || bottomPct <= 0) continue
      visibleNotes.push({
        kind: 'kegel',
        id: n.id,
        top: topPct,
        height: heightPct,
        barClass: n.tone === 'indigo' && !n.isLong ? 'c-indigo-short' : `c-${n.tone}`,
        label: n.isLong ? (mode === 'classic' ? '轻提 · 保持' : `收 ${n.hold} 秒`) : '',
      })
    }
  } else if (timeline.kind === 'neck') {
    const tl = timeline
    const last = tl.notes[hitCount - 1]
    const next = tl.notes[hitCount]
    const holding = last && (mode === 'classic' ? elapsedSec <= last.relaxAt : elapsedSec < last.relaxAt)
    const shown = next && next.time - elapsedSec < 1.3 && (mode === 'classic' || !holding)
      ? next : last ?? tl.notes[0]
    currentStage = shown.stage
    if (holding) {
      neck.pose = last.pose
      neck.activeLane = last.lane
    }
    if (last && mode !== 'classic' && !activeBanner) cue = countdownCue(last, elapsedSec)
    const speed = 100 / fallWindow
    const textMap: Record<number, [string, string]> = {
      1: ['慢倾 · 保持', '慢倾 · 保持'],
      2: ['慢转 · 看肩', '慢转 · 看肩'],
      3: ['拔高 · 沉肩', '拔高 · 沉肩'],
      4: ['慢低 · 保持', '慢仰 · 保持'],
    }
    const clsMap: Record<number, [string, string]> = {
      1: ['c-sky', 'c-lime'],
      2: ['c-sky', 'c-lime'],
      3: ['c-mint', 'c-mint'],
      4: ['c-indigo', 'c-amber'],
    }
    for (let i = Math.max(0, hitCount - 2); i < tl.notes.length; i++) {
      const n = tl.notes[i]
      const dt = n.time - elapsedSec
      if (dt > fallWindow) break
      const bottomPct = 100 - dt * speed
      const heightPct = n.hold * speed
      const topPct = bottomPct - heightPct
      if (topPct >= 100 || bottomPct <= 0) continue
      visibleNotes.push({
        kind: 'neck',
        id: n.id,
        lane: n.lane,
        top: topPct,
        height: heightPct,
        leftClass: clsMap[n.stage][0],
        rightClass: clsMap[n.stage][1],
        leftText: textMap[n.stage][0],
        rightText: textMap[n.stage][1],
      })
    }
  } else {
    const tl = timeline
    for (let i = 0; i < hitCount; i++) {
      ytwl.doneByLetter[tl.notes[i].letter] += 1
    }
    const last = tl.notes[hitCount - 1]
    const next = tl.notes[hitCount]
    const moving = last && elapsedSec < last.time + last.period
    const preview = next && (next.time - elapsedSec < 1.4 || hitCount === 0)
    const shown = moving ? last : preview ? next : (mode !== 'classic' || !next) ? last : undefined
    if (shown) {
      ytwl.round = shown.round
      ytwl.letter = shown.letter
      ytwl.twoStage = shown.twoStage
      ytwl.stageTitle = shown.stageTitle
      ytwl.rhythmTip = shown.rhythmTip
      if (moving) {
        const dt = elapsedSec - shown.time
        if (shown.twoStage) {
          const idx = Math.min(3, Math.floor(dt / (shown.stepDur ?? 0.8)))
          ytwl.poseKey = shown.poses?.[idx] ?? 'FWD'
          ytwl.activeStepIdx = idx
          ytwl.squeezeLevel = idx === 1 ? 2 : idx === 0 || idx === 2 ? 1 : 0
        } else {
          ytwl.poseKey = dt < 1 ? shown.activePose ?? 'FWD' : shown.startPose ?? 'FWD'
          ytwl.activeStepIdx = dt < 1 ? 0 : 1
          ytwl.squeezeLevel = dt < 1 ? 2 : 0
        }
      } else if (preview || mode !== 'classic') {
        ytwl.poseKey = shown.letter === 'L' ? 'L0' : 'FWD'
        ytwl.activeStepIdx = shown.twoStage ? 3 : 1
      }
    }
    currentStage = stages.findIndex((st) => st.letter === ytwl.letter) + 1

    const speed = 100 / fallWindow
    for (let i = 0; i < tl.bars.length; i++) {
      const b = tl.bars[i]
      const dt = b.time - elapsedSec
      if (dt > fallWindow) break
      const bottomPct = 100 - dt * speed
      const heightPct = b.dur * speed
      const topPct = bottomPct - heightPct
      if (topPct >= 100 || bottomPct <= 0) continue
      visibleNotes.push({
        kind: 'ytwl',
        key: b.key,
        barClass: b.barClass,
        text: b.text,
        top: topPct,
        height: heightPct,
      })
    }
  }

  const stageProgress = stages.map((stage, i) =>
    Math.min(100, ((stage.letter ? ytwl.doneByLetter[stage.letter] : hitByStage[i]) / stage.reps) * 100),
  )

  const isComplete = hitCount >= timeline.notes.length && elapsedSec >= endAt

  return {
    count,
    currentStage,
    stageProgress,
    chargePercent,
    activeBanner,
    visibleNotes,
    isComplete,
    cue,
    foot,
    kegel,
    neck,
    ytwl,
  }
}
