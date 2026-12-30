import { useCallback, useEffect, useRef, useState } from 'react'
import type { Color, GameEvent } from './engine.ts'

export type Point = { x: number; y: number }
export type Trail = { id: number; color: Color | null; points: Point[] }
type Feedback = { id: number; point: Point; event: Exclude<GameEvent, { kind: 'ignored' }> }
export type Effects = { trail: Trail | null; fading: Trail | null; feedback: Feedback[] }

const EMPTY: Effects = { trail: null, fading: null, feedback: [] }
export const TRAIL_FADE_MS = 220

function endTrail(effects: Effects): Effects {
  return effects.trail ? {
    ...effects, trail: null, fading: effects.trail.points.length > 1 ? effects.trail : effects.fading,
  } : effects
}

export function useQuickTapEffects() {
  const [effects, setEffects] = useState(EMPTY)
  const nextId = useRef(0)
  const { fading } = effects
  useEffect(() => {
    if (!fading) return
    const timer = window.setTimeout(() => setEffects((prev) => prev.fading === fading ? { ...prev, fading: null } : prev), TRAIL_FADE_MS)
    return () => window.clearTimeout(timer)
  }, [fading])

  const breakTrail = useCallback(() => setEffects(endTrail), [])
  const clearEffects = useCallback(() => setEffects(EMPTY), [])

  function addEffect(event: Feedback['event'], point: Point) {
    const id = ++nextId.current
    setEffects((prev) => {
      const next = !('length' in event) || event.length === 1 ? endTrail(prev) : prev
      return {
        ...next,
        trail: 'length' in event ? {
          id, color: event.color,
          points: [...(next.trail?.points ?? []), point].slice(-8),
        } : null,
        feedback: [...next.feedback.slice(-5), { id, event, point }],
      }
    })
  }

  function removeFeedback(id: number) {
    setEffects((prev) => ({ ...prev, feedback: prev.feedback.filter((item) => item.id !== id) }))
  }

  return { effects, addEffect, breakTrail, clearEffects, removeFeedback }
}
