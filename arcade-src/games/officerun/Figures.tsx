import type { CSSProperties } from 'react'
import type { ExerciseId, NeckPose, YtwlPose } from './exercises.ts'

export function ExerciseCardIcon({ id }: { id: ExerciseId }) {
  if (id === 'foot') {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 4v9a4 4 0 0 0 4 4h6" />
        <path d="M18 17l3-4" />
        <path d="M14 9l3-3 3 3" />
      </svg>
    )
  }
  if (id === 'kegel') {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="14" r="6" />
        <path d="M12 16V8" />
        <polyline points="9 11 12 8 15 11" />
      </svg>
    )
  }
  if (id === 'neck') {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="7" r="3.5" />
        <path d="M6 20c0-3.5 2.7-6 6-6s6 2.5 6 6" />
        <path d="M18 6l2 2-2 2" />
        <path d="M6 6L4 8l2 2" />
      </svg>
    )
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="6" r="2.8" />
      <path d="M4 5l4 6h8l4-6" />
      <path d="M9 11v9" />
      <path d="M15 11v9" />
    </svg>
  )
}

export function FootFigure({ leftLift, rightLift }: { leftLift: boolean; rightLift: boolean }) {
  const bothLift = leftLift && rightLift
  const arrowColor = bothLift ? '#10f5c0' : leftLift ? '#22c1ff' : '#a3e635'

  return (
    <div className="or-figure-box">
      <svg className="or-figure-svg" viewBox="0 0 280 136" aria-hidden="true">
        <line x1="25" y1="122" x2="255" y2="122" stroke="rgba(255,255,255,.12)" strokeWidth="1.5" />
        <line x1="168" y1="70" x2="238" y2="70" stroke="rgba(148,163,184,.35)" strokeWidth="2" strokeLinecap="round" />
        <path d="M188 67 L208 67 L215 50" fill="none" stroke="rgba(148,163,184,.45)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M74 40 L74 84 Q74 92 84 92 L124 92" fill="none" stroke="#334155" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="98" y1="92" x2="98" y2="120" stroke="#334155" strokeWidth="5" strokeLinecap="round" />
        <line x1="78" y1="120" x2="118" y2="120" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
        <circle cx="96" cy="20" r="11" fill="#e2e8f0" />
        <path d="M96 34 L94 74" stroke="#e2e8f0" strokeWidth="13" strokeLinecap="round" />
        <path d="M96 42 L112 62 L146 64" fill="none" stroke="#cbd5e1" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M96 77 L138 77" stroke="#cbd5e1" strokeWidth="11" strokeLinecap="round" />
        <path d="M135 78 L143 117" stroke={leftLift ? '#22c1ff' : '#64748b'} strokeWidth="7.5" strokeLinecap="round" />
        <g
          className="or-foot-g"
          style={{ transformOrigin: '143px 118px', transform: leftLift ? 'rotate(-30deg)' : 'rotate(0deg)' }}
        >
          <path
            d="M143 118 L164 118"
            stroke={leftLift ? '#22c1ff' : '#64748b'}
            strokeWidth="6.5"
            strokeLinecap="round"
            style={leftLift ? { filter: 'drop-shadow(0 0 8px #22c1ff)' } : undefined}
          />
        </g>
        <path d="M141 78 L149 117" stroke={rightLift ? '#a3e635' : '#94a3b8'} strokeWidth="8" strokeLinecap="round" />
        <g
          className="or-foot-g"
          style={{ transformOrigin: '149px 118px', transform: rightLift ? 'rotate(-30deg)' : 'rotate(0deg)' }}
        >
          <path
            d="M149 118 L170 118"
            stroke={rightLift ? '#a3e635' : '#94a3b8'}
            strokeWidth="7"
            strokeLinecap="round"
            style={rightLift ? { filter: 'drop-shadow(0 0 8px #a3e635)' } : undefined}
          />
        </g>
        <g className={`or-foot-arrow${leftLift || rightLift ? ' is-show' : ''}`}>
          <path d="M174 116 Q180 106 175 97" fill="none" stroke={arrowColor} strokeWidth="2" strokeLinecap="round" />
          <polyline points="171,100 175,96 179,100" fill="none" stroke={arrowColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <circle cx="187" cy="117" r="2" fill="#64748b" />
        <text x="193" y="120" fill="#64748b" fontSize="10">脚跟贴地不离地</text>
      </svg>
    </div>
  )
}

export function KegelFigure({ isSqueezing, themeHex }: { isSqueezing: boolean; themeHex: string }) {
  return (
    <div className="or-kegel-demo">
      <svg className="or-kegel-posture" viewBox="0 0 184 134" aria-hidden="true">
        <line x1="12" y1="122" x2="174" y2="122" stroke="rgba(255,255,255,.12)" strokeWidth="1.5" />
        <line x1="118" y1="68" x2="172" y2="68" stroke="rgba(148,163,184,.35)" strokeWidth="2" strokeLinecap="round" />
        <path d="M132 65 L150 65 L157 48" fill="none" stroke="rgba(56,189,248,.65)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M34 38 L34 86 Q34 94 44 94 L82 94" fill="none" stroke="#334155" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="58" y1="94" x2="58" y2="120" stroke="#334155" strokeWidth="5" strokeLinecap="round" />
        <line x1="38" y1="120" x2="78" y2="120" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
        <circle cx="56" cy="20" r="11" fill="#e2e8f0" />
        <path d="M56 34 L54 78" stroke="#e2e8f0" strokeWidth="13" strokeLinecap="round" />
        <path d="M56 43 L72 62 L106 64" fill="none" stroke="#cbd5e1" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M56 80 L98 80" stroke="#cbd5e1" strokeWidth="11" strokeLinecap="round" />
        <path d="M95 81 L100 119" stroke="#94a3b8" strokeWidth="8.5" strokeLinecap="round" />
        <path d="M100 119 L118 119" stroke="#94a3b8" strokeWidth="6.5" strokeLinecap="round" />
        <g className={`or-pelvis-pulse ${isSqueezing ? 'is-on' : 'is-off'}`}>
          <circle cx="58" cy="84" r="21" fill={themeHex} opacity=".18" />
          <circle cx="58" cy="84" r="13" fill={themeHex} opacity=".38" />
          <circle cx="58" cy="84" r="6.5" fill={themeHex} style={{ filter: `drop-shadow(0 0 8px ${themeHex})` }} />
        </g>
        {!isSqueezing && <circle cx="58" cy="84" r="7.5" fill="#fb7185" opacity=".55" />}
        <line x1="64" y1="88" x2="74" y2="102" stroke="rgba(251,113,133,.6)" strokeWidth="1" strokeDasharray="2 2" />
        <text x="63" y="110" fontSize="9.5" fontWeight="700" fill={isSqueezing ? themeHex : '#fb7185'}>盆底肌</text>
      </svg>

      <div className={`or-pelvic-card${isSqueezing ? ' is-squeeze' : ''}`}>
        <div className="or-pelvic-card-title">盆底肌 · 收放示意</div>
        <svg className="or-pelvic-svg" viewBox="0 0 132 82" aria-hidden="true">
          <defs>
            <linearGradient id="orPelvicGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#22d3ee" />
              <stop offset="50%" stopColor={isSqueezing ? themeHex : '#f43f5e'} />
              <stop offset="100%" stopColor="#ec4899" />
            </linearGradient>
          </defs>
          {/* 两侧参考刻度 */}
          <path d="M14 48h6M14 55h4M14 62h6M112 48h6M114 55h4M112 62h6" stroke="rgba(148,163,184,.35)" strokeWidth="1.2" strokeLinecap="round" />
          {/* 外侧盆底轮廓 */}
          <path
            className="or-pelvic-curve"
            d={
              isSqueezing
                ? 'M22 22 C16 36, 30 50, 66 50 C102 50, 116 36, 110 22 C102 14, 84 22, 66 28 C48 22, 30 14, 22 22 Z'
                : 'M20 20 C12 40, 32 68, 66 68 C100 68, 120 40, 112 20 C102 12, 82 24, 66 32 C50 24, 30 12, 20 20 Z'
            }
            fill={isSqueezing ? 'rgba(34,211,238,.12)' : 'rgba(244,63,94,.08)'}
            stroke="url(#orPelvicGrad)"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ filter: `drop-shadow(0 0 8px ${isSqueezing ? themeHex : '#f43f5e'}88)` }}
          />
          {/* 中央方向箭头 */}
          {isSqueezing ? (
            <g stroke={themeHex} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <line x1="66" y1="54" x2="66" y2="28" />
              <polyline points="58,36 66,27 74,36" />
            </g>
          ) : (
            <g stroke="#fb7185" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <line x1="66" y1="30" x2="66" y2="56" />
              <polyline points="58,48 66,57 74,48" />
            </g>
          )}
        </svg>
        <div className="or-pelvic-state" style={{ color: isSqueezing ? themeHex : '#fb7185' }}>
          {isSqueezing ? '轻提收紧 ↑' : '完全放松'}
        </div>
      </div>
    </div>
  )
}

export function NeckFigure({ pose }: { pose: NeckPose }) {
  const headStyle: CSSProperties = (() => {
    const base: CSSProperties = { transformOrigin: '150px 72px' }
    if (pose === 'tiltL') return { ...base, transform: 'rotate(-22deg)' }
    if (pose === 'tiltR') return { ...base, transform: 'rotate(22deg)' }
    if (pose === 'turnL') return { ...base, transform: 'translateX(-4px) rotate(-4deg)' }
    if (pose === 'turnR') return { ...base, transform: 'translateX(4px) rotate(4deg)' }
    if (pose === 'stretch') return { ...base, transform: 'translateY(-6px)' }
    if (pose === 'nodDown') return { ...base, transform: 'translateY(8px) scaleY(0.94)' }
    if (pose === 'nodUp') return { ...base, transform: 'translateY(-7px) scaleY(0.95)' }
    return { ...base, transform: 'none' }
  })()

  const faceStyle: CSSProperties = (() => {
    if (pose === 'turnL') return { transform: 'translateX(-9px)' }
    if (pose === 'turnR') return { transform: 'translateX(9px)' }
    if (pose === 'nodDown') return { transform: 'translateY(6px)' }
    if (pose === 'nodUp') return { transform: 'translateY(-6px)' }
    return { transform: 'none' }
  })()

  const sideHintMap: Record<NeckPose, { side: '' | 'L' | 'R'; text: string; color: string }> = {
    idle: { side: '', text: '', color: '' },
    tiltL: { side: 'L', text: '← 缓慢向左倾', color: '#38bdf8' },
    tiltR: { side: 'R', text: '缓慢向右倾 →', color: '#a3e635' },
    turnL: { side: 'L', text: '← 慢转向左肩', color: '#38bdf8' },
    turnR: { side: 'R', text: '慢转向右肩 →', color: '#a3e635' },
    stretch: { side: 'R', text: '↑ 头顶拔高 · 沉肩', color: '#10f5c0' },
    nodDown: { side: 'L', text: '↓ 缓慢低头', color: '#818cf8' },
    nodUp: { side: 'R', text: '缓慢仰头 ↑', color: '#fbbf24' },
  }
  const sideHint = sideHintMap[pose]

  return (
    <div className="or-figure-box">
      <svg className="or-figure-svg" viewBox="0 0 300 136" aria-hidden="true">
        <defs>
          <linearGradient id="orNeckBodyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
        </defs>
        <text x="150" y="131" textAnchor="middle" fill="#64748b" fontSize="9.5">
          · 全程极慢丝滑到底 · 切忌猛甩或360°绕头 · 沉肩护颈
        </text>
        <g className="or-neck-smooth" style={{ transform: pose === 'stretch' ? 'translateY(5px)' : 'translateY(0)' }}>
          <path d="M104 114 L108 92 Q112 80 132 76 L168 76 Q188 80 192 92 L196 114 Z" fill="url(#orNeckBodyGrad)" stroke="rgba(255,255,255,.1)" strokeWidth="1" />
          <g className="or-neck-smooth" style={{ opacity: pose === 'stretch' ? 1 : 0 }}>
            <path d="M106 72 L106 86 M102 82 L106 87 L110 82" fill="none" stroke="#10f5c0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M194 72 L194 86 M190 82 L194 87 L198 82" fill="none" stroke="#10f5c0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
        <rect x="142" y="61" width="16" height="20" rx="6" fill="#94a3b8" />
        <g className="or-neck-smooth" style={{ opacity: pose !== 'idle' ? 1 : 0 }}>
          {pose === 'tiltL' && <path d="M156 58 Q166 68 164 78" fill="none" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 8px #38bdf8)' }} />}
          {pose === 'tiltR' && <path d="M144 58 Q134 68 136 78" fill="none" stroke="#a3e635" strokeWidth="4" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 8px #a3e635)' }} />}
          {pose === 'turnL' && <path d="M164 68 Q150 75 135 67" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 6px #38bdf8)' }} />}
          {pose === 'turnR' && <path d="M136 68 Q150 75 165 67" fill="none" stroke="#a3e635" strokeWidth="2.5" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 6px #a3e635)' }} />}
          {pose === 'stretch' && <line x1="150" y1="54" x2="150" y2="80" stroke="#10f5c0" strokeWidth="4.5" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 8px #10f5c0)' }} />}
          {pose === 'nodDown' && <ellipse cx="150" cy="68" rx="12" ry="7" fill="#818cf8" opacity=".55" style={{ filter: 'drop-shadow(0 0 10px #818cf8)' }} />}
          {pose === 'nodUp' && <ellipse cx="150" cy="68" rx="10" ry="9" fill="#fbbf24" opacity=".55" style={{ filter: 'drop-shadow(0 0 10px #fbbf24)' }} />}
        </g>
        <g className="or-neck-smooth" style={headStyle}>
          <ellipse cx="129" cy="44" rx="3.2" ry="6" fill="#cbd5e1" />
          <ellipse cx="171" cy="44" rx="3.2" ry="6" fill="#cbd5e1" />
          <ellipse cx="150" cy="42" rx="20" ry="23" fill="#e2e8f0" />
          <g className="or-neck-smooth" style={faceStyle}>
            <circle cx="143" cy="40" r="1.8" fill="#475569" />
            <circle cx="157" cy="40" r="1.8" fill="#475569" />
            <path d="M145 50 Q150 53 155 50" fill="none" stroke="#64748b" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        </g>
        <g className="or-neck-smooth" style={{ opacity: pose === 'stretch' || pose === 'nodUp' ? 1 : 0 }}>
          <path d="M150 15 L150 4 M145 9 L150 3 L155 9" fill="none" stroke={pose === 'stretch' ? '#10f5c0' : '#fbbf24'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <g className="or-neck-smooth" style={{ opacity: pose === 'nodDown' ? 1 : 0 }}>
          <path d="M150 4 L150 15 M145 10 L150 16 L155 10" fill="none" stroke="#818cf8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        {sideHint.side === 'L' && (
          <text x="108" y="46" textAnchor="end" fontSize="11" fontWeight="700" fill={sideHint.color}>
            {sideHint.text}
          </text>
        )}
        {sideHint.side === 'R' && (
          <text x="192" y="46" textAnchor="start" fontSize="11" fontWeight="700" fill={sideHint.color}>
            {sideHint.text}
          </text>
        )}
      </svg>
    </div>
  )
}

export function YtwlFigure({
  arm,
  poseKey,
  caption,
  squeezeLevel,
  themeHex,
}: {
  arm: Omit<YtwlPose, 'caption'>
  poseKey: string
  caption: string
  squeezeLevel: 0 | 1 | 2
  themeHex: string
}) {
  const glow = squeezeLevel >= 2 ? { filter: `drop-shadow(0 0 8px ${themeHex})` } : undefined

  return (
    <div className="or-figure-box">
      <svg className="or-ytwl-svg" viewBox="0 0 336 150" aria-hidden="true">
        <defs>
          <linearGradient id="orYtwlBodyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
        </defs>
        <path d="M90 132 L92 78 Q94 64 108 62 L124 62 Q138 64 140 78 L142 132 Z" fill="url(#orYtwlBodyGrad)" stroke="rgba(255,255,255,.12)" strokeWidth="1" />
        <rect x="110" y="48" width="12" height="16" rx="5" fill="#94a3b8" />
        <circle cx="116" cy="34" r="14" fill="#e2e8f0" />
        <line x1="116" y1="64" x2="116" y2="124" stroke="rgba(255,255,255,.15)" strokeWidth="1.5" strokeDasharray="3 3" />
        <ellipse cx="116" cy="76" rx="22" ry="7" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="1" strokeDasharray="2 3" style={{ opacity: poseKey === 'FWD' ? 0.9 : 0.15 }} />

        {/* 左臂 */}
        <line x1="92" y1="68" x2={arm.ex} y2={arm.ey} stroke={squeezeLevel > 0 ? themeHex : '#94a3b8'} strokeWidth="8.5" strokeLinecap="round" style={glow} />
        <line x1={arm.ex} y1={arm.ey} x2={arm.wx} y2={arm.wy} stroke={squeezeLevel > 0 ? themeHex : '#cbd5e1'} strokeWidth={arm.fw} strokeLinecap="round" style={glow} />
        <circle cx={arm.ex} cy={arm.ey} r="3.4" fill="#e2e8f0" opacity=".65" />
        <circle cx={arm.wx} cy={arm.wy} r={arm.hr + 2.2} fill={squeezeLevel > 0 ? themeHex : '#cbd5e1'} opacity=".22" />
        <circle cx={arm.wx} cy={arm.wy} r={arm.hr} fill={squeezeLevel > 0 ? '#ffffff' : '#e2e8f0'} stroke={squeezeLevel > 0 ? themeHex : '#64748b'} strokeWidth="1.5" />

        {/* 右臂镜像 */}
        <line x1="140" y1="68" x2={232 - arm.ex} y2={arm.ey} stroke={squeezeLevel > 0 ? themeHex : '#94a3b8'} strokeWidth="8.5" strokeLinecap="round" style={glow} />
        <line x1={232 - arm.ex} y1={arm.ey} x2={232 - arm.wx} y2={arm.wy} stroke={squeezeLevel > 0 ? themeHex : '#cbd5e1'} strokeWidth={arm.fw} strokeLinecap="round" style={glow} />
        <circle cx={232 - arm.ex} cy={arm.ey} r="3.4" fill="#e2e8f0" opacity=".65" />
        <circle cx={232 - arm.wx} cy={arm.wy} r={arm.hr + 2.2} fill={squeezeLevel > 0 ? themeHex : '#cbd5e1'} opacity=".22" />
        <circle cx={232 - arm.wx} cy={arm.wy} r={arm.hr} fill={squeezeLevel > 0 ? '#ffffff' : '#e2e8f0'} stroke={squeezeLevel > 0 ? themeHex : '#64748b'} strokeWidth="1.5" />

        <text x="116" y="146" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="600">{caption}</text>

        {/* 背面肩胛骨夹紧透视小窗 */}
        <g transform="translate(222, 16)">
          <rect x="0" y="0" width="104" height="108" rx="14" fill="rgba(15,26,36,.84)" stroke="rgba(255,255,255,.1)" strokeWidth="1" />
          <text x="52" y="16" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontWeight="700">背面肩胛骨视角</text>
          <path d="M23 93 L25 44 Q29 30 52 30 Q75 30 79 44 L81 93 Z" fill="rgba(51,65,85,.5)" />
          <line x1="52" y1="28" x2="52" y2="91" stroke="rgba(255,255,255,.22)" strokeWidth="2" strokeDasharray="3 2" />
          <polygon
            className="or-scapula"
            points="30,42 45,44 40,70"
            fill={squeezeLevel > 0 ? themeHex : '#64748b'}
            style={{
              transform: `translateX(${squeezeLevel * 2.8}px) translateY(${squeezeLevel * 1.1}px)`,
              filter: squeezeLevel >= 2 ? `drop-shadow(0 0 8px ${themeHex})` : undefined,
            }}
          />
          <polygon
            className="or-scapula"
            points="74,42 59,44 64,70"
            fill={squeezeLevel > 0 ? themeHex : '#64748b'}
            style={{
              transform: `translateX(${-squeezeLevel * 2.8}px) translateY(${squeezeLevel * 1.1}px)`,
              filter: squeezeLevel >= 2 ? `drop-shadow(0 0 8px ${themeHex})` : undefined,
            }}
          />
          <g style={{ opacity: squeezeLevel > 0 ? 1 : 0.22 }}>
            <path d="M26 56 L36 56 M33 53 L36 56 L33 59" fill="none" stroke={themeHex} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M78 56 L68 56 M71 53 L68 56 L71 59" fill="none" stroke={themeHex} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <text x="52" y="101" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={squeezeLevel > 0 ? themeHex : '#64748b'}>
            {squeezeLevel === 2 ? '顶峰向脊柱夹紧！' : squeezeLevel === 1 ? '肩胛开始内收' : '控制回到起势'}
          </text>
        </g>
      </svg>
    </div>
  )
}
