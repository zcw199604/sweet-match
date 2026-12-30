/**
 * 工位微练合集：四合一霓虹节拍跟练主组件。
 * 参考自开源项目 dhjz/office-run (MIT License, Copyright (c) 2026 office-run contributors)。
 */

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useBossStore } from '../../stores/boss.ts'
import {
  WorkoutAudio,
  scheduleFootAudio,
  scheduleKegelAudio,
  scheduleNeckAudio,
  scheduleYtwlAudio,
} from './audio.ts'
import {
  evaluateFrame,
  formatTime,
  loadTodayCompleted,
  markExerciseDone,
  saveTodayCompleted,
  type EvaluatedFrame,
  type WorkoutCue,
} from './engine.ts'
import {
  EXERCISES,
  YTWL_POSES,
  type ExerciseId,
  type FootAction,
  type YtwlPose,
  type YtwlLetter,
} from './exercises.ts'
import { ExerciseCardIcon, FootFigure, KegelFigure, NeckFigure, YtwlFigure } from './Figures.tsx'
import { loadMode, MODES, resolveMeta, saveMode, type ModeId } from './modes.ts'
import { buildTimeline, type ExerciseTimeline } from './timelines.ts'

type ViewMode = 'home' | 'exercise'
type Phase = 'intro' | 'countdown' | 'workout' | 'done'

const MUTE_KEY = 'pao-officerun.muted'
const RING_RADIUS = 52
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

const PARTICLES = Array.from({ length: 14 }, (_, i) => ({
  id: i,
  x: ((i * 37 + 11) % 92) + 4,
  y: ((i * 53 + 17) % 86) + 8,
  s: (i % 3) + 2,
  c: ['#10f5c0', '#38bdf8', '#c084fc', '#fbbf24'][i % 4],
  d: 7 + (i % 5) * 1.4,
  dl: -((i * 1.3) % 7),
}))

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

function writeMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
  } catch {
    // 隐私模式忽略
  }
}

function initialArm(): Omit<YtwlPose, 'caption'> {
  const { ex, ey, wx, wy, hr, fw } = YTWL_POSES.FWD
  return { ex, ey, wx, wy, hr, fw }
}

const YTWL_COLORS = { Y: '#10f5c0', T: '#22c1ff', W: '#c084fc', L: '#fbbf24' }

function scheduleNote(audio: WorkoutAudio, timeline: ExerciseTimeline, start: number, index: number) {
  if (timeline.kind === 'kegel') scheduleKegelAudio(audio, start, timeline.notes[index])
  else if (timeline.kind === 'neck') scheduleNeckAudio(audio, start, timeline.notes[index])
  else if (timeline.kind === 'foot') scheduleFootAudio(audio, start + timeline.notes[index].time, timeline.notes[index])
  else scheduleYtwlAudio(audio, start + timeline.notes[index].time, timeline.notes[index])
}

function CueCountdown({ cue, neck = false }: { cue: WorkoutCue; neck?: boolean }) {
  return (
    <div className="or-cue" aria-hidden="true">
      <strong>{cue.seconds}</strong>
      <span>{cue.kind === 'hold' ? '保持' : cue.kind === 'rest' ? '组间休息' : neck ? '回正' : '放松'}</span>
    </div>
  )
}

export function OfficeRun({ onHud }: { onHud: (text: string) => void }) {
  const audioRef = useRef<WorkoutAudio | null>(null)

  const [view, setView] = useState<ViewMode>('home')
  const [activeExId, setActiveExId] = useState<ExerciseId>('kegel')
  const [modes, setModes] = useState<Record<ExerciseId, ModeId>>(() => ({
    kegel: loadMode('kegel'), foot: loadMode('foot'), neck: loadMode('neck'), ytwl: loadMode('ytwl'),
  }))
  const [phase, setPhase] = useState<Phase>('intro')
  const [doneToday, setDoneToday] = useState<ExerciseId[]>(() => loadTodayCompleted())
  const [muted, setMuted] = useState<boolean>(() => readMuted())
  const [paused, setPaused] = useState(false)
  const [checkedIn, setCheckedIn] = useState(false)

  const [countdownVal, setCountdownVal] = useState(3)
  const [countdownProgress, setCountdownProgress] = useState(1)
  const [elapsed, setElapsed] = useState(0)
  const [totalDuration, setTotalDuration] = useState(60)
  const [counterPop, setCounterPop] = useState(false)
  const [frame, setFrame] = useState<EvaluatedFrame | null>(null)

  const [footFx, setFootFx] = useState({
    leftLift: false,
    rightLift: false,
    flashL: false,
    flashR: false,
    flashLColor: 'radial-gradient(circle at 50% 86%,rgba(16,245,192,.45),transparent 70%)',
    flashRColor: 'radial-gradient(circle at 50% 86%,rgba(16,245,192,.45),transparent 70%)',
  })
  const [kegelManualHold, setKegelManualHold] = useState(false)
  const [ytwlArm, setYtwlArm] = useState<Omit<YtwlPose, 'caption'>>(initialArm)

  // 运行期可变状态放在 ref 里，避免高频 rAF 闭包陈旧
  const timelineRef = useRef<ExerciseTimeline | null>(null)
  const rafRef = useRef<number | null>(null)
  const startAudioTimeRef = useRef(0)
  const pauseElapsedRef = useRef(0)
  const nextAudioIdxRef = useRef(0)
  const triggeredRollsRef = useRef<Set<number>>(new Set())
  const lastCountRef = useRef(0)
  const armRef = useRef<Omit<YtwlPose, 'caption'>>(initialArm())
  const viewRef = useRef<ViewMode>(view)
  const phaseRef = useRef<Phase>(phase)
  const pausedRef = useRef<boolean>(paused)
  const exRef = useRef<ExerciseId>(activeExId)
  const timersRef = useRef<{ left?: number; right?: number; pop?: number }>({})

  const modesRef = useRef(modes)
  const currentMode = modes[activeExId]
  const availableModes = MODES[activeExId]
  const modeDescription = availableModes.find((mode) => mode.id === currentMode)?.description
  const currentMeta = useMemo(() => resolveMeta(activeExId, currentMode), [activeExId, currentMode])

  function selectMode(mode: ModeId) {
    if (phaseRef.current !== 'intro') return
    const id = exRef.current
    const next = { ...modesRef.current, [id]: mode }
    modesRef.current = next
    setModes(next)
    saveMode(id, mode)
  }

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    window.clearTimeout(timersRef.current.left)
    window.clearTimeout(timersRef.current.right)
    window.clearTimeout(timersRef.current.pop)
    setFootFx((prev) => ({ ...prev, leftLift: false, rightLift: false, flashL: false, flashR: false }))
    setKegelManualHold(false)
    setCounterPop(false)
  }, [])

  const triggerFoot = useCallback((type: FootAction, isFast = false) => {
    const hold = isFast ? 155 : 250
    if (type === 'L' || type === 'B') {
      const color =
        type === 'B'
          ? 'radial-gradient(circle at 50% 86%,rgba(16,245,192,.48),transparent 72%)'
          : 'radial-gradient(circle at 50% 86%,rgba(34,193,255,.48),transparent 72%)'
      setFootFx((prev) => ({ ...prev, leftLift: true, flashL: true, flashLColor: color }))
      window.clearTimeout(timersRef.current.left)
      timersRef.current.left = window.setTimeout(() => {
        setFootFx((prev) => ({ ...prev, leftLift: false, flashL: false }))
      }, hold)
    }
    if (type === 'R' || type === 'B') {
      const color =
        type === 'B'
          ? 'radial-gradient(circle at 50% 86%,rgba(16,245,192,.48),transparent 72%)'
          : 'radial-gradient(circle at 50% 86%,rgba(163,230,53,.48),transparent 72%)'
      setFootFx((prev) => ({ ...prev, rightLift: true, flashR: true, flashRColor: color }))
      window.clearTimeout(timersRef.current.right)
      timersRef.current.right = window.setTimeout(() => {
        setFootFx((prev) => ({ ...prev, rightLift: false, flashR: false }))
      }, hold)
    }
  }, [])

  const recordDone = useCallback((id: ExerciseId) => {
    setDoneToday((prev) => {
      const next = markExerciseDone(prev, id)
      if (next !== prev) saveTodayCompleted(undefined, next)
      return next
    })
    setCheckedIn(true)
  }, [])

  const runLoop = useCallback(function tickWorkout() {
    if (viewRef.current !== 'exercise' || phaseRef.current !== 'workout' || pausedRef.current) return
    const tl = timelineRef.current
    const audio = audioRef.current
    if (!tl || !audio) return

    const now = audio.now()
    const t = Math.max(0, now - startAudioTimeRef.current)
    const ex = exRef.current
    const lookahead = t + 0.12

    // 1. 音频提前 120ms 调度
    while (nextAudioIdxRef.current < tl.notes.length && tl.notes[nextAudioIdxRef.current].time <= lookahead) {
      const n = tl.notes[nextAudioIdxRef.current]
      const playAt = startAudioTimeRef.current + n.time
      if (playAt >= now - 0.05) scheduleNote(audio, tl, startAudioTimeRef.current, nextAudioIdxRef.current)
      nextAudioIdxRef.current += 1
    }

    tl.rolls.forEach((roll, idx) => {
      if (!triggeredRollsRef.current.has(idx) && roll.time <= lookahead) {
        triggeredRollsRef.current.add(idx)
        audio.playRoll(startAudioTimeRef.current + roll.time, roll.duration)
      }
    })

    // 2. 纯函数帧评估
    const evaluated = evaluateFrame(tl, t)
    setElapsed(Math.min(tl.totalDuration, t))
    setFrame(evaluated)

    if (evaluated.count > lastCountRef.current) {
      const newlyHitIdx = evaluated.count - 1
      lastCountRef.current = evaluated.count
      setCounterPop(true)
      window.clearTimeout(timersRef.current.pop)
      timersRef.current.pop = window.setTimeout(() => setCounterPop(false), 95)

      if (tl.kind === 'foot') {
        const hitNote = tl.notes[newlyHitIdx]
        if (hitNote) triggerFoot(hitNote.type, hitNote.fast)
      }
      if (!audio.muted && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(ex === 'kegel' ? 18 : 12)
        } catch {
          // 忽略不支持震动的环境
        }
      }
    }

    if (tl.kind === 'ytwl') {
      const target = YTWL_POSES[evaluated.ytwl.poseKey] ?? YTWL_POSES.FWD
      const k = 0.18
      const prev = armRef.current
      const nextArm = {
        ex: prev.ex + (target.ex - prev.ex) * k,
        ey: prev.ey + (target.ey - prev.ey) * k,
        wx: prev.wx + (target.wx - prev.wx) * k,
        wy: prev.wy + (target.wy - prev.wy) * k,
        hr: prev.hr + (target.hr - prev.hr) * k,
        fw: prev.fw + (target.fw - prev.fw) * k,
      }
      armRef.current = nextArm
      setYtwlArm(nextArm)
    }

    if (evaluated.isComplete) {
      stopLoop()
      phaseRef.current = 'done'
      setPhase('done')
      recordDone(ex)
      audio.playComplete()
      return
    }

    rafRef.current = requestAnimationFrame(tickWorkout)
  }, [recordDone, stopLoop, triggerFoot])

  const startWorkout = useCallback(() => {
    stopLoop()
    const ex = exRef.current
    const tl = buildTimeline(ex, modesRef.current[ex])
    audioRef.current?.setCutoff(null)
    timelineRef.current = tl
    setTotalDuration(tl.totalDuration)
    setElapsed(0)
    lastCountRef.current = 0
    nextAudioIdxRef.current = 0
    triggeredRollsRef.current = new Set()
    armRef.current = initialArm()
    setYtwlArm(initialArm())
    setFrame(evaluateFrame(tl, 0))
    pausedRef.current = false
    setPaused(false)
    setCheckedIn(false)
    phaseRef.current = 'workout'
    setPhase('workout')
    startAudioTimeRef.current = audioRef.current?.now() ?? performance.now() / 1000
    rafRef.current = requestAnimationFrame(runLoop)
  }, [runLoop, stopLoop])

  const startCountdown = useCallback(() => {
    if (phaseRef.current !== 'intro') return
    const audio = audioRef.current
    audio?.init()
    phaseRef.current = 'countdown'
    setPhase('countdown')
    setCountdownVal(3)
    setCountdownProgress(1)
    audio?.playCountdown321()

    const t0 = performance.now()
    let lastSec = 3
    const tick = (now: number) => {
      if (phaseRef.current !== 'countdown') return
      const dt = (now - t0) / 1000
      if (dt >= 3) {
        startWorkout()
        return
      }
      const sec = 3 - Math.floor(dt)
      if (sec !== lastSec) {
        lastSec = sec
        setCountdownVal(sec)
      }
      setCountdownProgress(1 - (dt % 1))
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }, [startWorkout])

  const rescheduleAudio = useCallback((audio: WorkoutAudio, now: number, elapsed: number) => {
    const tl = timelineRef.current
    if (!tl) return
    audio.setCutoff(now)
    const next = tl.notes.findIndex((note) => note.time > elapsed)
    nextAudioIdxRef.current = next < 0 ? tl.notes.length : next
    if (nextAudioIdxRef.current > 0) {
      scheduleNote(audio, tl, startAudioTimeRef.current, nextAudioIdxRef.current - 1)
    }
    tl.rolls.forEach((roll, index) => {
      if (roll.time + roll.duration > elapsed) triggeredRollsRef.current.delete(index)
    })
  }, [])

  const pauseWorkout = useCallback(() => {
    if (viewRef.current !== 'exercise' || phaseRef.current !== 'workout' || pausedRef.current) return
    pausedRef.current = true
    setPaused(true)
    const now = audioRef.current?.now() ?? performance.now() / 1000
    pauseElapsedRef.current = Math.max(0, now - startAudioTimeRef.current)
    audioRef.current?.stopScheduled()
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const resumeWorkout = useCallback(() => {
    if (viewRef.current !== 'exercise' || phaseRef.current !== 'workout' || !pausedRef.current) return
    const audio = audioRef.current
    audio?.init()
    pausedRef.current = false
    setPaused(false)
    const now = audio?.now() ?? performance.now() / 1000
    startAudioTimeRef.current = now - pauseElapsedRef.current
    if (audio) rescheduleAudio(audio, now, pauseElapsedRef.current)
    rafRef.current = requestAnimationFrame(runLoop)
  }, [rescheduleAudio, runLoop])

  const togglePause = useCallback(() => {
    if (pausedRef.current) resumeWorkout()
    else pauseWorkout()
  }, [pauseWorkout, resumeWorkout])

  const toggleMute = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    const next = !audio.muted
    audio.muted = next
    setMuted(next)
    writeMuted(next)
    if (next) {
      audio.stopScheduled()
    } else if (phaseRef.current === 'workout' && !pausedRef.current) {
      const now = audio.now()
      rescheduleAudio(audio, now, Math.max(0, now - startAudioTimeRef.current))
    }
  }, [rescheduleAudio])

  const openExercise = useCallback(
    (id: ExerciseId) => {
      stopLoop()
      audioRef.current?.stopScheduled()
      exRef.current = id
      setActiveExId(id)
      phaseRef.current = 'intro'
      setPhase('intro')
      pausedRef.current = false
      setPaused(false)
      setCheckedIn(false)
      setFrame(null)
      viewRef.current = 'exercise'
      setView('exercise')
    },
    [stopLoop],
  )

  const goHome = useCallback(() => {
    stopLoop()
    audioRef.current?.stopScheduled()
    pausedRef.current = false
    setPaused(false)
    viewRef.current = 'home'
    setView('home')
  }, [stopLoop])

  const resetToIntro = useCallback(() => {
    stopLoop()
    audioRef.current?.stopScheduled()
    pausedRef.current = false
    setPaused(false)
    phaseRef.current = 'intro'
    setPhase('intro')
  }, [stopLoop])

  const manualFoot = useCallback(
    (side: 'L' | 'R') => {
      audioRef.current?.init()
      triggerFoot(side, true)
    },
    [triggerFoot],
  )

  // 同步 HUD 给外层 SoloShell
  useEffect(() => {
    if (view === 'home') {
      onHud(`今日打卡 ${doneToday.length} / ${EXERCISES.length}`)
      return
    }
    if (phase === 'workout' && frame) {
      onHud(`${currentMeta.title} · ${frame.count} / ${currentMeta.totalReps}`)
      return
    }
    if (phase === 'done') {
      onHud(`${currentMeta.title} · 已完成`)
      return
    }
    onHud(`${currentMeta.title} · ${currentMeta.topBadge}`)
  }, [currentMeta.title, currentMeta.topBadge, currentMeta.totalReps, doneToday.length, frame, onHud, phase, view])

  // 切后台时自动暂停
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) pauseWorkout()
    }
    document.addEventListener('visibilitychange', onVisibility)
    const unsubBoss = useBossStore.subscribe((state) => {
      if (state.active) pauseWorkout()
    })
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      unsubBoss()
    }
  }, [pauseWorkout])

  // 训练中申请屏幕常亮，暂停/完成/卸载时释放
  useEffect(() => {
    if (view !== 'exercise' || phase !== 'workout' || paused) return
    const nav = navigator as Navigator & {
      wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> }
    }
    if (!nav.wakeLock) return
    let sentinel: { release(): Promise<void> } | null = null
    let cancelled = false
    void nav.wakeLock
      .request('screen')
      .then((lock) => {
        if (cancelled) void lock.release().catch(() => {})
        else sentinel = lock
      })
      .catch(() => {})
    return () => {
      cancelled = true
      if (sentinel) void sentinel.release().catch(() => {})
    }
  }, [paused, phase, view])

  // 快捷键支持
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (viewRef.current !== 'exercise') return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return

      if (e.code === 'Space') {
        if (target?.closest('.or-mode-btn')) return
        e.preventDefault()
        if (phaseRef.current === 'intro') startCountdown()
        else if (phaseRef.current === 'workout') togglePause()
      } else if (e.key === 'm' || e.key === 'M') {
        toggleMute()
      } else if (e.code === 'Escape' && !useBossStore.getState().doubleEscEnabled) {
        goHome()
      } else if (exRef.current === 'foot' && phaseRef.current === 'workout') {
        if (e.code === 'ArrowLeft' || e.key === 'a' || e.key === 'A') manualFoot('L')
        if (e.code === 'ArrowRight' || e.key === 'd' || e.key === 'D') manualFoot('R')
      } else if (exRef.current === 'kegel' && phaseRef.current === 'workout' && e.code === 'ArrowUp') {
        setKegelManualHold(true)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp') setKegelManualHold(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [goHome, manualFoot, startCountdown, toggleMute, togglePause])

  useEffect(() => {
    const audio = new WorkoutAudio()
    audio.muted = readMuted()
    audioRef.current = audio
    return () => {
      stopLoop()
      audio.destroy()
      audioRef.current = null
    }
  }, [stopLoop])

  const count = frame?.count ?? 0
  const currentStage = frame?.currentStage ?? 1
  const stageProgress = frame?.stageProgress ?? currentMeta.stages.map(() => 0)
  const chargePercent = frame?.chargePercent ?? 0
  const visibleNotes = frame?.visibleNotes ?? []
  const activeBanner = frame?.activeBanner ?? null
  const isSqueezing = (frame?.kegel.autoSqueeze ?? false) || kegelManualHold

  const kegelTone = frame?.kegel.tone ?? 'mint'
  const stageThemeClass = (() => {
    if (view !== 'exercise' || phase !== 'workout') return ''
    if (activeExId === 'kegel') return kegelTone === 'mint' ? '' : `or-theme-${kegelTone}`
    if (activeExId === 'neck') return currentStage === 1 ? 'or-theme-cyan' : currentStage === 4 ? 'or-theme-violet' : ''
    if (activeExId === 'ytwl') {
      const lt = frame?.ytwl.letter ?? 'Y'
      return lt === 'T' ? 'or-theme-cyan' : lt === 'W' ? 'or-theme-purple' : lt === 'L' ? 'or-theme-amber' : ''
    }
    return ''
  })()

  const kegelThemeHex = kegelTone === 'mint' ? '#10f5c0' : kegelTone === 'indigo' ? '#818cf8' : '#fbbf24'
  const kegelGlowBg =
    kegelTone === 'mint'
      ? 'radial-gradient(circle at 50% 86%,rgba(16,245,192,.36),transparent 72%)'
      : kegelTone === 'indigo'
        ? 'radial-gradient(circle at 50% 86%,rgba(129,140,248,.42),transparent 72%)'
        : 'radial-gradient(circle at 50% 86%,rgba(245,158,11,.38),transparent 72%)'

  const neckLaneMeta = (() => {
    if (currentStage === 1) {
      return {
        leftHead: 'L · 向左侧倾', rightHead: 'R · 向右侧倾', leftColor: '#38bdf8', rightColor: '#a3e635',
        leftGlow: 'radial-gradient(circle at 50% 86%,rgba(56,189,248,.42),transparent 72%)',
        rightGlow: 'radial-gradient(circle at 50% 86%,rgba(163,230,53,.42),transparent 72%)',
        leftPedal: 'L 向左慢倾', rightPedal: 'R 向右慢倾', leftPedalClass: 'or-on-sky', rightPedalClass: 'or-on-lime',
      }
    }
    if (currentStage === 2) {
      return {
        leftHead: 'L · 左转看肩', rightHead: 'R · 右转看肩', leftColor: '#38bdf8', rightColor: '#a3e635',
        leftGlow: 'radial-gradient(circle at 50% 86%,rgba(56,189,248,.42),transparent 72%)',
        rightGlow: 'radial-gradient(circle at 50% 86%,rgba(163,230,53,.42),transparent 72%)',
        leftPedal: 'L 左转看肩', rightPedal: 'R 右转看肩', leftPedalClass: 'or-on-sky', rightPedalClass: 'or-on-lime',
      }
    }
    if (currentStage === 3) {
      return {
        leftHead: 'L · 沉肩放松', rightHead: 'R · 拉长颈椎', leftColor: '#10f5c0', rightColor: '#10f5c0',
        leftGlow: 'radial-gradient(circle at 50% 86%,rgba(16,245,192,.44),transparent 72%)',
        rightGlow: 'radial-gradient(circle at 50% 86%,rgba(16,245,192,.44),transparent 72%)',
        leftPedal: 'L 沉肩放松', rightPedal: 'R 拉长颈椎', leftPedalClass: 'or-on-mint', rightPedalClass: 'or-on-mint',
      }
    }
    return {
      leftHead: '↓ 缓慢低头', rightHead: '↑ 缓慢仰头', leftColor: '#818cf8', rightColor: '#fbbf24',
      leftGlow: 'radial-gradient(circle at 50% 86%,rgba(129,140,248,.44),transparent 72%)',
      rightGlow: 'radial-gradient(circle at 50% 86%,rgba(245,158,11,.44),transparent 72%)',
      leftPedal: '↓ 缓慢低头', rightPedal: '↑ 缓慢仰头', leftPedalClass: 'or-on-indigo', rightPedalClass: 'or-on-amber',
    }
  })()

  const ytwlLetter = frame?.ytwl.letter ?? 'Y'
  const ytwlThemeHex = YTWL_COLORS[ytwlLetter]
  const ytwlSqueeze = frame?.ytwl.squeezeLevel ?? 0
  const ytwlSteps =
    ytwlLetter === 'Y'
      ? [{ label: '① 斜上举呈 Y', strong: true }, { label: '② 收回胸前平举', strong: false }]
      : ytwlLetter === 'T'
        ? [{ label: '① 水平外展呈 T', strong: true }, { label: '② 合回胸前平举', strong: false }]
        : ytwlLetter === 'W'
          ? [
              { label: '① 水平后拉', strong: true }, { label: '② 上翻成 W', strong: true },
              { label: '③ 下翻回平', strong: false }, { label: '④ 前伸回正', strong: false },
            ]
          : [
              { label: '① 外旋成 L', strong: true }, { label: '② 两侧展臂', strong: true },
              { label: '③ 屈肘回 L', strong: false }, { label: '④ 腹前合拢', strong: false },
            ]

  const hudPillClass = (() => {
    if (activeExId === 'foot') return currentStage === 1 ? 'or-pill-mint' : currentStage === 2 ? 'or-pill-cyan' : 'or-pill-orange'
    if (activeExId === 'kegel') return `or-pill-${kegelTone}`
    if (activeExId === 'neck') return currentStage === 3 ? 'or-pill-mint' : currentStage === 4 ? 'or-pill-violet' : 'or-pill-cyan'
    return { Y: 'or-pill-mint', T: 'or-pill-cyan', W: 'or-pill-purple', L: 'or-pill-amber' }[ytwlLetter]
  })()

  const hudBadgeText = (() => {
    if (activeExId === 'foot') return frame?.foot.badge ?? ''
    if (activeExId === 'kegel') return frame?.kegel.stageLabel ?? ''
    if (activeExId === 'neck') {
      return (
        {
          1: '第1关 · 左右缓慢倾松斜方',
          2: '第2关 · 缓慢左右转头看肩',
          3: '第3关 · 沉肩拉长颈椎归位',
          4: '第4关 · 缓慢上下俯仰舒颈',
        }[currentStage] ?? ''
      )
    }
    return frame?.ytwl.stageTitle ?? '第1轮 · Y 字斜上举激活'
  })()

  const hudActionLabel = (() => {
    if (activeExId === 'foot') {
      const act = frame?.foot.action ?? 'B'
      return act === 'B' ? '双脚勾起' : act === 'L' ? '左脚勾起' : '右脚勾起'
    }
    if (activeExId === 'kegel') {
      if (!isSqueezing) return '放松'
      return frame?.kegel.isLong ? '收紧保持 ↑' : '轻提 ↑'
    }
    if (activeExId === 'neck') {
      return (
        {
          idle: '柔和回正 · 放松呼吸',
          tiltL: '缓慢向左侧倾 · 松右颈',
          tiltR: '缓慢向右侧倾 · 松左颈',
          turnL: '缓慢向左转头看肩 ←',
          turnR: '缓慢向右转头看肩 →',
          stretch: '↑ 头顶向上拔高 · 双肩下沉',
          nodDown: '缓慢低头看胸口 ↓',
          nodUp: '缓慢仰头望天花板 ↑',
        }[frame?.neck.pose ?? 'idle']
      )
    }
    const poseKey = frame?.ytwl.poseKey ?? 'FWD'
    const stepIdx = frame?.ytwl.activeStepIdx ?? 1
    if (poseKey === 'FWD' && frame?.ytwl.twoStage && stepIdx === 3) return '④ 前伸回胸前水平平举'
    return {
      FWD: '胸前水平前平举 · 准备展开',
      Y: '斜上举呈 Y 字 · 沉肩夹下背',
      T: '水平外展呈 T 字 · 夹紧肩胛',
      W1: stepIdx === 0 ? '① 水平后拉屈肘 90°' : '③ 小臂下翻回水平屈肘',
      W2: '② 小臂向上外旋成 W · 顶峰夹背！',
      L0: '④ 小臂内旋 · 腹前合拢回正',
      L1: stepIdx === 0 ? '① 大臂贴身 · 小臂外旋成 L' : '③ 屈肘收回 L 字外旋位',
      L2: '② 双臂向两侧水平伸直展臂！',
    }[poseKey]
  })()

  const hudActionColor = (() => {
    if (activeExId === 'foot') {
      const act = frame?.foot.action ?? 'B'
      return act === 'B' ? '#10f5c0' : act === 'L' ? '#22c1ff' : '#a3e635'
    }
    if (activeExId === 'kegel') return isSqueezing ? kegelThemeHex : '#fb7185'
    if (activeExId === 'neck') {
      const p = frame?.neck.pose ?? 'idle'
      if (p === 'tiltL' || p === 'turnL') return '#38bdf8'
      if (p === 'tiltR' || p === 'turnR') return '#a3e635'
      if (p === 'stretch') return '#10f5c0'
      if (p === 'nodDown') return '#818cf8'
      if (p === 'nodUp') return '#fbbf24'
      return '#cbd5e1'
    }
    return ytwlSqueeze > 0 ? ytwlThemeHex : '#cbd5e1'
  })()

  const hudRhythmLabel = (() => {
    if (activeExId === 'foot') return frame?.foot.rhythm ?? ''
    if (activeExId === 'kegel') return frame?.kegel.rhythm ?? ''
    if (activeExId === 'neck') {
      return (
        {
          1: '节奏：第1拍慢倾保持 · 第2拍柔和回正',
          2: '节奏：第1拍慢转轻看肩 · 第2拍缓慢转回',
          3: '节奏：第1拍吸气拔高 · 第2拍呼气沉肩',
          4: '节奏：第1拍慢俯仰保持 · 第2拍柔和回正',
        }[currentStage] ?? ''
      )
    }
    return frame?.ytwl.rhythmTip ?? ''
  })()

  const countdownOffset = phase === 'intro' ? 0 : RING_CIRCUMFERENCE * (1 - countdownProgress)
  const paddedCount = String(count).padStart(currentMeta.padLen, '0')
  const remainingSec = Math.max(0, totalDuration - elapsed)

  return (
    <div className="or-shell">
      <div className={`or-stage${stageThemeClass ? ` ${stageThemeClass}` : ''}`}>
        <div className="or-particles" aria-hidden="true">
          {PARTICLES.map((p) => (
            <span
              key={p.id}
              className="or-dot"
              style={{
                left: `${p.x}%`,
                top: `${p.y}%`,
                width: `${p.s}px`,
                height: `${p.s}px`,
                background: p.c,
                animationDuration: `${p.d}s`,
                animationDelay: `${p.dl}s`,
              }}
            />
          ))}
        </div>

        {/* 顶部栏 */}
        <div className="or-topbar">
          <div className="or-brand-row">
            {view === 'exercise' && (
              <button type="button" className="or-back-btn" onClick={goHome}>
                ‹ 首页
              </button>
            )}
            {!(view === 'exercise' && phase === 'workout' && activeExId === 'kegel') && (
              <div className="or-brand">
                <span className="or-brand-dot" />
                <span>{view === 'exercise' && activeExId === 'kegel' ? '⚡ 工位充电站' : '工位微练'}</span>
              </div>
            )}
          </div>

          <div className={`or-top-right${view === 'exercise' && phase === 'done' ? ' is-done' : ''}`}>
            {view === 'home' && <span>今日 {doneToday.length} / {EXERCISES.length}</span>}
            {view === 'exercise' && (phase === 'intro' || phase === 'countdown') && <span>{currentMeta.topBadge}</span>}
            {view === 'exercise' && phase === 'workout' && (
              <>
                {activeExId === 'kegel' ? (
                  <span className="or-battery" aria-label={`电量 ${chargePercent}%`}>
                    <span className="or-battery-shell">
                      <span className="or-battery-fill" style={{ width: `${chargePercent}%`, background: kegelThemeHex }} />
                    </span>
                    <span className="or-battery-pct">{chargePercent}%</span>
                    <span className="or-rem"><span className="or-rem-label">剩余 </span>{formatTime(remainingSec)}</span>
                  </span>
                ) : (
                  <span>{formatTime(elapsed)} / {formatTime(totalDuration)}</span>
                )}
                <button
                  type="button"
                  className="or-icon-btn"
                  aria-label={muted ? '取消静音' : '静音'}
                  title={muted ? '取消静音' : '静音'}
                  onClick={toggleMute}
                >
                  {muted ? '🔇' : '🔊'}
                </button>
                <button
                  type="button"
                  className="or-icon-btn"
                  aria-label={paused ? '继续' : '暂停'}
                  title={paused ? '继续' : '暂停'}
                  onClick={togglePause}
                >
                  {paused ? '▶' : '❚❚'}
                </button>
              </>
            )}
            {view === 'exercise' && phase === 'done' && <span>100% COMPLETE</span>}
          </div>
        </div>

        {/* 首页：四合一训练列表 */}
        {view === 'home' && (
          <>
            <div className="or-home-scroll">
              <div className="or-home-hero">
                <div className="or-pill or-pill-mint">坐着就能练 · 霓虹节拍音游跟练</div>
                <h2 className="or-home-title">工位微练四合一</h2>
                <p className="or-home-sub">盆底肌充电、勾脚稳糖、舒缓颈椎与开肩美背一站式跟练</p>
              </div>

              <div className="or-daily-card">
                <div className="or-daily-left">
                  <div className="or-daily-label">今日打卡进度 · {doneToday.length} / {EXERCISES.length}</div>
                  <div className="or-daily-sub">
                    {doneToday.length === EXERCISES.length
                      ? '今日全套 4 项工位微练已达成！'
                      : '任选下方一项，跟着霓虹节拍悄悄开练'}
                  </div>
                </div>
                <div className="or-daily-dots">
                  {EXERCISES.map((ex, idx) => {
                    const done = doneToday.includes(ex.id)
                    return (
                      <div key={ex.id} className={`or-daily-dot${done ? ' is-done' : ''}`} title={ex.title}>
                        {done ? '✓' : idx + 1}
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="or-act-list">
                {EXERCISES.map((ex) => {
                  const done = doneToday.includes(ex.id)
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      className={`or-act-card or-c-${ex.id}`}
                      onClick={() => openExercise(ex.id)}
                    >
                      <div className="or-act-top">
                        <span className="or-act-icon" style={{ background: ex.iconBg, color: ex.accent }}>
                          <ExerciseCardIcon id={ex.id} />
                        </span>
                        <div className="or-act-meta">
                          <div className="or-act-title-row">
                            <span className="or-act-name">{ex.title}</span>
                            <span className="or-act-badge" style={{ background: ex.iconBg, color: ex.accent }}>
                              {ex.topBadge}
                            </span>
                            {done && <span className="or-done-chip">✓ 已打卡</span>}
                          </div>
                          <p className="or-act-desc">{ex.homeDesc}</p>
                        </div>
                      </div>
                      <div className="or-act-bottom">
                        <div className="or-act-tags">
                          {ex.tags.map((tag) => (
                            <span key={tag} className="or-act-tag">{tag}</span>
                          ))}
                        </div>
                        <span className="or-act-go" style={{ color: ex.accent }}>开始跟练 ›</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="or-footer">
              <div className="or-footer-main">PC 端支持空格开始/暂停 · M 键静音 · 切屏自动暂停</div>
              <div className="or-footer-sub">灵感参考开源项目 dhjz/office-run (MIT) · 疲劳或不适即停</div>
            </div>
          </>
        )}

        {/* 训练详情：封面与 3-2-1 倒计时 */}
        {view === 'exercise' && (phase === 'intro' || phase === 'countdown') && (
          <>
            <div className="or-intro-wrap">
              <div className={`or-pill ${currentMeta.introPillClass}`}>{currentMeta.introPill}</div>
              <h2 className="or-title-main">{currentMeta.title}</h2>

              {activeExId === 'ytwl' ? (
                <div className="or-title-letters">
                  {(Object.keys(YTWL_COLORS) as YtwlLetter[])
                    .filter((letter) => currentMeta.stages.some((stage) => stage.letter === letter))
                    .map((letter) => <span key={letter} style={{ color: YTWL_COLORS[letter] }}>{letter}</span>)}
                </div>
              ) : (
                <div className="or-title-num" style={{ color: currentMeta.accent, textShadow: `0 0 28px ${currentMeta.accent}66` }}>
                  {currentMeta.totalReps}
                  <span>次</span>
                </div>
              )}

              <div className="or-pill or-pill-sub">{currentMeta.benefit}</div>
              {currentMeta.introTip !== modeDescription && <p className="or-intro-tip">{currentMeta.introTip}</p>}

              <div
                className={`or-mode-grid or-cols-${activeExId === 'kegel' ? 3 : 2}`}
                style={{ '--or-accent': currentMeta.accent } as CSSProperties}
                role="group"
                aria-label="训练模式"
              >
                {availableModes.map((mode) => (
                  <button
                    type="button"
                    key={mode.id}
                    className="or-mode-btn"
                    aria-pressed={mode.id === currentMode}
                    disabled={phase === 'countdown'}
                    onClick={(event) => {
                      selectMode(mode.id)
                      if (event.detail > 0) event.currentTarget.blur()
                    }}
                  >
                    <span>{mode.name}</span>
                    <span className="or-mode-duration">{mode.durationLabel}</span>
                  </button>
                ))}
              </div>
              <p className="or-intro-tip">{modeDescription}</p>

              <button
                type="button"
                className={`or-ring-box${phase === 'intro' ? ' is-pulse' : ''}`}
                onClick={startCountdown}
                aria-label={phase === 'intro' ? `开始${currentMeta.title}` : `倒计时 ${countdownVal}`}
              >
                <svg className="or-ring-svg" viewBox="0 0 120 120" aria-hidden="true">
                  <circle className="or-ring-bg" cx="60" cy="60" r={RING_RADIUS} />
                  <circle
                    className="or-ring-fg"
                    cx="60"
                    cy="60"
                    r={RING_RADIUS}
                    stroke={currentMeta.accent}
                    style={{ filter: `drop-shadow(0 0 8px ${currentMeta.accent})` }}
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={countdownOffset}
                  />
                </svg>
                <span className="or-ring-center">
                  {phase === 'intro' ? (
                    <>
                      <span className="or-ring-go" style={{ color: currentMeta.accent }}>开始</span>
                      <span className="or-ring-sub">点击或按空格</span>
                    </>
                  ) : (
                    <span className="or-ring-num">{countdownVal}</span>
                  )}
                </span>
              </button>
              {currentMeta.bottomTip !== modeDescription && <p className="or-intro-tip">{currentMeta.bottomTip}</p>}
            </div>

            <div className={`or-stage-cards or-cols-${currentMeta.stages.length}`}>
              {currentMeta.stages.map((st) => (
                <div key={st.tag} className="or-scard" style={{ '--or-accent': st.color } as CSSProperties}>
                  <div className="or-scard-tag">{st.tag}</div>
                  <div className="or-scard-val">{st.reps} 次</div>
                  {st.shortDesc && <div className="or-scard-desc">{st.shortDesc}</div>}
                </div>
              ))}
            </div>
            <div className="or-footer">
              <div className="or-footer-sub">本训练仅用于日常放松活动，不构成医疗建议</div>
            </div>
          </>
        )}

        {/* 训练详情：进行中 */}
        {view === 'exercise' && phase === 'workout' && frame && (
          <>
            <div className="or-prog-row">
              {activeExId === 'ytwl' && frame.ytwl.totalRounds > 1 && (
                <div className="or-round-chip">第 {frame.ytwl.round} / {frame.ytwl.totalRounds} 轮</div>
              )}
              <div className={`or-prog-wrap or-cols-${currentMeta.stages.length}`}>
                {currentMeta.stages.map((st, idx) => {
                  const active =
                    activeExId === 'ytwl' ? st.letter === frame.ytwl.letter : currentStage === idx + 1
                  return (
                    <div key={st.tag} className={`or-prog-item${active ? ' is-active' : ''}`}>
                      <span className="or-prog-label">{st.progLabel ?? st.tag}</span>
                      <div className="or-prog-track">
                        <div className="or-prog-fill" style={{ width: `${stageProgress[idx] ?? 0}%`, background: st.color }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="or-hud">
              <div className="or-hud-top">
                {activeExId === 'kegel' && (
                  <span className="or-stage-chip">
                    本关 {String(frame.kegel.stageCount).padStart(2, '0')} / {frame.kegel.stageTotal}
                  </span>
                )}
                <div className={`or-pill ${hudPillClass}`}>{hudBadgeText}</div>
              </div>
              <div className="or-counter-row">
                <span
                  className={`or-counter-num${counterPop ? ' is-pop' : ''}`}
                  style={
                    activeExId === 'kegel' && isSqueezing
                      ? { color: '#fff', textShadow: `0 0 24px ${kegelThemeHex}88` }
                      : activeExId === 'ytwl' && ytwlSqueeze >= 2
                        ? { color: '#fff', textShadow: `0 0 24px ${ytwlThemeHex}88` }
                        : { color: '#fff' }
                  }
                >
                  {paddedCount}
                </span>
                <span className="or-counter-total">/ {currentMeta.totalReps}</span>
              </div>
              <div className="or-action-title" style={{ color: hudActionColor }}>{hudActionLabel}</div>
              {activeExId === 'kegel' && frame.kegel.chips ? (
                <div
                  className={`or-group-strip${currentMode === 'classic' ? '' : ' is-ladder'}`}
                  style={{ '--or-kegel-tone': kegelThemeHex } as CSSProperties}
                >
                  {currentMode === 'classic' && <span>第 {String(frame.kegel.groupIndex).padStart(2, '0')} 组</span>}
                  {frame.kegel.chips.map((chip, slot) => (
                    <span
                      key={slot}
                      className={`or-group-chip${slot === frame.kegel.chipIndex ? ' is-now' : ''}`}
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="or-rhythm-sub">{hudRhythmLabel}</div>
              )}
            </div>

            {/* 01. 工位提肛 */}
            {activeExId === 'kegel' && (
              <>
                <div className="or-single-track-wrap" onClick={togglePause}>
                  <div className="or-single-track-field">
                    <div className={`or-lane-flash${isSqueezing ? ' is-on' : ''}`} style={{ background: kegelGlowBg }} />
                    <div className="or-lane-clip">
                      {visibleNotes.map((n) =>
                        n.kind === 'kegel' ? (
                          <div
                            key={n.id}
                            className={`or-note-bar or-${n.barClass}${currentMode !== 'classic' && n.label ? ' or-note-label-bottom' : ''}`}
                            style={{ top: `${n.top}%`, height: `${n.height}%` }}
                          >
                            {n.label && <span>{n.label}</span>}
                          </div>
                        ) : null,
                      )}
                    </div>
                    <div className="or-hit-line-wrap is-full">
                      <div
                        className="or-hit-line"
                        style={{
                          background: `linear-gradient(90deg,transparent,${kegelThemeHex},#fff,${kegelThemeHex},transparent)`,
                          boxShadow: isSqueezing ? `0 0 18px ${kegelThemeHex},0 0 30px ${kegelThemeHex}` : `0 0 10px ${kegelThemeHex}99`,
                        }}
                      />
                    </div>
                    {frame.cue && <CueCountdown cue={frame.cue} />}
                  </div>
                  {activeBanner && <div className={`or-banner-pop or-b-${activeBanner.color}`}>{activeBanner.text}</div>}
                  <div className="or-hit-caption">音符压线轻提收紧 · 空拍完全放松</div>
                </div>

                <KegelFigure isSqueezing={isSqueezing} themeHex={kegelThemeHex} />

                <div className="or-pedals">
                  <button
                    type="button"
                    className={`or-pedal${isSqueezing ? ` or-kegel-on-${kegelTone}` : ''}`}
                    onPointerDown={() => setKegelManualHold(true)}
                    onPointerUp={() => setKegelManualHold(false)}
                    onPointerLeave={() => setKegelManualHold(false)}
                    onPointerCancel={() => setKegelManualHold(false)}
                  >
                    压线 · 轻提
                  </button>
                  <button
                    type="button"
                    className={`or-pedal or-pedal-relax${!isSqueezing ? ' is-active' : ''}`}
                    onClick={togglePause}
                  >
                    结束 · 放松
                  </button>
                </div>
              </>
            )}

            {/* 02. 工位勾脚 */}
            {activeExId === 'foot' && (
              <>
                <div className="or-lanes-wrap" onClick={togglePause}>
                  <div className="or-lanes-head">
                    <span style={{ color: '#22c1ff' }}>L · 左脚</span>
                    <span style={{ color: '#a3e635' }}>R · 右脚</span>
                  </div>
                  <div className="or-lane-field">
                    <div className="or-lane">
                      <div className={`or-lane-flash${footFx.flashL ? ' is-on' : ''}`} style={{ background: footFx.flashLColor }} />
                      {visibleNotes.map((n) =>
                        n.kind === 'foot' && (n.type === 'L' || n.type === 'B') ? (
                          <div
                            key={`FL${n.id}`}
                            className={`or-note ${n.type === 'B' ? 'is-both' : 'is-left'}`}
                            style={{ top: `${n.y}%` }}
                          />
                        ) : null,
                      )}
                    </div>
                    <div className="or-lane">
                      <div className={`or-lane-flash${footFx.flashR ? ' is-on' : ''}`} style={{ background: footFx.flashRColor }} />
                      {visibleNotes.map((n) =>
                        n.kind === 'foot' && (n.type === 'R' || n.type === 'B') ? (
                          <div
                            key={`FR${n.id}`}
                            className={`or-note ${n.type === 'B' ? 'is-both' : 'is-right'}`}
                            style={{ top: `${n.y}%` }}
                          />
                        ) : null,
                      )}
                    </div>
                    {visibleNotes.map((n) =>
                      n.kind === 'foot' && n.type === 'B' ? (
                        <div key={`FC${n.id}`} className="or-note-link" style={{ top: `${n.y}%` }} />
                      ) : null,
                    )}
                    <div className="or-hit-line-wrap">
                      <div className="or-hit-line" />
                    </div>
                    {activeBanner && <div className={`or-banner-pop or-b-${activeBanner.color}`}>{activeBanner.text}</div>}
                  </div>
                  <div className="or-hit-caption">方块落到发光线就勾一下</div>
                </div>

                <FootFigure leftLift={footFx.leftLift} rightLift={footFx.rightLift} />

                <div className="or-pedals">
                  <button
                    type="button"
                    className={`or-pedal${footFx.leftLift ? ' or-on-sky or-foot-tilt' : ''}`}
                    onPointerDown={() => manualFoot('L')}
                  >
                    L 左脚
                  </button>
                  <button
                    type="button"
                    className={`or-pedal${footFx.rightLift ? ' or-on-lime or-foot-tilt' : ''}`}
                    onPointerDown={() => manualFoot('R')}
                  >
                    R 右脚
                  </button>
                </div>
              </>
            )}

            {/* 03. 工位颈椎舒缓操 */}
            {activeExId === 'neck' && (
              <>
                <div className="or-lanes-wrap" onClick={togglePause}>
                  <div className="or-lanes-head">
                    <span style={{ color: neckLaneMeta.leftColor }}>{neckLaneMeta.leftHead}</span>
                    <span style={{ color: neckLaneMeta.rightColor }}>{neckLaneMeta.rightHead}</span>
                  </div>
                  <div className="or-lane-field">
                    <div className="or-lane">
                      <div
                        className={`or-lane-flash${frame.neck.activeLane === 'L' || frame.neck.activeLane === 'B' ? ' is-on' : ''}`}
                        style={{ background: neckLaneMeta.leftGlow }}
                      />
                      <div className="or-lane-clip">
                        {visibleNotes.map((n) =>
                          n.kind === 'neck' && (n.lane === 'L' || n.lane === 'B') ? (
                            <div
                              key={`NL${n.id}`}
                              className={`or-note-bar or-${n.leftClass}`}
                              style={{ top: `${n.top}%`, height: `${n.height}%` }}
                            >
                              <span>{n.leftText}</span>
                            </div>
                          ) : null,
                        )}
                      </div>
                    </div>
                    <div className="or-lane">
                      <div
                        className={`or-lane-flash${frame.neck.activeLane === 'R' || frame.neck.activeLane === 'B' ? ' is-on' : ''}`}
                        style={{ background: neckLaneMeta.rightGlow }}
                      />
                      <div className="or-lane-clip">
                        {visibleNotes.map((n) =>
                          n.kind === 'neck' && (n.lane === 'R' || n.lane === 'B') ? (
                            <div
                              key={`NR${n.id}`}
                              className={`or-note-bar or-${n.rightClass}`}
                              style={{ top: `${n.top}%`, height: `${n.height}%` }}
                            >
                              <span>{n.rightText}</span>
                            </div>
                          ) : null,
                        )}
                      </div>
                    </div>
                    <div className="or-hit-line-wrap">
                      <div className="or-hit-line" />
                    </div>
                    {frame.cue && <CueCountdown cue={frame.cue} neck />}
                    {activeBanner && <div className={`or-banner-pop or-b-${activeBanner.color}`}>{activeBanner.text}</div>}
                  </div>
                  <div className="or-hit-caption">长条经过灯线缓慢保持拉伸 · 结束时柔和回正</div>
                </div>

                <NeckFigure pose={frame.neck.pose} />

                <div className="or-pedals">
                  <div className={`or-pedal${frame.neck.activeLane === 'L' || frame.neck.activeLane === 'B' ? ` ${neckLaneMeta.leftPedalClass}` : ''}`}>
                    {neckLaneMeta.leftPedal}
                  </div>
                  <div className={`or-pedal${frame.neck.activeLane === 'R' || frame.neck.activeLane === 'B' ? ` ${neckLaneMeta.rightPedalClass}` : ''}`}>
                    {neckLaneMeta.rightPedal}
                  </div>
                </div>
              </>
            )}

            {/* 04. YTWL 开肩美背 */}
            {activeExId === 'ytwl' && (
              <>
                <div className="or-lanes-wrap" onClick={togglePause}>
                  <div className="or-lanes-head">
                    <span style={{ color: ytwlThemeHex }}>L · 左肩背动作轨</span>
                    <span style={{ color: ytwlThemeHex }}>R · 右肩背动作轨</span>
                  </div>
                  <div className="or-lane-field">
                    <div className={`or-letter-watermark${ytwlSqueeze >= 2 ? ' is-hit' : ''}`} style={{ color: ytwlThemeHex }}>
                      {ytwlLetter}
                    </div>
                    <div className="or-lane">
                      <div className={`or-lane-flash${ytwlSqueeze > 0 ? ' is-on' : ''}`} style={{ background: `radial-gradient(circle at 50% 86%,${ytwlThemeHex}55,transparent 72%)` }} />
                      <div className="or-lane-clip">
                        {visibleNotes.map((n) =>
                          n.kind === 'ytwl' ? (
                            <div
                              key={`YL${n.key}`}
                              className={`or-note-bar or-${n.barClass}`}
                              style={{ top: `${n.top}%`, height: `${n.height}%` }}
                            >
                              <span>{n.text}</span>
                            </div>
                          ) : null,
                        )}
                      </div>
                    </div>
                    <div className="or-lane">
                      <div className={`or-lane-flash${ytwlSqueeze > 0 ? ' is-on' : ''}`} style={{ background: `radial-gradient(circle at 50% 86%,${ytwlThemeHex}55,transparent 72%)` }} />
                      <div className="or-lane-clip">
                        {visibleNotes.map((n) =>
                          n.kind === 'ytwl' ? (
                            <div
                              key={`YR${n.key}`}
                              className={`or-note-bar or-${n.barClass}`}
                              style={{ top: `${n.top}%`, height: `${n.height}%` }}
                            >
                              <span>{n.text}</span>
                            </div>
                          ) : null,
                        )}
                      </div>
                    </div>
                    <div className="or-hit-line-wrap">
                      <div className="or-hit-line" style={{ background: `linear-gradient(90deg,transparent,${ytwlThemeHex},#fff,${ytwlThemeHex},transparent)` }} />
                    </div>
                    {activeBanner && <div className={`or-banner-pop or-b-${activeBanner.color}`}>{activeBanner.text}</div>}
                  </div>
                  <div className="or-hit-caption">
                    {frame.ytwl.twoStage ? '两段式连贯发力：① 第一段到位 → ② 第二段顶峰夹背' : '长条落线展开夹背 · 结束时水平收回胸前'}
                  </div>
                </div>

                <YtwlFigure
                  arm={ytwlArm}
                  poseKey={frame.ytwl.poseKey}
                  caption={YTWL_POSES[frame.ytwl.poseKey]?.caption ?? ''}
                  squeezeLevel={ytwlSqueeze}
                  themeHex={ytwlThemeHex}
                />

                <div className={`or-step-row or-cols-${frame.ytwl.twoStage ? 4 : 2}`}>
                  {ytwlSteps.map((st, idx) => (
                    <div
                      key={st.label}
                      className={`or-step-pill${frame.ytwl.activeStepIdx === idx ? (st.strong ? ` or-on-${ytwlLetter}` : ' or-on-soft') : ''}`}
                    >
                      {st.label}
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="or-footer">
              <div className="or-footer-main">{currentMeta.footerMain}</div>
              <div className="or-footer-sub">点击轨道或按空格暂停 · M 静音 · 疲劳或不适即停</div>
            </div>

            {paused && (
              <div className="or-pause-mask" role="dialog" aria-modal="true" aria-label="训练已暂停">
                <div className="or-pause-title">已暂停</div>
                <div className="or-pause-actions">
                  <button type="button" className="or-cta-btn" onClick={resumeWorkout}>继续训练</button>
                  <button type="button" className="or-replay-btn" onClick={resetToIntro}>重新开始</button>
                  <button type="button" className="or-replay-btn" onClick={goHome}>返回首页</button>
                </div>
              </div>
            )}
          </>
        )}

        {/* 训练详情：完成页 */}
        {view === 'exercise' && phase === 'done' && (
          <>
            <div className="or-done-wrap">
              <div className="or-check-ring" aria-hidden="true">✓</div>
              <div className="or-done-num">{currentMeta.totalReps}</div>
              <div className="or-counter-total">/ {currentMeta.totalReps}</div>
              <h2 className="or-title-main or-done-title">{currentMeta.doneTitle}</h2>
              <p className="or-done-sub">{currentMeta.doneSub}</p>
              <button
                type="button"
                className="or-cta-btn"
                onClick={() => {
                  recordDone(activeExId)
                  audioRef.current?.init()
                  audioRef.current?.playCountdown(1)
                }}
              >
                {checkedIn ? `✓ ${currentMeta.doneCta}` : '记录今日打卡'}
              </button>
              <div className="or-done-btns">
                <button type="button" className="or-replay-btn" onClick={resetToIntro}>再来一遍</button>
                <button type="button" className="or-replay-btn" onClick={goHome}>返回活动列表</button>
              </div>
            </div>

            <div className={`or-stage-cards or-cols-${currentMeta.stages.length}`}>
              {currentMeta.stages.map((st) => (
                <div key={st.tag} className="or-scard" style={{ '--or-accent': st.color } as CSSProperties}>
                  <div className="or-scard-tag">{st.tag}</div>
                  <div className="or-scard-val">{st.reps} 次</div>
                  <div className="or-scard-desc">{st.desc}</div>
                </div>
              ))}
            </div>
            <div className="or-footer">
              <div className="or-footer-main">{currentMeta.footerMain}</div>
              <div className="or-footer-sub">每天碎片时间轻松打卡</div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
