import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { useBossStore } from '../../stores/boss.ts'
import { reportScore } from '../reportScore.ts'
import { tone } from '../wordcheck/sound.ts'
import {
  CHAIN_WINDOW_MS, GAME_DURATION_MS, SPRINT_WINDOW_MS,
  createGame, miss, summarize, tap, tick, type Block, type GameEvent, type GameState,
} from './engine.ts'
import { QuickTapIntro, Shapes } from './QuickTapIntro.tsx'
import { ChainCallout, QuickTapEffects } from './QuickTapEffects.tsx'
import { useQuickTapEffects, type Point } from './useQuickTapEffects.ts'
import { TrainingReport } from './TrainingReport.tsx'
import { blocksUrl, decodeArt, sceneArt } from './art.ts'

const COUNT_STEP_MS = 600
const COUNT_STEPS = 3
const SOUND_KEY = 'pao-quicktap.sound'
const COLOR_LABELS = { red: '红色圆形', yellow: '黄色三角', green: '绿色方形', blue: '蓝色菱形' }

type Phase = 'intro' | 'countdown' | 'playing' | 'paused' | 'done'

function isBlocked() {
  return document.hidden || useBossStore.getState().active
}

function readSound() {
  try {
    return localStorage.getItem(SOUND_KEY) === '1'
  } catch {
    return false
  }
}

function position({ slot, dx, dy }: Block): CSSProperties {
  return {
    '--qt-wide-x': slot % 6 + 1, '--qt-wide-y': Math.floor(slot / 6) + 1,
    '--qt-tall-x': slot % 4 + 1, '--qt-tall-y': Math.floor(slot / 4) + 1,
    '--qt-dx': dx, '--qt-dy': dy,
  } as CSSProperties
}

function playPointer(event: PointerEvent) {
  return event.pointerType === 'touch' || event.pointerType === 'pen' || (event.pointerType === 'mouse' && event.button === 0)
}

export function QuickTap({ autoStart = false, onHud, onRestart }: {
  autoStart?: boolean
  onHud: (text: string) => void
  onRestart: () => void
}) {
  const [phase, setPhase] = useState<Phase>(() => !autoStart ? 'intro' : isBlocked() ? 'paused' : 'countdown')
  const [state, setState] = useState(() => createGame(Math.floor(Math.random() * 2 ** 32)))
  const [count, setCount] = useState(COUNT_STEPS)
  const [sound, setSound] = useState(readSound)
  const [rank, setRank] = useState('')
  const [atlas, setAtlas] = useState<HTMLImageElement | null>(null)
  const artStyle = atlas
    ? { ...sceneArt, '--qt-atlas': `url("${blocksUrl}")` } as CSSProperties
    : sceneArt
  const { effects, addEffect, breakTrail, clearEffects, removeFeedback } = useQuickTapEffects()
  const [sprint, setSprint] = useState(false)
  const sprintShown = useRef(false)
  const doubleEscEnabled = useBossStore((s) => s.doubleEscEnabled)

  const current = useRef(state)
  const phaseRef = useRef(phase)
  const hudPhase = useRef<Phase | null>(null)
  const clock = useRef({ elapsed: 0, startedAt: 0, hasStarted: false })
  const field = useRef<HTMLDivElement>(null)
  const countdownBar = useRef<HTMLElement>(null)
  const chainBar = useRef<HTMLElement>(null)
  const remainingText = useRef<HTMLElement>(null)
  const remainingGroup = useRef<HTMLDivElement>(null)
  const displayedTenths = useRef(GAME_DURATION_MS / 100)
  const submission = useRef<Promise<string> | null>(null)

  useEffect(() => {
    let cancelled = false
    void decodeArt(blocksUrl).then((image) => {
      if (image && !cancelled) setAtlas(image)
    })
    return () => { cancelled = true }
  }, [])

  const go = useCallback((next: Phase) => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  const elapsedAt = useCallback((now: number) => {
    const { elapsed, startedAt } = clock.current
    return elapsed + Math.max(0, now - startedAt)
  }, [])

  const draw = useCallback((t: number, next: GameState) => {
    const chain = next.chainLength ? Math.max(0, 1 - (t - next.lastHitAt) / CHAIN_WINDOW_MS) : 0
    if (chainBar.current) chainBar.current.style.transform = `scaleX(${chain})`

    const remaining = Math.max(0, next.endAt - t)
    if (remaining > 0 && remaining <= SPRINT_WINDOW_MS && !sprintShown.current && phaseRef.current === 'playing') {
      sprintShown.current = true
      setSprint(true)
    }
    const tenths = Math.ceil(remaining / 100)
    if (tenths !== displayedTenths.current && remainingText.current && remainingGroup.current) {
      displayedTenths.current = tenths
      remainingText.current.textContent = (tenths / 10).toFixed(1)
      remainingGroup.current.toggleAttribute('data-sprint', remaining <= SPRINT_WINDOW_MS)
    }
  }, [])

  const apply = useCallback((next: GameState, t: number) => {
    draw(t, next)
    if (next === current.current) return
    if (!next.chainLength && current.current.chainLength) breakTrail()
    current.current = next
    setState(next)
    if (next.endedAt !== null) {
      clearEffects()
      go('done')
    }
  }, [breakTrail, clearEffects, draw, go])

  const pause = useCallback(() => {
    if (!isBlocked()) return
    if (phaseRef.current === 'playing') {
      clock.current.elapsed = elapsedAt(performance.now())
      draw(clock.current.elapsed, current.current)
    } else if (phaseRef.current !== 'countdown') return
    clearEffects()
    setSprint(false)
    go('paused')
  }, [clearEffects, draw, elapsedAt, go])

  useEffect(() => {
    const unsubscribe = useBossStore.subscribe((next, prev) => {
      if (next.active && !prev.active) pause()
    })
    document.addEventListener('visibilitychange', pause)
    pause()
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', pause)
    }
  }, [pause])

  function begin() {
    if (isBlocked()) {
      go('paused')
    } else if (clock.current.hasStarted) {
      clock.current.startedAt = performance.now()
      go('playing')
    } else {
      setCount(COUNT_STEPS)
      go('countdown')
    }
  }

  useEffect(() => {
    if (phaseRef.current !== phase || (phase !== 'countdown' && phase !== 'playing')) return
    let frame = 0
    let timer: number | undefined
    const countdownStart = performance.now()

    if (phase === 'countdown') {
      let left = COUNT_STEPS
      const step = () => {
        if (phaseRef.current !== 'countdown') return
        if (isBlocked()) { pause(); return }
        if (--left > 0) {
          setCount(left)
          timer = window.setTimeout(step, COUNT_STEP_MS)
        } else {
          clock.current.startedAt = performance.now()
          clock.current.hasStarted = true
          go('playing')
        }
      }
      timer = window.setTimeout(step, COUNT_STEP_MS)
    }

    const animate = () => {
      if (phaseRef.current !== phase) return
      if (isBlocked()) { pause(); return }
      const now = performance.now()
      if (phase === 'countdown') {
        const fraction = Math.max(0, 1 - (now - countdownStart) / (COUNT_STEP_MS * COUNT_STEPS))
        if (countdownBar.current) countdownBar.current.style.transform = `scaleX(${fraction})`
      } else {
        const t = elapsedAt(now)
        apply(tick(current.current, t), t)
      }
      if (phaseRef.current === phase) frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [apply, elapsedAt, go, pause, phase])

  useEffect(() => {
    if (hudPhase.current === phase) return
    hudPhase.current = phase
    onHud(phase === 'intro' ? '30 秒 · 点同色成串'
      : phase === 'countdown' ? '准备开始'
        : phase === 'paused' ? '已暂停'
          : phase === 'playing' ? '训练中' : `本轮 ${state.score} 分`)
  }, [onHud, phase, state.score])

  useEffect(() => {
    if (phase !== 'done' || state.score <= 0) return
    submission.current ??= reportScore('quicktap', state.score)
    let cancelled = false
    void submission.current.then((message) => {
      if (!cancelled) setRank(message)
    })
    return () => { cancelled = true }
  }, [phase, state.score])

  function changeSound() {
    setSound(!sound)
    try {
      localStorage.setItem(SOUND_KEY, sound ? '0' : '1')
    } catch {
      // 存储不可用时只保留当前设置。
    }
  }

  function showFeedback(event: GameEvent, point: Point) {
    if (event.kind === 'ignored') return
    addEffect(event, point)
    if (sound) {
      if ('length' in event) tone(420 + event.length * 22, 0.06, 'sine', 0.09)
      if (event.kind === 'boss') tone(110, 0.15, 'triangle', 0.14)
    }
  }

  function hit(block: Block, button: HTMLButtonElement, at: number, keyboard = false) {
    if (phaseRef.current !== 'playing' || isBlocked()) return
    const t = elapsedAt(at)
    const result = tap(current.current, block.id, t)
    apply(result.state, t)
    if (result.state.endedAt !== null || result.event.kind === 'ignored') return
    if (keyboard) {
      // 在 React 移除当前按钮前，把焦点交给仍可点击的方块。
      const visible = result.state.blocks.find((item) => field.current?.querySelector(`[data-qt-id="${item.id}"]`))
      if (visible) field.current?.querySelector<HTMLButtonElement>(`[data-qt-id="${visible.id}"]`)?.focus({ preventScroll: true })
    }
    // 相对场地的布局坐标，舞台旋转时仍和 SVG 使用同一坐标系。
    showFeedback(result.event, {
      x: button.offsetLeft + button.offsetWidth / 2,
      y: button.offsetTop + button.offsetHeight / 2,
    })
  }

  function hitEmpty(event: PointerEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || !playPointer(event) || phaseRef.current !== 'playing' || isBlocked()) return
    const t = elapsedAt(event.timeStamp)
    const result = miss(current.current, t)
    apply(result.state, t)
    showFeedback(result.event, { x: event.nativeEvent.offsetX, y: event.nativeEvent.offsetY })
  }

  if (phase === 'done') return (
    <div className="qt-game" data-qt-phase={phase} data-qt-atlas={atlas ? '' : undefined} style={artStyle}>
      <TrainingReport report={summarize(state)} rank={rank || (state.score ? '正在提交成绩…' : '本轮未上榜')} atlas={atlas} onRestart={onRestart} />
    </div>
  )

  return (
    <div className="qt-game" data-qt-phase={phase} data-qt-atlas={atlas ? '' : undefined} style={artStyle}>
      <div className="qt-machine">
        {phase !== 'intro' && (
          <div className="qt-hud">
            <div><span>分数</span><strong>{state.score}</strong></div>
            <div className="qt-chain" data-qt-color={state.chainColor ?? undefined}>
              <span>连串</span>
              <strong>
                {state.chainLength > 0 && <i className="qt-tile" data-qt-color={state.chainColor ?? undefined}>
                  {!atlas && <Shapes color={state.chainColor} />}
                </i>}
                {state.chainLength ? `×${state.chainLength}` : '—'}
              </strong>
              <div className="qt-track" aria-hidden="true"><i ref={chainBar} /></div>
            </div>
            <div className="qt-time" ref={remainingGroup} role="group" aria-label="剩余">
              <span>剩余 <b>双倍</b></span>
              <strong ref={remainingText}>{(GAME_DURATION_MS / 1000).toFixed(1)}</strong>
            </div>
            {phase === 'playing' && <ChainCallout effects={effects} />}
          </div>
        )}

        <div className="qt-board">
          <div className="qt-scene" aria-hidden="true" />
          <div
            className="qt-field"
            data-testid="qt-field"
            ref={field}
            onPointerDown={phase === 'playing' ? hitEmpty : undefined}
            onContextMenu={phase === 'playing' ? (event) => event.preventDefault() : undefined}
          >
            {phase === 'intro' && <QuickTapIntro illustrated={!!atlas} sound={sound} showEsc={doubleEscEnabled} onStart={begin} onSound={changeSound} />}
            {phase === 'countdown' && (
              <div className="qt-overlay">
                <span className="qt-count" role="status">{count}</span>
                <div className="qt-track qt-count-track" aria-hidden="true"><i ref={countdownBar} /></div>
              </div>
            )}
            {phase === 'paused' && (
              <div className="qt-overlay">
                <h2>已暂停</h2>
                <button type="button" className="qt-primary" onClick={begin}>继续训练</button>
              </div>
            )}
            {phase === 'playing' && state.blocks.map((block) => (
              <button
                key={block.id}
                type="button"
                className="qt-block qt-tile qt-slot"
                data-qt-id={block.id}
                data-qt-kind={block.kind}
                data-qt-color={block.color ?? undefined}
                style={position(block)}
                aria-label={block.color ? COLOR_LABELS[block.color] : block.kind === 'boss' ? '老板' : '彩虹'}
                onPointerDown={(event) => {
                  event.stopPropagation()
                  if (!playPointer(event)) return
                  event.preventDefault()
                  hit(block, event.currentTarget, event.timeStamp)
                }}
                onClick={(event) => {
                  if (event.detail === 0) hit(block, event.currentTarget, event.timeStamp, true)
                }}
              >
                {!atlas && <Shapes color={block.color} boss={block.kind === 'boss'} />}
              </button>
            ))}
            {phase === 'playing' && (
              <QuickTapEffects effects={effects} sprint={sprint} chainLength={state.chainLength}
                color={state.chainColor} onFeedbackEnd={removeFeedback} onSprintEnd={() => setSprint(false)} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
