import type { CSSProperties } from 'react'
import { BOSS_PENALTY_MS, type Color } from './engine.ts'
import { TRAIL_FADE_MS, type Effects, type Trail } from './useQuickTapEffects.ts'

const milestones: Record<number, string> = { 5: '顺手', 8: '上头', 11: '停不下来' }

function LightTrail({ trail, fading = false }: { trail: Trail | null; fading?: boolean }) {
  if (!trail || trail.points.length < 2) return null
  return (
    <svg className="qt-trail" data-qt-color={trail.color ?? undefined} data-qt-fading={fading || undefined}
      style={fading ? { animationDuration: `${TRAIL_FADE_MS}ms` } : undefined}>
      {trail.points.slice(1).map(({ x, y }, i) => {
        const segment = { x1: trail.points[i].x, y1: trail.points[i].y, x2: x, y2: y }
        return (
          <g key={i} opacity={(i + 1) / (trail.points.length - 1)}>
            <line className="qt-trail-glow" {...segment} />
            <line className="qt-trail-rim" {...segment} />
            <line className="qt-trail-core" {...segment} />
          </g>
        )
      })}
      {trail.points.map(({ x, y }, i) => (
        <g key={i} opacity={(i + 1) / trail.points.length}>
          <circle className="qt-trail-halo" cx={x} cy={y} r="6" />
          <circle className="qt-trail-node" cx={x} cy={y} r="2.6" />
        </g>
      ))}
    </svg>
  )
}

export function QuickTapEffects({ effects, sprint, chainLength, color, onFeedbackEnd, onSprintEnd }: {
  effects: Effects; sprint: boolean; chainLength: number; color: Color | null; onFeedbackEnd: (id: number) => void; onSprintEnd: () => void
}) {
  const boss = effects.feedback.filter(({ event }) => event.kind === 'boss').at(-1)
  return (
    <div className="qt-effects" aria-hidden="true">
      <i className="qt-tint" data-qt-color={color ?? undefined}
        style={{ opacity: Math.min(chainLength * 0.025, 0.25) }} />
      <LightTrail trail={effects.fading} key={effects.fading?.id ?? 'empty'} fading />
      <LightTrail trail={effects.trail} />
      {sprint && <span className="qt-sprint-callout" onAnimationEnd={onSprintEnd}>双倍</span>}
      <div className="qt-impact-layer">
        {effects.feedback.map(({ id, event, point }) => {
          const isHit = 'points' in event
          const kind = isHit ? 'hit' : event.kind
          return (
            <div className="qt-impact" key={id}
              data-qt-color={isHit ? event.color ?? undefined : undefined}
              style={{ left: point.x, top: point.y }}>
              {isHit && <>
                <i className="qt-ring" />
                {Array.from({ length: 8 }, (_, i) => (
                  <i className="qt-shard" key={i} style={{ '--qt-angle': `${i * 45 + 15}deg` } as CSSProperties} />
                ))}
              </>}
              <span className="qt-feedback" data-qt-feedback={kind}
                style={isHit ? { fontSize: 17 + Math.min(14, event.length * 1.2) } : undefined}
                onAnimationEnd={() => onFeedbackEnd(id)}
              >{isHit ? `+${event.points}` : kind === 'boss' ? `-${BOSS_PENALTY_MS / 1000} 秒` : ''}</span>
            </div>
          )
        })}
        {boss && <i className="qt-boss-flash" key={boss.id} />}
      </div>
    </div>
  )
}

export function ChainCallout({ effects }: { effects: Effects }) {
  const latest = effects.feedback.filter(({ event }) => 'length' in event && milestones[event.length]).at(-1)
  if (!latest || !('length' in latest.event)) return null
  return (
    <span key={latest.id} className="qt-callout" aria-hidden="true" data-qt-color={latest.event.color ?? undefined}>
      {milestones[latest.event.length]}
    </span>
  )
}
